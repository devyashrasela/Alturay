import { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import {
  useGetWarehouseStockQuery,
  useRecordBulkStockMutation,
} from '../../../store/api/inventoryApi';
import { addToast } from '../../../store/slices/uiSlice';
import FormField from '../../../components/ui/FormField/FormField';
import InputField from '../../../components/ui/Input/InputField';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './StockOperationsPage.css';

const MODES = [
  { id: 'in', label: 'Stock In' },
  { id: 'out', label: 'Stock Out' },
  { id: 'opening', label: 'Opening Stock' },
];

const EMPTY_LINE = { product_id: '', quantity: '', unit_cost: '' };

export default function StockOperationsPage() {
  const dispatch = useDispatch();
  const { activeBusinessId } = useSelector((s) => s.business);

  const [mode, setMode] = useState('in');
  const [warehouseId, setWarehouseId] = useState('');
  const [lines, setLines] = useState([{ ...EMPTY_LINE }]);
  const [notes, setNotes] = useState('');

  const { data: whData } = useGetWarehousesQuery(
    { businessId: activeBusinessId, is_active: true, all: true },
    { skip: !activeBusinessId }
  );
  const { data: prodData } = useGetProductsQuery(
    { businessId: activeBusinessId, limit: 200 },
    { skip: !activeBusinessId }
  );

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const trackedProducts = useMemo(
    () => (prodData?.data?.products || []).filter((p) => p.track_inventory),
    [prodData]
  );

  const selectedWhId =
    warehouseId || warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '';

  const { data: whStockData } = useGetWarehouseStockQuery(
    { businessId: activeBusinessId, warehouseId: selectedWhId, limit: 200 },
    { skip: !activeBusinessId || !selectedWhId }
  );

  const availByProductId = useMemo(() => {
    const map = new Map();
    const list = whStockData?.data?.stock || [];
    for (const row of list) {
      if (row?.product?.id) map.set(row.product.id, row.available_quantity);
    }
    return map;
  }, [whStockData]);

  const productById = useMemo(
    () => new Map(trackedProducts.map((p) => [p.id, p])),
    [trackedProducts]
  );

  const selectedProductIds = useMemo(
    () => new Set(lines.map((l) => l.product_id).filter(Boolean)),
    [lines]
  );

  const [recordBulkStock, { isLoading: submitting }] = useRecordBulkStockMutation();

  const updateLine = (idx, field, val) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (field === 'product_id') {
          const prod = val ? productById.get(val) : null;
          return {
            ...l,
            product_id: val,
            unit_cost: prod?.cost_price != null ? String(prod.cost_price) : '',
          };
        }
        return { ...l, [field]: val };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedWhId) {
      dispatch(addToast({ type: 'error', message: 'Select an active warehouse.' }));
      return;
    }

    const validLines = lines.filter((l) => l.product_id || l.quantity);
    if (validLines.length === 0) {
      dispatch(addToast({ type: 'error', message: 'Add at least one product line.' }));
      return;
    }

    const seen = new Set();
    const payloadItems = [];
    for (const l of validLines) {
      const qty = parseFloat(l.quantity);
      if (!l.product_id || !(qty > 0)) {
        dispatch(
          addToast({ type: 'error', message: 'Each line must have a product and quantity > 0.' })
        );
        return;
      }
      if (seen.has(l.product_id)) {
        dispatch(
          addToast({ type: 'error', message: 'Each product can only appear once per batch.' })
        );
        return;
      }
      seen.add(l.product_id);

      if (mode === 'out') {
        const avail = availByProductId.get(l.product_id) ?? 0;
        if (qty > avail) {
          const prodName = productById.get(l.product_id)?.name || 'Selected product';
          dispatch(
            addToast({
              type: 'error',
              message: `Cannot issue ${qty} of "${prodName}"; only ${avail} available in this warehouse.`,
            })
          );
          return;
        }
      }

      payloadItems.push({
        product_id: l.product_id,
        quantity: qty,
        unit_cost:
          mode !== 'out' && l.unit_cost !== '' && l.unit_cost !== null
            ? parseFloat(l.unit_cost)
            : null,
      });
    }

    try {
      await recordBulkStock({
        businessId: activeBusinessId,
        warehouse_id: selectedWhId,
        mode,
        items: payloadItems,
        notes: notes.trim() || null,
      }).unwrap();

      const label =
        mode === 'opening'
          ? `Opening stock saved for ${payloadItems.length} product(s).`
          : mode === 'in'
            ? `Received stock for ${payloadItems.length} product(s).`
            : `Issued stock for ${payloadItems.length} product(s).`;
      dispatch(addToast({ type: 'success', message: label }));
      setLines([{ ...EMPTY_LINE }]);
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
        <p>
          Record opening balances, incoming receipts, or outgoing issues for one or multiple
          products at once.
        </p>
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

        <div className="stock-ops-lines-header">
          <span className="stock-ops-lines-title">Products</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={trackedProducts.length > 0 && lines.length >= trackedProducts.length}
            onClick={() => setLines((prev) => [...prev, { ...EMPTY_LINE }])}
          >
            <Icon name="plus" size={14} />
            Add product
          </Button>
        </div>

        <div className="stock-ops-lines">
          {lines.map((line, idx) => {
            const prod = line.product_id ? productById.get(line.product_id) : null;
            const avail = prod ? availByProductId.get(prod.id) ?? 0 : 0;
            const qtyNum = parseFloat(line.quantity) || 0;
            const over = mode === 'out' && prod && qtyNum > avail;

            return (
              <div
                key={idx}
                className={`stock-ops-line-row ${mode === 'out' ? 'stock-ops-line-row--out' : ''}`}
              >
                <div>
                  <SearchableSelectDropdown
                    id={`ops-product-${idx}`}
                    value={line.product_id}
                    onChange={(val) => updateLine(idx, 'product_id', val)}
                    options={trackedProducts
                      .filter((p) => p.id === line.product_id || !selectedProductIds.has(p.id))
                      .map((p) => ({
                        value: p.id,
                        label: `${p.name}${p.sku ? ` (${p.sku})` : ''}`,
                      }))}
                    placeholder="Select tracked product..."
                    searchPlaceholder="Search products..."
                    clearable
                  />
                  {prod && (
                    <span className={`stock-ops-avail ${over ? 'stock-ops-avail--over' : ''}`}>
                      Available in warehouse: {avail} {prod.unit || 'pcs'}
                    </span>
                  )}
                </div>

                <InputField
                  type="number"
                  min="0.0001"
                  step="any"
                  aria-label="Quantity"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                />

                {mode !== 'out' && (
                  <InputField
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Unit cost"
                    placeholder="Unit cost"
                    value={line.unit_cost}
                    onChange={(e) => updateLine(idx, 'unit_cost', e.target.value)}
                  />
                )}

                {lines.length > 1 ? (
                  <button
                    type="button"
                    className="stock-ops-remove-btn"
                    aria-label="Remove product line"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    ×
                  </button>
                ) : (
                  <span />
                )}
              </div>
            );
          })}
        </div>

        <FormField label="Notes (optional)">
          <InputField
            placeholder="Supplier reference, batch note, or dispatch memo..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>

        <div className="stock-ops-actions">
          <Button type="submit" size="sm" loading={submitting} disabled={!selectedWhId}>
            {mode === 'opening'
              ? 'Save Opening Stock'
              : mode === 'in'
                ? 'Receive Stock'
                : 'Issue Stock'}
          </Button>
        </div>
      </form>
    </div>
  );
}
