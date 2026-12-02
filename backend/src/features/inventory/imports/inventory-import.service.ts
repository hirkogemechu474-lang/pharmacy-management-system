import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Category } from '../categories/entities/category.entity';
import { Product } from '../products/entities/product.entity';
import { InventoryRealtimeService } from '../realtime/inventory-realtime.service';
import { PurchasesService } from '../purchases/purchases.service';
import { Supplier } from '../suppliers/entities/supplier.entity';
import { roundCurrency } from '../inventory.utils';
import { ImportInventoryDto, ImportInventoryRowDto } from './dto/import-inventory.dto';

const DEFAULT_IMPORT_SUPPLIER = 'CSV inventory import';

@Injectable()
export class InventoryImportService {
  private readonly logger = new Logger(InventoryImportService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly purchasesService: PurchasesService,
    private readonly inventoryRealtimeService: InventoryRealtimeService,
  ) {}

  async import(input: ImportInventoryDto, user: User) {
    this.validateDuplicateRows(input.rows);

    const skuList = input.rows.map((row) => row.sku.trim().toLowerCase());
    const existingProducts = await this.dataSource
      .getRepository(Product)
      .createQueryBuilder('product')
      .where('LOWER(product.sku) IN (:...skus)', { skus: skuList })
      .getMany();
    const existingIds = existingProducts.map((product) => product.id);
    const [previousProductStates, previousBatchStates] = await Promise.all([
      this.inventoryRealtimeService.captureProductStates(existingIds),
      this.inventoryRealtimeService.captureBatchStatesForProducts(existingIds),
    ]);

    const outcome = await this.dataSource.transaction(async (manager) => {
      const categories = manager.getRepository(Category);
      const products = manager.getRepository(Product);
      const suppliers = manager.getRepository(Supplier);
      const categoryIds = new Map<string, string>();
      const supplierIds = new Map<string, string>();
      const productIds: string[] = [];
      const stockItemsBySupplier = new Map<
        string,
        {
          supplierId: string;
          items: Array<{
            productId: string;
            batchNumber: string;
            expiryDate: string | null;
            quantity: number;
            unitCost: number;
          }>;
        }
      >();
      let productsCreated = 0;
      let productsUpdated = 0;
      let stockUnitsAdded = 0;

      for (let index = 0; index < input.rows.length; index += 1) {
        const row = input.rows[index];
        const lineNumber = row.rowNumber ?? index + 2;
        const sku = row.sku.trim();
        const normalizedSku = sku.toLowerCase();
        let product = await products
          .createQueryBuilder('product')
          .where('LOWER(product.sku) = :sku', { sku: normalizedSku })
          .getOne();

        const categoryName = row.category?.trim();
        let categoryId = product?.categoryId ?? null;
        if (categoryName) {
          const normalizedCategory = categoryName.toLowerCase();
          let foundCategoryId = categoryIds.get(normalizedCategory);
          if (!foundCategoryId) {
            let category = await categories
              .createQueryBuilder('category')
              .where('LOWER(category.name) = :name', {
                name: normalizedCategory,
              })
              .getOne();
            if (!category) {
              category = await categories.save(
                categories.create({ name: categoryName, description: null }),
              );
            }
            foundCategoryId = category.id;
            categoryIds.set(normalizedCategory, foundCategoryId);
          }
          categoryId = foundCategoryId;
        }

        const barcode = row.barcode?.trim() || product?.barcode || null;
        if (barcode) {
          const duplicateBarcode = await products
            .createQueryBuilder('product')
            .where('LOWER(product.barcode) = :barcode', {
              barcode: barcode.toLowerCase(),
            })
            .getOne();
          if (duplicateBarcode && duplicateBarcode.id !== product?.id) {
            throw new BadRequestException(
              `Row ${lineNumber}: barcode "${barcode}" is already assigned to another product.`,
            );
          }
        }

        const doesNotExpire =
          row.doesNotExpire ?? product?.doesNotExpire ?? false;
        const quantity = row.quantity ?? 0;
        if (quantity > 0) {
          if (!row.batchNumber?.trim()) {
            throw new BadRequestException(
              `Row ${lineNumber}: batchNumber is required when quantity is greater than zero.`,
            );
          }
          if (row.unitCost === undefined) {
            throw new BadRequestException(
              `Row ${lineNumber}: unitCost is required when quantity is greater than zero.`,
            );
          }
          if (!doesNotExpire && !this.isValidDateOnly(row.expiryDate)) {
            throw new BadRequestException(
              `Row ${lineNumber}: a valid YYYY-MM-DD expiryDate is required for products that expire.`,
            );
          }
        }

        const wasExisting = Boolean(product);
        product = products.create({
          ...(product ?? {}),
          sku,
          name: row.name.trim(),
          barcode,
          description: row.description?.trim() || product?.description || null,
          unit: row.unit?.trim() || product?.unit || 'unit',
          salePrice: roundCurrency(row.salePrice),
          categoryId,
          doesNotExpire,
        });
        product = await products.save(product);
        productIds.push(product.id);
        if (wasExisting) {
          productsUpdated += 1;
        } else {
          productsCreated += 1;
        }

        if (quantity > 0) {
          const supplierName = row.supplier?.trim() || DEFAULT_IMPORT_SUPPLIER;
          const normalizedSupplierName = supplierName.toLowerCase();
          let supplierId = supplierIds.get(normalizedSupplierName);
          if (!supplierId) {
            let supplier = await suppliers
              .createQueryBuilder('supplier')
              .where('LOWER(supplier.name) = :name', {
                name: normalizedSupplierName,
              })
              .getOne();
            if (!supplier) {
              supplier = await suppliers.save(
                suppliers.create({
                  name: supplierName,
                  contactName: null,
                  email: null,
                  phone: null,
                  address: null,
                }),
              );
            }
            supplierId = supplier.id;
            supplierIds.set(normalizedSupplierName, supplierId);
          }

          let supplierStock = stockItemsBySupplier.get(normalizedSupplierName);
          if (!supplierStock) {
            supplierStock = { supplierId, items: [] };
            stockItemsBySupplier.set(normalizedSupplierName, supplierStock);
          }
          supplierStock.items.push({
            productId: product.id,
            batchNumber: row.batchNumber!.trim(),
            expiryDate: doesNotExpire ? null : row.expiryDate!,
            quantity,
            unitCost: row.unitCost!,
          });
          stockUnitsAdded += quantity;
        }
      }

      const receipts: Array<
        Awaited<ReturnType<PurchasesService['receiveStock']>>
      > = [];
      let supplierIndex = 0;
      for (const [supplierName, stockGroup] of stockItemsBySupplier) {
        supplierIndex += 1;
        receipts.push(
          await this.purchasesService.receiveStock(
            {
              supplierId: stockGroup.supplierId,
              invoiceNumber: `CSV-${Date.now()}-${supplierIndex}`,
              notes: `Inventory imported from CSV for ${supplierName}.`,
              items: stockGroup.items,
            },
            user.id,
            manager,
          ),
        );
      }

      const batchIds = receipts.flatMap((receipt) =>
        receipt.items
          .map((item) => item.batchId)
          .filter((batchId): batchId is string => typeof batchId === 'string'),
      );

      return {
        productsCreated,
        productsUpdated,
        stockUnitsAdded,
        purchaseCount: receipts.length,
        productIds: [...new Set(productIds)],
        batchIds,
        purchaseIds: receipts.map((receipt) => receipt.id),
      };
    });

    let warning: string | null = null;
    try {
      await this.inventoryRealtimeService.publishInventoryChange({
        reason: outcome.stockUnitsAdded ? 'purchase.received' : 'product.updated',
        productIds: outcome.productIds,
        batchIds: outcome.batchIds,
        relatedEntityId:
          outcome.purchaseIds.length === 1 ? outcome.purchaseIds[0] : null,
        actorUserId: user.id,
        previousProductStates,
        previousBatchStates,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        'Inventory import committed, but realtime updates could not be published.',
        detail,
      );
      warning =
        'Inventory was imported, but live alerts could not be refreshed. Reload the page to see current data.';
    }

    return {
      rowCount: input.rows.length,
      productsCreated: outcome.productsCreated,
      productsUpdated: outcome.productsUpdated,
      stockUnitsAdded: outcome.stockUnitsAdded,
      purchaseCount: outcome.purchaseCount,
      warning,
    };
  }

  private validateDuplicateRows(rows: ImportInventoryRowDto[]) {
    const skus = new Set<string>();
    const barcodes = new Set<string>();
    const errors: string[] = [];

    rows.forEach((row, index) => {
      const lineNumber = row.rowNumber ?? index + 2;
      const trimmedSku = row.sku.trim();
      const sku = trimmedSku.toLowerCase();
      if (!trimmedSku) {
        errors.push(`Row ${lineNumber}: SKU is required.`);
      }
      if (!row.name.trim()) {
        errors.push(`Row ${lineNumber}: product name is required.`);
      }
      if (sku && skus.has(sku)) {
        errors.push(`Row ${lineNumber}: SKU "${row.sku}" appears more than once.`);
      }
      if (sku) {
        skus.add(sku);
      }

      const barcode = row.barcode?.trim().toLowerCase();
      if (barcode && barcodes.has(barcode)) {
        errors.push(
          `Row ${lineNumber}: barcode "${row.barcode}" appears more than once.`,
        );
      }
      if (barcode) {
        barcodes.add(barcode);
      }
    });

    if (errors.length) {
      throw new BadRequestException(errors.join('\n'));
    }
  }

  private isValidDateOnly(value?: string) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
}
