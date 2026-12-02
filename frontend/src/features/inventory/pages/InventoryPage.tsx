import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { AppShell } from '../../../shared/components/AppShell';
import { useRealtimeEvent } from '../../realtime/hooks/useRealtimeEvent';
import { realtimeEvent } from '../../realtime/types/realtime.types';
import { inventoryService } from '../services/inventory.service';
import type {
  Category,
  ProductBatch,
  ProductSummary,
} from '../types/inventory.types';
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
} from '../../../shared/utils/format';
import type { InventoryImportResult } from '../services/inventory.service';
import {
  parseInventoryCsv,
  type InventoryImportRow,
} from '../utils/inventory-csv';

interface ProductFormState {
  id?: string;
  sku: string;
  name: string;
  barcode: string;
  description: string;
  unit: string;
  salePrice: string;
  categoryId: string;
  isActive: boolean;
  doesNotExpire: boolean;
}

interface CategoryFormState {
  id?: string;
  name: string;
  description: string;
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  sku: '',
  name: '',
  barcode: '',
  description: '',
  unit: 'unit',
  salePrice: '',
  categoryId: '',
  isActive: true,
  doesNotExpire: false,
};

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: '',
  description: '',
};

export function InventoryPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedBatches, setSelectedBatches] = useState<ProductBatch[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(
    EMPTY_CATEGORY_FORM,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [flashMessage, setFlashMessage] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importRows, setImportRows] = useState<InventoryImportRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<InventoryImportResult | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  function resolveCategoryId(categoryData: Category[], currentCategoryId: string) {
    return categoryData.some((category) => category.id === currentCategoryId)
      ? currentCategoryId
      : categoryData[0]?.id || '';
  }

  async function loadData(
    search = searchTerm,
    nextSelectedProductId = selectedProductId,
  ) {
    const [categoryData, productData] = await Promise.all([
      inventoryService.listCategories(),
      inventoryService.listProducts(search),
    ]);

    setError('');
    setCategories(categoryData);
    setProducts(productData);

    const fallbackCategoryId = categoryData[0]?.id || '';
    setProductForm((current) => ({
      ...current,
      categoryId: resolveCategoryId(categoryData, current.categoryId) || fallbackCategoryId,
    }));

    if (nextSelectedProductId) {
      const activeProduct =
        productData.find((product) => product.id === nextSelectedProductId) ?? null;

      if (activeProduct) {
        await inspectProduct(activeProduct, categoryData);
      } else {
        setSelectedProductId('');
        setSelectedBatches([]);
      }
    }
  }

  useEffect(() => {
    void loadData('')
      .catch((loadError) => {
        setError(getErrorMessage(loadError, 'Unable to load inventory.'));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadData(searchTerm).catch((loadError) => {
        setError(getErrorMessage(loadError, 'Unable to search products.'));
      });
    }, 220);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm]);

  useRealtimeEvent(realtimeEvent.inventoryChanged, () => {
    void loadData(searchTerm, selectedProductId).catch(() => {
      return;
    });
  });

  async function inspectProduct(
    product: ProductSummary,
    categoryData = categories,
  ) {
    setSelectedProductId(product.id);
    setProductForm({
      id: product.id,
      sku: product.sku,
      name: product.name,
      barcode: product.barcode || '',
      description: product.description || '',
      unit: product.unit,
      salePrice: String(product.salePrice),
      categoryId:
        product.categoryId &&
        categoryData.some((category) => category.id === product.categoryId)
          ? product.categoryId
          : '',
      isActive: product.isActive,
      doesNotExpire: product.doesNotExpire,
    });
    const batches = await inventoryService.listProductBatches(product.id);
    setSelectedBatches(batches);
  }

  async function handleSaveProduct(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setFlashMessage('');

    try {
      if (productForm.id) {
        await inventoryService.updateProduct(productForm.id, {
          sku: productForm.sku,
          name: productForm.name,
          barcode: productForm.barcode || null,
          description: productForm.description || null,
          unit: productForm.unit,
          salePrice: Number(productForm.salePrice),
          categoryId: productForm.categoryId || null,
          isActive: productForm.isActive,
          doesNotExpire: productForm.doesNotExpire,
        });
        setFlashMessage('Product updated successfully.');
      } else {
        const product = await inventoryService.createProduct({
          sku: productForm.sku,
          name: productForm.name,
          barcode: productForm.barcode || undefined,
          description: productForm.description || undefined,
          unit: productForm.unit,
          salePrice: Number(productForm.salePrice),
          categoryId: productForm.categoryId || undefined,
          doesNotExpire: productForm.doesNotExpire,
        });
        setSelectedProductId(product.id);
        setFlashMessage('Product created successfully.');
        await loadData(searchTerm, product.id);
        return;
      }

      await loadData(searchTerm);
    } catch (saveError) {
      setError(getErrorMessage(saveError, 'Unable to save the product.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct() {
    if (!productForm.id) {
      return;
    }

    const productName = productForm.name.trim() || 'this product';
    if (!window.confirm(`Delete ${productName}?`)) {
      return;
    }

    setSaving(true);
    setError('');
    setFlashMessage('');

    try {
      await inventoryService.deleteProduct(productForm.id);
      setSelectedProductId('');
      setSelectedBatches([]);
      setProductForm({
        ...EMPTY_PRODUCT_FORM,
        categoryId: categories[0]?.id || '',
      });
      await loadData(searchTerm, '');
      setFlashMessage('Product deleted successfully.');
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Unable to delete the product.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveExpiredProduct(product: ProductSummary) {
    if (!product.isExpired) {
      return;
    }

    if (!window.confirm(`Remove expired product ${product.name} from the dashboard?`)) {
      return;
    }

    setSaving(true);
    setError('');
    setFlashMessage('');

    try {
      await inventoryService.updateProduct(product.id, { isActive: false });

      if (selectedProductId === product.id) {
        setSelectedProductId('');
        setSelectedBatches([]);
        setProductForm({
          ...EMPTY_PRODUCT_FORM,
          categoryId: categories[0]?.id || '',
        });
      }

      await loadData(searchTerm, '');
      setFlashMessage('Expired product removed from the dashboard.');
    } catch (removeError) {
      setError(getErrorMessage(removeError, 'Unable to remove expired product.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCategory(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setFlashMessage('');

    try {
      if (categoryForm.id) {
        await inventoryService.updateCategory(categoryForm.id, {
          name: categoryForm.name,
          description: categoryForm.description || null,
        });
        await loadData(searchTerm, selectedProductId);
        setFlashMessage('Category updated successfully.');
      } else {
        const category = await inventoryService.createCategory({
          name: categoryForm.name,
          description: categoryForm.description || undefined,
        });
        await loadData(searchTerm, selectedProductId);
        setProductForm((current) => ({ ...current, categoryId: category.id }));
        setFlashMessage('Category created successfully.');
      }

      setCategoryForm(EMPTY_CATEGORY_FORM);
    } catch (saveError) {
      setError(getErrorMessage(saveError, 'Unable to save the category.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleImportFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setError('');
    setFlashMessage('');
    setImportResult(null);
    setImportFileName(file.name);
    setImportRows([]);
    setImportErrors([]);
    setImportWarnings([]);

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setImportErrors(['Choose a .csv file.']);
      return;
    }
    if (file.size > 2_000_000) {
      setImportErrors(['CSV files must be 2 MB or smaller.']);
      return;
    }

    try {
      const parsed = parseInventoryCsv(await file.text());
      setImportRows(parsed.rows);
      setImportErrors(parsed.errors);
      setImportWarnings(parsed.warnings);
    } catch (fileError) {
      setImportErrors([
        getErrorMessage(fileError, 'Unable to read the selected CSV file.'),
      ]);
    }
  }

  function clearImportPreview() {
    setImportFileName('');
    setImportRows([]);
    setImportErrors([]);
    setImportWarnings([]);
    setImportResult(null);
  }

  async function handleImportInventory() {
    if (!importRows.length || importErrors.length || importing) {
      return;
    }

    setImporting(true);
    setError('');
    setFlashMessage('');

    try {
      const result = await inventoryService.importInventory(importRows);
      setImportResult(result);
      setImportRows([]);
      setImportFileName('');
      setImportWarnings(result.warning ? [result.warning] : []);
      setFlashMessage(
        `Imported ${result.rowCount} product(s): ${result.productsCreated} created, ${result.productsUpdated} updated, and ${result.stockUnitsAdded} stock unit(s) added.`,
      );

      try {
        await loadData(searchTerm, selectedProductId);
      } catch (refreshError) {
        setError(
          `Import succeeded, but the inventory view could not be refreshed: ${getErrorMessage(
            refreshError,
            'Please reload the page.',
          )}`,
        );
      }
    } catch (importError) {
      setError(getErrorMessage(importError, 'Unable to import this inventory file.'));
    } finally {
      setImporting(false);
    }
  }

  function downloadInventoryCsvTemplate() {
    const headers =
      'sku,name,salePrice,barcode,description,unit,category,quantity,batchNumber,expiryDate,unitCost,supplier,doesNotExpire\n';
    const fileUrl = URL.createObjectURL(
      new Blob([headers], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = 'inventory-import-template.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  }

  async function handleDeleteCategory(category: Category) {
    if (!window.confirm(`Delete ${category.name}?`)) {
      return;
    }

    setSaving(true);
    setError('');
    setFlashMessage('');

    try {
      await inventoryService.deleteCategory(category.id);
      if (categoryForm.id === category.id) {
        setCategoryForm(EMPTY_CATEGORY_FORM);
      }
      await loadData(searchTerm, selectedProductId);
      setFlashMessage('Category deleted successfully.');
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Unable to delete the category.'));
    } finally {
      setSaving(false);
    }
  }

  const highlightedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  return (
    <AppShell
      pageTitle="Inventory Management"
      pageSubtitle="Maintain the product catalog, review batch availability, and edit stock-facing product details."
      actions={
        <button
          type="button"
          className="workspace-primary-action"
          onClick={() => {
            setSelectedProductId('');
            setSelectedBatches([]);
            setProductForm({
              ...EMPTY_PRODUCT_FORM,
              categoryId: categories[0]?.id || '',
            });
          }}
        >
          Add Product
        </button>
      }
    >
      {error ? <div className="error-message">{error}</div> : null}
      {flashMessage ? <div className="success-message">{flashMessage}</div> : null}

      {importFileName || importRows.length || importErrors.length || importResult ? (
        <section className="surface-card inventory-import-preview" aria-live="polite">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Inventory Import</span>
              <h2>{importResult ? 'Import complete' : importFileName || 'CSV preview'}</h2>
            </div>
            <button
              type="button"
              className="workspace-inline-link"
              disabled={importing}
              onClick={clearImportPreview}
            >
              Close
            </button>
          </div>

          <p className="inventory-import-help">
            Match existing products by SKU. Product details are updated when supplied;
            imported quantities are added through purchase and stock records. Leave
            quantity blank to import a product without adding stock. Stock rows need a
            batch number and unit cost; expiring products also need an expiry date.
            Blank supplier names use “CSV inventory import”.
          </p>

          {importWarnings.map((warning) => (
            <div className="inventory-import-warning" key={warning} role="status">
              {warning}
            </div>
          ))}
          {importErrors.length ? (
            <div className="inventory-import-errors" role="alert">
              <strong>Fix these issues before importing:</strong>
              <ul>
                {importErrors.slice(0, 12).map((importError) => (
                  <li key={importError}>{importError}</li>
                ))}
              </ul>
              {importErrors.length > 12 ? (
                <span>And {importErrors.length - 12} more issue(s).</span>
              ) : null}
            </div>
          ) : null}

          {importRows.length ? (
            <>
              <div className="inventory-import-preview-summary">
                <strong>{importRows.length} product row(s) ready</strong>
                <span>
                  {importRows.reduce((total, row) => total + (row.quantity ?? 0), 0)}{' '}
                  stock unit(s) will be added
                </span>
              </div>
              <div className="table-card inventory-import-table">
                <table className="workspace-table">
                  <thead>
                    <tr>
                      <th>CSV row</th>
                      <th>SKU</th>
                      <th>Product</th>
                      <th>Sale price</th>
                      <th>Quantity</th>
                      <th>Batch</th>
                      <th>Expiry</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importRows.slice(0, 5).map((row) => (
                      <tr key={`${row.rowNumber}-${row.sku}`}>
                        <td>{row.rowNumber}</td>
                        <td>{row.sku}</td>
                        <td>{row.name}</td>
                        <td>{formatCurrency(row.salePrice)}</td>
                        <td>{row.quantity ?? 0}</td>
                        <td>{row.batchNumber || '—'}</td>
                        <td>{row.expiryDate || (row.doesNotExpire ? 'No expiry' : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {importRows.length > 5 ? (
                <p className="inventory-import-help">
                  Showing 5 of {importRows.length} rows. The complete file will be imported.
                </p>
              ) : null}
            </>
          ) : null}

          {importResult ? (
            <div className="inventory-import-preview-summary">
              <span>
                {importResult.productsCreated} created · {importResult.productsUpdated}{' '}
                updated · {importResult.purchaseCount} stock receipt(s)
              </span>
            </div>
          ) : null}

          <div className="button-row inventory-import-actions">
            <button
              type="button"
              className="workspace-secondary-action"
              onClick={downloadInventoryCsvTemplate}
            >
              Download CSV template
            </button>
            {importRows.length ? (
              <button
                type="button"
                className="workspace-primary-action"
                disabled={importing || saving || importErrors.length > 0}
                onClick={() => void handleImportInventory()}
              >
                {importing ? 'Importing inventory…' : `Import ${importRows.length} row(s)`}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="workspace-grid">
        <article className="surface-card surface-card-wide">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Catalog</span>
              <h2>Product management</h2>
            </div>
            <div className="inventory-catalog-tools">
              <input
                ref={importFileInputRef}
                className="inventory-import-file-input"
                type="file"
                accept=".csv,text/csv"
                aria-label="Choose inventory CSV file"
                onChange={(event) => void handleImportFileChange(event)}
              />
              <button
                type="button"
                className="workspace-secondary-action"
                disabled={importing || saving}
                onClick={() => importFileInputRef.current?.click()}
              >
                Import CSV
              </button>
              <input
                className="workspace-search"
                placeholder="Search products"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="surface-empty">Loading products…</div>
          ) : products.length ? (
            <div className="table-card">
              <table className="workspace-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Category</th>
                    <th>Available</th>
                    <th>Expiry</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <strong>{product.name}</strong>
                        {product.isExpired ? (
                          <span className="inventory-expired-badge">Expired</span>
                        ) : product.hasExpiredStock ? (
                          <span className="inventory-warning-badge">Expired stock</span>
                        ) : null}
                        <div className="table-subcopy">{product.barcode || product.unit}</div>
                      </td>
                      <td>{product.sku}</td>
                      <td>{product.categoryName || 'Uncategorized'}</td>
                      <td>{product.availableQuantity}</td>
                      <td>
                        {formatDate(
                          product.nextExpiry,
                          product.doesNotExpire ? 'No expiry date' : '—',
                        )}
                      </td>
                      <td>
                        <div className="stacked-list-actions">
                          <button
                            type="button"
                            className="workspace-inline-link"
                            onClick={() => {
                              void inspectProduct(product);
                            }}
                          >
                            {selectedProductId === product.id ? 'Selected' : 'Edit'}
                          </button>
                          {product.isExpired ? (
                            <button
                              type="button"
                              className="workspace-inline-link workspace-inline-link-danger"
                              disabled={saving}
                              onClick={() => void handleRemoveExpiredProduct(product)}
                            >
                              Remove
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="surface-empty">No products found.</div>
          )}
        </article>

        <article className="surface-card">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Editor</span>
              <h2>{productForm.id ? 'Edit product' : 'New product'}</h2>
            </div>
          </div>

          <form className="workspace-form-grid" onSubmit={handleSaveProduct}>
            <label className="workspace-field">
              <span>Product Name</span>
              <input
                value={productForm.name}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="workspace-field">
              <span>SKU</span>
              <input
                value={productForm.sku}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    sku: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="workspace-field">
              <span>Category</span>
              <select
                value={productForm.categoryId}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    categoryId: event.target.value,
                  }))
                }
              >
                <option value="">No category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>Unit</span>
              <input
                value={productForm.unit}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    unit: event.target.value,
                  }))
                }
              />
            </label>
            <label className="workspace-field">
              <span>Barcode</span>
              <input
                value={productForm.barcode}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    barcode: event.target.value,
                  }))
                }
              />
            </label>
            <label className="workspace-field">
              <span>Sale Price</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={productForm.salePrice}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    salePrice: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="workspace-field workspace-field-span-two">
              <span>Description</span>
              <textarea
                rows={4}
                value={productForm.description}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </label>
            <label className="workspace-checkbox workspace-field-span-two">
              <input
                type="checkbox"
                checked={productForm.isActive}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    isActive: event.target.checked,
                  }))
                }
              />
              Active for sale
            </label>
            <label className="workspace-checkbox workspace-field-span-two">
              <input
                type="checkbox"
                checked={productForm.doesNotExpire}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    doesNotExpire: event.target.checked,
                  }))
                }
              />
              Does not expire
            </label>
            {productForm.id ? (
              <div className="button-row workspace-field-span-two">
                <button
                  type="submit"
                  className="workspace-primary-action"
                  disabled={saving}
                >
                  {saving ? 'Saving changes…' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  className="workspace-secondary-action"
                  disabled={saving}
                  onClick={() => {
                    setSelectedProductId('');
                    setSelectedBatches([]);
                    setProductForm({
                      ...EMPTY_PRODUCT_FORM,
                      categoryId: categories[0]?.id || '',
                    });
                  }}
                >
                  New Product
                </button>
                <button
                  type="button"
                  className="workspace-danger-action"
                  disabled={saving}
                  onClick={() => void handleDeleteProduct()}
                >
                  Delete Product
                </button>
              </div>
            ) : (
              <button
                type="submit"
                className="workspace-primary-action workspace-field-span-two"
                disabled={saving}
              >
                {saving ? 'Creating product…' : 'Create Product'}
              </button>
            )}
          </form>

          <div className="surface-divider" />

          <form className="workspace-form-grid" onSubmit={handleSaveCategory}>
            <div className="surface-card-header compact">
              <div>
                <span className="surface-card-eyebrow">Support</span>
                <h2>{categoryForm.id ? 'Edit category' : 'Category registry'}</h2>
              </div>
            </div>
            <label className="workspace-field">
              <span>Category Name</span>
              <input
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="workspace-field">
              <span>Description</span>
              <input
                value={categoryForm.description}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </label>
            <div className="button-row workspace-field-span-two">
              <button
                type="submit"
                className="workspace-secondary-action"
                disabled={saving}
              >
                {saving
                  ? categoryForm.id
                    ? 'Saving category…'
                    : 'Creating category…'
                  : categoryForm.id
                    ? 'Save Category'
                    : 'Add Category'}
              </button>
              {categoryForm.id ? (
                <button
                  type="button"
                  className="workspace-inline-link"
                  disabled={saving}
                  onClick={() => setCategoryForm(EMPTY_CATEGORY_FORM)}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </form>

          {categories.length ? (
            <div className="stacked-list">
              {categories.map((category) => (
                <div key={category.id} className="stacked-list-row">
                  <div>
                    <strong>{category.name}</strong>
                    <span>{category.description || 'No description set.'}</span>
                  </div>
                  <div className="stacked-list-actions">
                    <button
                      type="button"
                      className="workspace-inline-link"
                      disabled={saving}
                      onClick={() =>
                        setCategoryForm({
                          id: category.id,
                          name: category.name,
                          description: category.description || '',
                        })
                      }
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="workspace-inline-link workspace-inline-link-danger"
                      disabled={saving}
                      onClick={() => void handleDeleteCategory(category)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="surface-empty">No categories added yet.</div>
          )}
        </article>
      </section>

      <section className="workspace-grid">
        <article className="surface-card">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Batch Snapshot</span>
              <h2>{highlightedProduct ? highlightedProduct.name : 'Select a product'}</h2>
            </div>
          </div>

          {selectedBatches.length ? (
            <div className="stacked-list">
              {selectedBatches.map((batch) => (
                <div key={batch.id} className="stacked-list-row">
                  <div>
                    <strong>Batch {batch.batchNumber}</strong>
                    {batch.isExpired ? (
                      <span className="inventory-expired-badge">Expired</span>
                    ) : batch.doesNotExpire ? (
                      <span className="inventory-neutral-badge">No expiry date</span>
                    ) : null}
                    <span>
                      Expires {formatDate(batch.expiryDate, 'No expiry date')} ·{' '}
                      {batch.supplierName || 'No supplier'}
                    </span>
                  </div>
                  <div className="stacked-list-meta">
                    <strong>{batch.quantityOnHand} on hand</strong>
                    <span>{formatCurrency(batch.unitCost)} unit cost</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="surface-empty">
              Select a product from the table to review its batches and sellable stock.
            </div>
          )}
        </article>

        <article className="surface-card">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Inventory Snapshot</span>
              <h2>Current overview</h2>
            </div>
          </div>

          <div className="summary-grid">
            <div className="summary-block">
              <span>Tracked Products</span>
              <strong>{products.length}</strong>
            </div>
            <div className="summary-block">
              <span>Active Categories</span>
              <strong>{categories.length}</strong>
            </div>
            <div className="summary-block">
              <span>Total Sellable Units</span>
              <strong>
                {products.reduce(
                  (sum, product) => sum + product.availableQuantity,
                  0,
                )}
              </strong>
            </div>
            <div className="summary-block">
              <span>Inventory Value</span>
              <strong>
                {formatCurrency(
                  products.reduce(
                    (sum, product) => sum + product.salePrice * product.totalOnHand,
                    0,
                  ),
                )}
              </strong>
            </div>
          </div>
        </article>
      </section>
    </AppShell>
  );
}
