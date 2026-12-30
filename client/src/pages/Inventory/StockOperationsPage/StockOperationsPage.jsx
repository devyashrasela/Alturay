import { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import {
  useGetProductStockQuery,
  useRecordOpeningStockMutation,
  useRecordStockInMutation,
  useRecordStockOutMutation,
} from '../../../store/api/inventoryApi';
import { addToast } from '../../../store/slices/uiSlice';
import FormField from '../../../components/ui/FormField/FormField';
import InputField from '../../../components/ui/Input/InputField';
import Button from '../../../components/ui/Button/Button';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './StockOperationsPage.css';

const MODES = [
  { id: 'in', label: 'Stock In' },
  { id: 'out', label: 'Stock Out' },
  { id: 'opening', label: 'Opening Stock' },
];

export default function StockOperationsPage() {
  const dispatch = useDispatch();
  const { activeBusinessId } = useSelector((s) => s.business);

  const [mode, setMode] = useState('in');
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [notes, setNotes] = useState('');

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

  const [recordOpeningStock, { isLoading: openingLoading }] = useRecordOpeningStockMutation();
  const [recordStockIn, { isLoading: inLoading }] = useRecordStockInMutation();
  const [recordStockOut, { isLoading: outLoading }] = useRecordStockOutMutation();

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const trackedProducts = useMemo(
    () => (prodData?.data?.products || []).filter((p) => p.track_inventory),
    [prodData]
  );

  const selectedWhId = warehouseId || warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '';
  const selectedProduct = trackedProducts.find((p) => p.id === productId);
  const whBalance = useMemo(() => {
    const list = prodStockData?.data?.warehouses || [];
    return list.find((w) => w.warehouse_id === selectedWhId) || null;
  }, [prodStockData, selectedWhId]);

  const submitting = openingLoading || inLoading || outLoading;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const qty = parseFloat(quantity);
    if (!selectedWhId || !productId || !(qty > 0)) {
      dispatch(addToast({ type: 'error', message: 'Select a warehouse, product, and valid quantity.' }));
      return;
    }

    if (mode === 'out' && whBalance && qty > whBalance.available_quantity) {
      dispatch(
        addToast({
          type: 'error',
          message: `Cannot issue ${qty}; only ${whBalance.available_quantity} available in this warehouse.`,
        })
      );
      return;
    }

    try {
      if (mode === 'opening') {
        await recordOpeningStock({
          businessId: activeBusinessId,
          warehouse_id: selectedWhId,
          product_id: productId,
          quantity: qty,
          unit_cost: unitCost !== '' ? parseFloat(unitCost) : null,
          notes: notes.trim() || null,
        }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Opening stock recorded.' }));
      } else if (mode === 'in') {
        await recordStockIn({
          businessId: activeBusinessId,
          warehouse_id: selectedWhId,
          product_id: productId,
          quantity: qty,
          unit_cost: unitCost !== '' ? parseFloat(unitCost) : null,
          notes: notes.trim() || null,
        }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Stock received.' }));
      } else {
        await recordStockOut({
          businessId: activeBusinessId,
          warehouse_id: selectedWhId,
          product_id: productId,
          quantity: qty,
          notes: notes.trim() || null,
        }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Stock issued.' }));
      }
      setQuantity('');
      setUnitCost('');
      setNotes('');
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Stock operation failed.',
        })
      );
    }
  };

  return (
    <div className="stock-ops-page">
      <div className="ph">
        <h1>Stock In / Out</h1>
        <p>Record opening balances, incoming stock receipts, and outgoing stock issues.</p>
      </div>

      <div className="stock-ops-tabs" role="tablist">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            className={`stock-ops-tab ${mode === m.id ? 'is-active' : ''}`}
            onClick={() => setMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <form className="stock-ops-card" onSubmit={handleSubmit}>
        <div className="stock-ops-grid">
          <FormField label="Warehouse" required>
            <SearchableSelectDropdown
              id="ops-warehouse"
              value={selectedWhId}
              onChange={setWarehouseId}
              options={warehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})${w.is_default ? ' — Default' : ''}`,
              }))}
              placeholder="Select warehouse..."
              searchPlaceholder="Search warehouses..."
            />
          </FormField>

          <FormField label="Tracked Product" required>
            <SearchableSelectDropdown
              id="ops-product"
              value={productId}
              onChange={setProductId}
              options={trackedProducts.map((p) => ({
                value: p.id,
                label: `${p.name}${p.sku ? ` (${p.sku})` : ''}`,
              }))}
              placeholder="Select a tracked product..."
              searchPlaceholder="Search products..."
              clearable
            />
          </FormField>
        </div>

        {selectedProduct && selectedWhId && (
          <div className="stock-ops-balance">
            <span>Current warehouse balance</span>
            <span>
              On hand: <strong>{whBalance?.quantity ?? 0} {selectedProduct.unit || 'pcs'}</strong> · Available:{' '}
              <strong>{whBalance?.available_quantity ?? 0} {selectedProduct.unit || 'pcs'}</strong>
            </span>
          </div>
        )}

        <div className="stock-ops-grid">
          <FormField label="Quantity" required>
            <InputField
              type="number"
              min="0.0001"
              step="any"
              placeholder="e.g. 10 or 2.5"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </FormField>

          {mode !== 'out' && (
            <FormField label="Unit Cost (optional)" helper="Used for weighted-average inventory valuation">
              <InputField
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </FormField>
          )}
        </div>

        <FormField label="Notes (optional)">
          <InputField
            placeholder="Supplier reference, batch note, or dispatch memo..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>

        <div className="stock-ops-actions">
          <Button type="submit" loading={submitting} disabled={!selectedWhId || !productId}>
            {mode === 'opening' ? 'Save Opening Stock' : mode === 'in' ? 'Receive Stock' : 'Issue Stock'}
          </Button>
        </div>
      </form>
    </div>
  );
}
