import { useState, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import {
  useGetProductStockQuery,
  useRecordStockAdjustmentMutation,
} from '../../../store/api/inventoryApi';
import { addToast } from '../../../store/slices/uiSlice';
import Modal from '../../ui/Modal/Modal';
import FormField from '../../ui/FormField/FormField';
import InputField from '../../ui/Input/InputField';
import Button from '../../ui/Button/Button';
import SearchableSelectDropdown from '../../ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './StockAdjustmentModal.css';

function StockAdjustmentFormBody({ businessId, onClose }) {
  const dispatch = useDispatch();

  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [direction, setDirection] = useState('increase');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');

  const { data: whData } = useGetWarehousesQuery(
    { businessId, is_active: true, all: true },
    { skip: !businessId }
  );
  const { data: prodData } = useGetProductsQuery(
    { businessId, limit: 200 },
    { skip: !businessId }
  );
  const { data: prodStockData } = useGetProductStockQuery(
    { businessId, productId },
    { skip: !businessId || !productId }
  );
  const [recordAdjustment, { isLoading: saving }] = useRecordStockAdjustmentMutation();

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
        businessId,
        warehouse_id: selectedWhId,
        product_id: productId,
        quantity: signedQty,
        reason: reason.trim(),
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Stock adjustment recorded.' }));
      onClose();
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to record adjustment.',
        })
      );
    }
  };

  return (
    <form className="adj-modal-form" onSubmit={handleSubmit}>
      <div className="adj-modal-grid">
        <FormField label="Warehouse" required>
          <SearchableSelectDropdown
            id="adj-modal-warehouse"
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
            id="adj-modal-product"
            value={productId}
            onChange={setProductId}
            options={trackedProducts.map((p) => ({
              value: p.id,
              label: `${p.name}${p.sku ? ` (${p.sku})` : ''}`,
            }))}
            placeholder="Select product..."
            searchPlaceholder="Search products..."
            clearable
          />
        </FormField>
      </div>

      {selectedProduct && selectedWhId && (
        <div className="adj-modal-balance">
          <span>Available in selected warehouse</span>
          <strong>
            {whBalance?.available_quantity ?? 0} {selectedProduct.unit || 'pcs'}
          </strong>
        </div>
      )}

      <div className="adj-modal-grid">
        <FormField label="Direction" required>
          <SearchableSelectDropdown
            id="adj-modal-direction"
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

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={!selectedWhId || !productId}>
          Record Adjustment
        </Button>
      </div>
    </form>
  );
}

export default function StockAdjustmentModal({ isOpen, onClose, businessId }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record Stock Adjustment" size="md">
      {isOpen && <StockAdjustmentFormBody businessId={businessId} onClose={onClose} />}
    </Modal>
  );
}
