import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useLocation, useOutletContext } from 'react-router-dom';
import {
  useGetProductsQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
} from '../../../store/api/productApi';
import { useGetStockQuery } from '../../../store/api/inventoryApi';
import { addToast, openDock, closeDock, updateDockData } from '../../../store/slices/uiSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import Icon from '../../../components/ui/Icon/Icon';
import DataTable from '../../../components/ui/DataTable';
import Modal from '../../../components/ui/Modal/Modal';
import ConfirmDialog from '../../../components/ui/ConfirmDialog/ConfirmDialog';
import FormField from '../../../components/ui/FormField/FormField';
import InputField from '../../../components/ui/Input/InputField';
import Button from '../../../components/ui/Button/Button';
import { formatCurrency } from '../../../utils/formatCurrency';
import './ProductsPage.css';

const EMPTY_FORM = {
  name: '',
  description: '',
  selling_price: '',
  cost_price: '',
  mrp: '',
  tax_rate: '0',
  unit: 'pcs',
  track_inventory: false,
  low_stock_threshold: '0',
};

export default function ProductsPage() {
  const dispatch = useDispatch();
  const location = useLocation();
  const { registerDockActions } = useOutletContext() || {};
  const { activeBusinessId, activeBusiness } = useSelector((s) => s.business);
  const { dock } = useSelector((s) => s.ui);
  const { can } = usePermissions();

  const canCreate = can('product.create');
  const canUpdate = can('product.update');
  const canDelete = can('product.delete');
  const canViewInventory = can('inventory.view');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [deleteProduct, setDeleteProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data, isLoading } = useGetProductsQuery(
    { businessId: activeBusinessId, page, search },
    { skip: !activeBusinessId }
  );
  const { data: stockData } = useGetStockQuery(
    { businessId: activeBusinessId, limit: 200 },
    { skip: !activeBusinessId || !canViewInventory }
  );
  const stockByProductId = useMemo(() => {
    const map = new Map();
    const list = stockData?.data?.stock || [];
    for (const item of list) {
      if (item?.product?.id) map.set(item.product.id, item);
    }
    return map;
  }, [stockData]);
  const [createProduct, { isLoading: creating }] = useCreateProductMutation();
  const [updateProduct, { isLoading: updating }] = useUpdateProductMutation();
  const [deleteProductMutation, { isLoading: deleting }] = useDeleteProductMutation();

  const products = data?.data?.products || [];
  const meta = data?.meta || {};
  const selectedProductId = dock?.open && dock?.type === 'product' ? dock.data?.id : null;

  // Auto-open create modal if navigated with ?add=1 or ?create=1 and permitted
  useEffect(() => {
    if (!canCreate) return;
    const params = new URLSearchParams(location.search);
    if (params.get('add') === '1' || params.get('create') === '1') {
      setEditProduct(null);
      setForm(EMPTY_FORM);
      setShowModal(true);
    }
  }, [location.search, canCreate]);

  const openCreate = () => {
    setEditProduct(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = useCallback((p) => {
    setEditProduct(p);
    setForm({
      name: p.name,
      description: p.description || '',
      selling_price: p.selling_price ?? '',
      cost_price: p.cost_price ?? '',
      mrp: p.mrp ?? '',
      tax_rate: p.tax_rate,
      unit: p.unit || 'pcs',
      track_inventory: Boolean(p.track_inventory),
      low_stock_threshold: p.low_stock_threshold ?? '0',
    });
    setShowModal(true);
  }, []);

  // Expose product edit/delete to the right dock, permission-gated like the row actions
  useEffect(() => {
    if (!registerDockActions) return undefined;
    return registerDockActions({
      onEdit: canUpdate ? openEdit : undefined,
      onDelete: canDelete ? setDeleteProduct : undefined,
    });
  }, [registerDockActions, openEdit, canUpdate, canDelete]);

  const handleRowClick = (product) => {
    if (selectedProductId === product.id) {
      dispatch(closeDock());
    } else {
      dispatch(
        openDock({
          type: 'product',
          data: {
            ...product,
            business: activeBusiness,
          },
        })
      );
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.cost_price === '' || form.cost_price === null || Number(form.cost_price) < 0) {
      dispatch(addToast({ type: 'error', message: 'Please enter a valid cost price.' }));
      return;
    }
    const payload = {
      ...form,
      cost_price: form.cost_price,
      mrp: form.mrp === '' || form.mrp === null ? null : form.mrp,
      track_inventory: Boolean(form.track_inventory),
      low_stock_threshold: form.track_inventory ? (parseFloat(form.low_stock_threshold) || 0) : 0,
    };
    try {
      if (editProduct) {
        const result = await updateProduct({
          businessId: activeBusinessId,
          productId: editProduct.id,
          ...payload,
        }).unwrap();
        if (editProduct.id === selectedProductId && result?.data?.product) {
          dispatch(updateDockData({ ...result.data.product, business: activeBusiness }));
        }
        dispatch(addToast({ type: 'success', message: 'Product updated.' }));
      } else {
        await createProduct({ businessId: activeBusinessId, ...payload }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Product created.' }));
      }
      setShowModal(false);
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to save product.',
        })
      );
    }
  };

  const handleDelete = async () => {
    try {
      await deleteProductMutation({
        businessId: activeBusinessId,
        productId: deleteProduct.id,
      }).unwrap();
      if (deleteProduct.id === selectedProductId) {
        dispatch(closeDock());
      }
      dispatch(addToast({ type: 'success', message: 'Product deleted.' }));
      setDeleteProduct(null);
    } catch {
      dispatch(addToast({ type: 'error', message: 'Failed to delete product.' }));
    }
  };

  const showActions = !dock?.open && (canUpdate || canDelete);

  const columns = [
    {
      key: 'name',
      header: 'Product',
      width: '26%',
      render: (p) => (
        <div className="products-name-cell">
          <div className="products-name-title">{p.name}</div>
          {p.description ? (
            <div className="products-name-desc" title={p.description}>
              {p.description}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'sku',
      header: 'SKU',
      width: '12%',
      render: (p) => p.sku || '–',
    },
    {
      key: 'unit',
      header: 'Unit',
      width: '8%',
      render: (p) => p.unit || 'pcs',
    },
    {
      key: 'cost_price',
      header: 'Cost Price',
      width: '13%',
      align: 'right',
      price: true,
      render: (p) =>
        p.cost_price != null ? formatCurrency(p.cost_price, activeBusiness?.currency) : '–',
    },
    {
      key: 'selling_price',
      header: 'Selling Price',
      width: '13%',
      align: 'right',
      price: true,
      render: (p) => formatCurrency(p.selling_price, activeBusiness?.currency),
    },
    {
      key: 'tax_rate',
      header: 'Tax %',
      width: '8%',
      tax: true,
      render: (p) => `${p.tax_rate}%`,
    },
    {
      key: 'stock',
      header: 'Stock',
      width: showActions ? '10%' : '20%',
      render: (p) => {
        if (!p.track_inventory) {
          return <span className="products-stock-muted">Untracked</span>;
        }
        const entry = stockByProductId.get(p.id);
        const avail = entry ? entry.available_quantity : 0;
        const low = entry ? entry.is_low_stock : avail <= Number(p.low_stock_threshold || 0);
        return (
          <span className={`products-stock-pill ${low ? 'is-low' : 'is-ok'}`}>
            {avail} {p.unit || 'pcs'}
          </span>
        );
      },
    },
    ...(showActions
      ? [
          {
            key: 'actions',
            header: 'Actions',
            width: '12%',
            align: 'right',
            render: (p) => (
              <DataTable.RowActions>
                {canUpdate && (
                  <DataTable.ActionButton
                    icon="edit"
                    label={`Edit ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEdit(p);
                    }}
                  />
                )}
                {canDelete && (
                  <DataTable.ActionButton
                    icon="trash"
                    variant="danger"
                    label={`Delete ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteProduct(p);
                    }}
                  />
                )}
              </DataTable.RowActions>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="products-page">
      <div className="ph">
        <div className="ph-left">
          <h1>Products</h1>
          <p>Manage your product catalog for {activeBusiness?.name || 'your business'}.</p>
        </div>

        <div className="actions">
          {canCreate && (
            <button
              type="button"
              className="btn primary"
              onClick={openCreate}
            >
              Add product
            </button>
          )}
        </div>
      </div>

      <DataTable>
        <DataTable.Toolbar>
          <DataTable.Search
            placeholder="Search products"
            ariaLabel="Search products"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
          />
          <DataTable.Segment
            label="Show all"
            icon="updown"
            onClick={() => {}}
          />
          <DataTable.Segment
            label="Last modified"
            icon="updown"
            onClick={() => {}}
          />
        </DataTable.Toolbar>

        <DataTable.Content
          isLoading={isLoading}
          isEmpty={products.length === 0}
          emptyState={{
            icon: <Icon name="pkg" size={36} />,
            title: 'No products yet',
            description: 'Add your first product to start creating invoices and bills.',
            actionLabel: canCreate ? 'Add product' : undefined,
            onAction: canCreate ? openCreate : undefined,
          }}
          columns={columns}
          data={products}
          onRowClick={handleRowClick}
          selectedId={selectedProductId}
        />

        <DataTable.Pagination
          page={page}
          meta={meta}
          onPageChange={setPage}
          limit={20}
        />
      </DataTable>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editProduct ? 'Edit Product' : 'Add Product'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} loading={creating || updating}>
              {editProduct ? 'Save Changes' : 'Add Product'}
            </Button>
          </>
        }
      >
        <div className="form-stack">
          <FormField label="Product name" required>
            <InputField
              id="p-name"
              name="name"
              placeholder="e.g. Website Design"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </FormField>
          <div className="form-grid-2">
            <FormField label="Cost price" required>
              <InputField
                id="p-cost-price"
                type="number"
                name="cost_price"
                min="0"
                step="any"
                required
                placeholder="0.00"
                value={form.cost_price}
                onChange={(e) => setForm((f) => ({ ...f, cost_price: e.target.value }))}
              />
            </FormField>
            <FormField label="Selling price" required>
              <InputField
                id="p-price"
                type="number"
                name="selling_price"
                min="0"
                step="any"
                placeholder="0.00"
                value={form.selling_price}
                onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
              />
            </FormField>
          </div>
          <div className="form-grid-2">
            <FormField label="MRP (optional)">
              <InputField
                id="p-mrp"
                type="number"
                name="mrp"
                min="0"
                step="any"
                placeholder="0.00"
                value={form.mrp}
                onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
              />
            </FormField>
            <FormField label="Unit">
              <InputField
                id="p-unit"
                name="unit"
                placeholder="pcs"
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
              />
            </FormField>
          </div>
          <FormField label="Tax rate %" helper="e.g. 18 for 18% GST">
            <InputField
              id="p-tax"
              type="number"
              name="tax_rate"
              placeholder="0"
              value={form.tax_rate}
              onChange={(e) => setForm((f) => ({ ...f, tax_rate: e.target.value }))}
            />
          </FormField>
          <FormField label="Description (optional)">
            <InputField
              textarea
              id="p-desc"
              name="description"
              placeholder="Short description…"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>
          <div className="products-inventory-box">
            <label className="products-inventory-toggle">
              <input
                type="checkbox"
                checked={Boolean(form.track_inventory)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, track_inventory: e.target.checked }))
                }
              />
              <span>Track inventory for this product</span>
            </label>
            {form.track_inventory && (
              <FormField
                label="Low-stock threshold"
                helper="Alert when available quantity falls at or below this level"
              >
                <InputField
                  id="p-threshold"
                  type="number"
                  min="0"
                  step="any"
                  name="low_stock_threshold"
                  placeholder="0"
                  value={form.low_stock_threshold}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, low_stock_threshold: e.target.value }))
                  }
                />
              </FormField>
            )}
          </div>
        </div>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deleteProduct)}
        onClose={() => setDeleteProduct(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteProduct?.name}"? This cannot be undone.`}
      />
    </div>
  );
}
