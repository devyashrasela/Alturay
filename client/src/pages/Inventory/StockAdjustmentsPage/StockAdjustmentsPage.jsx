import { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import {
  useGetAdjustmentsQuery,
  useGetProductStockQuery,
  useRecordStockAdjustmentMutation,
} from '../../../store/api/inventoryApi';
import { addToast } from '../../../store/slices/uiSlice';
import DataTable from '../../../components/ui/DataTable';
import FormField from '../../../components/ui/FormField/FormField';
import InputField from '../../../components/ui/Input/InputField';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './StockAdjustmentsPage.css';

export default function StockAdjustmentsPage() {
  const dispatch = useDispatch();
  const { activeBusinessId } = useSelector((s) => s.business);

  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [direction, setDirection] = useState('increase');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [page, setPage] = useState(1);

  const { data: whData } = useGetWarehousesQuery(
    { businessId: activeBusinessId, is_active: true, all: true },
    { skip: !activeBusinessId }
  );
  const { data: prodData } = useGetProductsQuery(
    { businessId: activeBusinessId, limit: 200 },
    { skip: !activeBusinessId }
  );
  const { data: prodStockData } = useGetProductStockQuery(
    { businessId: activeBusinessId, productId },
    { skip: !activeBusinessId || !productId }
  );
  const { data: adjData, isLoading } = useGetAdjustmentsQuery(
    { businessId: activeBusinessId, page },
    { skip: !activeBusinessId }
  );
  const [recordAdjustment, { isLoading: saving }] = useRecordStockAdjustmentMutation();

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const trackedProducts = useMemo(
    () => (prodData?.data?.products || []).filter((p) => p.track_inventory),
    [prodData]
  );
  const selectedWhId = warehouseId || warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '';
  const whBalance = useMemo(() => {
    const list = prodStockData?.data?.warehouses || [];
    return list.find((w) => w.warehouse_id === selectedWhId) || null;
  }, [prodStockData, selectedWhId]);

  const adjustments = adjData?.data?.adjustments || [];
  const meta = adjData?.meta || {};

  const handleSubmit = async (e) => {
    e.preventDefault();
    const absQty = parseFloat(quantity);
    if (!selectedWhId || !productId || !(absQty > 0) || !reason.trim()) {
      dispatch(addToast({ type: 'error', message: 'Fill in warehouse, product, quantity, and reason.' }));
      return;
    }

    const signedQty = direction === 'decrease' ? -absQty : absQty;
    try {
      await recordAdjustment({
        businessId: activeBusinessId,
        warehouse_id: selectedWhId,
        product_id: productId,
        quantity: signedQty,
        reason: reason.trim(),
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Stock adjustment recorded.' }));
      setQuantity('');
      setReason('');
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to record adjustment.',
        })
      );
    }
  };

  const columns = [
    {
      key: 'created_at',
      header: 'Date',
      width: '18%',
      render: (a) => new Date(a.created_at).toLocaleString(),
    },
    {
      key: 'product',
      header: 'Product',
      width: '22%',
      render: (a) => a.product?.name || '–',
    },
    {
      key: 'warehouse',
      header: 'Warehouse',
      width: '16%',
      render: (a) => a.warehouse ? `${a.warehouse.name} (${a.warehouse.code})` : '–',
    },
    {
      key: 'quantity',
      header: 'Adjustment',
      width: '14%',
      align: 'right',
      render: (a) => {
        const val = Number(a.quantity);
        return (
          <span className={val >= 0 ? 'stock-adj-delta--pos' : 'stock-adj-delta--neg'}>
            {val >= 0 ? `+${val}` : val} {a.product?.unit || ''}
          </span>
        );
      },
    },
    {
      key: 'notes',
      header: 'Reason',
      width: '20%',
      render: (a) => a.notes || '–',
    },
    {
      key: 'creator',
      header: 'By',
      width: '10%',
      render: (a) => a.creator?.name || '–',
    },
  ];

  return (
    <div className="stock-adj-page">
      <div className="ph">
        <h1>Stock Adjustments</h1>
        <p>Reconcile physical stock counts with an immutable audit trail.</p>
      </div>

      <form className="stock-adj-card" onSubmit={handleSubmit}>
        <div className="stock-adj-grid">
          <FormField label="Warehouse" required>
            <SearchableSelectDropdown
              id="adj-warehouse"
              value={selectedWhId}
              onChange={setWarehouseId}
              options={warehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              }))}
              placeholder="Select warehouse..."
              searchPlaceholder="Search warehouses..."
            />
          </FormField>

          <FormField label="Tracked Product" required>
            <SearchableSelectDropdown
              id="adj-product"
              value={productId}
              onChange={setProductId}
              options={trackedProducts.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              placeholder="Select product..."
              searchPlaceholder="Search products..."
              clearable
            />
          </FormField>

          <FormField label="Direction" required>
            <SearchableSelectDropdown
              id="adj-direction"
              value={direction}
              onChange={setDirection}
              searchable={false}
              options={[
                { value: 'increase', label: 'Increase (+)' },
                { value: 'decrease', label: 'Decrease (-)' },
              ]}
            />
          </FormField>

          <FormField label="Quantity" required>
            <InputField
              type="number"
              min="0.0001"
              step="any"
              placeholder="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Reason" required>
          <InputField
            placeholder="e.g., Physical cycle count variance, damaged in storage..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>

        <div className="stock-adj-footer">
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>
            {productId && selectedWhId
              ? `Available in selected warehouse: ${whBalance?.available_quantity ?? 0}`
              : 'Select a warehouse and product to view current balance.'}
          </span>
          <Button type="submit" loading={saving} disabled={!selectedWhId || !productId}>
            Record Adjustment
          </Button>
        </div>
      </form>

      <DataTable>
        <DataTable.Content
          isLoading={isLoading}
          isEmpty={adjustments.length === 0}
          emptyState={{
            icon: <Icon name="sliders" size={36} />,
            title: 'No adjustments yet',
            description: 'Stock adjustments will appear here with their reason and user.',
          }}
          columns={columns}
          data={adjustments}
        />
        <DataTable.Pagination
          page={meta.page || page}
          meta={meta}
          onPageChange={setPage}
          limit={20}
        />
      </DataTable>
    </div>
  );
}
