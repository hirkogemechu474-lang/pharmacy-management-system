export interface InventoryImportRow {
  rowNumber: number;
  sku: string;
  name: string;
  salePrice: number;
  barcode?: string;
  description?: string;
  unit?: string;
  category?: string;
  quantity?: number;
  batchNumber?: string;
  expiryDate?: string;
  unitCost?: number;
  supplier?: string;
  doesNotExpire?: boolean;
}

export interface InventoryCsvParseResult {
  rows: InventoryImportRow[];
  errors: string[];
  warnings: string[];
}

interface CsvRecord {
  values: string[];
  rowNumber: number;
}

const HEADER_ALIASES: Record<string, keyof InventoryImportRow> = {
  sku: 'sku',
  name: 'name',
  product: 'name',
  productname: 'name',
  barcode: 'barcode',
  description: 'description',
  unit: 'unit',
  category: 'category',
  categoryname: 'category',
  saleprice: 'salePrice',
  price: 'salePrice',
  quantity: 'quantity',
  stock: 'quantity',
  onhand: 'quantity',
  batchnumber: 'batchNumber',
  batch: 'batchNumber',
  expirydate: 'expiryDate',
  expiry: 'expiryDate',
  unitcost: 'unitCost',
  cost: 'unitCost',
  purchaseprice: 'unitCost',
  supplier: 'supplier',
  suppliername: 'supplier',
  doesnotexpire: 'doesNotExpire',
};

const REQUIRED_HEADERS: Array<keyof InventoryImportRow> = [
  'sku',
  'name',
  'salePrice',
];

export function parseInventoryCsv(content: string): InventoryCsvParseResult {
  const parsedRecords = parseRecords(content.replace(/^\uFEFF/, ''));
  const errors = [...parsedRecords.errors];
  const records = parsedRecords.records.filter((record) =>
    record.values.some((value) => value.trim()),
  );
  const warnings: string[] = [];

  if (!records.length) {
    return { rows: [], errors: [...errors, 'The CSV file is empty.'], warnings };
  }

  const headers = records[0].values.map(normalizeHeader);
  const headerIndexes = new Map<keyof InventoryImportRow, number>();
  const unknownHeaders: string[] = [];

  headers.forEach((header, index) => {
    const mappedHeader = HEADER_ALIASES[header];
    if (!mappedHeader) {
      if (records[0].values[index].trim()) {
        unknownHeaders.push(records[0].values[index].trim());
      }
      return;
    }

    if (headerIndexes.has(mappedHeader)) {
      errors.push(`The "${String(mappedHeader)}" column appears more than once.`);
      return;
    }
    headerIndexes.set(mappedHeader, index);
  });

  const missingHeaders = REQUIRED_HEADERS.filter(
    (header) => !headerIndexes.has(header),
  );
  if (missingHeaders.length) {
    errors.push(`Missing required column(s): ${missingHeaders.join(', ')}.`);
  }
  if (unknownHeaders.length) {
    warnings.push(`Ignored unrecognized column(s): ${unknownHeaders.join(', ')}.`);
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length > 500) {
    errors.push('A single import can contain at most 500 products.');
  }
  if (!dataRecords.length) {
    errors.push('The CSV must include at least one product row.');
  }

  const rows: InventoryImportRow[] = [];
  const seenSkus = new Set<string>();
  const seenBarcodes = new Set<string>();

  for (const record of dataRecords.slice(0, 500)) {
    if (record.values.length > headers.length) {
      errors.push(`Row ${record.rowNumber}: contains more values than the header.`);
      continue;
    }
    const getValue = (column: keyof InventoryImportRow) => {
      const columnIndex = headerIndexes.get(column);
      return columnIndex === undefined
        ? ''
        : (record.values[columnIndex] ?? '').trim();
    };

    const sku = getValue('sku');
    const name = getValue('name');
    const salePrice = parseAmount(getValue('salePrice'), 'salePrice', record.rowNumber, errors);
    const row: InventoryImportRow = {
      rowNumber: record.rowNumber,
      sku,
      name,
      salePrice: salePrice ?? 0,
    };

    assignOptionalText(row, 'barcode', getValue('barcode'));
    assignOptionalText(row, 'description', getValue('description'));
    assignOptionalText(row, 'unit', getValue('unit'));
    assignOptionalText(row, 'category', getValue('category'));
    assignOptionalText(row, 'batchNumber', getValue('batchNumber'));
    assignOptionalText(row, 'expiryDate', getValue('expiryDate'));
    assignOptionalText(row, 'supplier', getValue('supplier'));

    const quantityText = getValue('quantity');
    if (quantityText) {
      const quantity = Number(quantityText);
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10000000) {
        errors.push(
          `Row ${record.rowNumber}: quantity must be a whole number between 0 and 10000000.`,
        );
      } else {
        row.quantity = quantity;
      }
    }

    const unitCostText = getValue('unitCost');
    if (unitCostText) {
      const unitCost = parseAmount(unitCostText, 'unitCost', record.rowNumber, errors);
      if (unitCost !== undefined) {
        row.unitCost = unitCost;
      }
    }

    const doesNotExpireText = getValue('doesNotExpire');
    if (doesNotExpireText) {
      const parsedBoolean = parseBoolean(doesNotExpireText);
      if (parsedBoolean === undefined) {
        errors.push(
          `Row ${record.rowNumber}: doesNotExpire must be true/false, yes/no, or 1/0.`,
        );
      } else {
        row.doesNotExpire = parsedBoolean;
      }
    }

    if (!sku) {
      errors.push(`Row ${record.rowNumber}: SKU is required.`);
    }
    if (!name) {
      errors.push(`Row ${record.rowNumber}: product name is required.`);
    }

    const normalizedSku = sku.toLowerCase();
    if (normalizedSku && seenSkus.has(normalizedSku)) {
      errors.push(`Row ${record.rowNumber}: SKU "${sku}" appears more than once.`);
    }
    if (normalizedSku) {
      seenSkus.add(normalizedSku);
    }

    const barcode = row.barcode?.toLowerCase();
    if (barcode && seenBarcodes.has(barcode)) {
      errors.push(
        `Row ${record.rowNumber}: barcode "${row.barcode}" appears more than once.`,
      );
    }
    if (barcode) {
      seenBarcodes.add(barcode);
    }

    if ((row.quantity ?? 0) > 0) {
      if (!row.batchNumber) {
        errors.push(
          `Row ${record.rowNumber}: batchNumber is required when quantity is greater than zero.`,
        );
      }
      if (row.unitCost === undefined) {
        errors.push(
          `Row ${record.rowNumber}: unitCost is required when quantity is greater than zero.`,
        );
      }
    }
    if (row.expiryDate && !isValidDateOnly(row.expiryDate)) {
      errors.push(`Row ${record.rowNumber}: expiryDate must use YYYY-MM-DD.`);
    }

    rows.push(row);
  }

  return { rows, errors, warnings };
}

function parseRecords(content: string) {
  const records: CsvRecord[] = [];
  const errors: string[] = [];
  let values: string[] = [];
  let value = '';
  let quoted = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (character === '"') {
      if (quoted && content[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (quoted) {
        quoted = false;
      } else if (!value) {
        quoted = true;
      } else {
        errors.push(`Row ${recordStartLine}: quote found inside an unquoted value.`);
      }
      continue;
    }

    if (character === ',' && !quoted) {
      values.push(value);
      value = '';
      continue;
    }

    if (character === '\r' || character === '\n') {
      if (character === '\r' && content[index + 1] === '\n') {
        index += 1;
      }
      lineNumber += 1;
      if (quoted) {
        value += '\n';
      } else {
        values.push(value);
        records.push({ values, rowNumber: recordStartLine });
        values = [];
        value = '';
        recordStartLine = lineNumber;
      }
      continue;
    }

    value += character;
  }

  if (quoted) {
    errors.push(`Row ${recordStartLine}: quoted value is not closed.`);
  }
  if (value || values.length) {
    values.push(value);
    records.push({ values, rowNumber: recordStartLine });
  }

  return { records, errors };
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function assignOptionalText(
  row: InventoryImportRow,
  key: 'barcode' | 'description' | 'unit' | 'category' | 'batchNumber' | 'expiryDate' | 'supplier',
  value: string,
) {
  if (value) {
    row[key] = value;
  }
}

function parseAmount(
  value: string,
  column: string,
  rowNumber: number,
  errors: string[],
) {
  if (!value) {
    errors.push(`Row ${rowNumber}: ${column} is required.`);
    return undefined;
  }
  const amount = Number(value);
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8
  ) {
    errors.push(`Row ${rowNumber}: ${column} must be a non-negative amount with at most 2 decimals.`);
    return undefined;
  }
  return amount;
}

function parseBoolean(value: string) {
  const normalized = value.trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].includes(normalized)) {
    return true;
  }
  if (['false', 'no', 'n', '0'].includes(normalized)) {
    return false;
  }
  return undefined;
}

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
