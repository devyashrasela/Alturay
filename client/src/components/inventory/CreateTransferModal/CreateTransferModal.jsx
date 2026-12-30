import { useState, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import { useCreateTransferMutation } from '../../../store/api/transferApi';
import { addToast } from '../../../store/slices/uiSlice';
import Modal from '../../ui/Modal/Modal';
import FormField from '../../ui/FormField/FormField';
import InputField from '../../ui/Input/InputField';
import Button from '../../ui/Button/Button';
import './CreateTransferModal.css';

function CreateTransferForm({ businessId, onClose }) {
  const dispatch = useDispatch();
  const { data: whData } = useGetWarehousesQuery(
    { businessId, is_active: true, all: true },
    { skip: !businessId }
  );
  const { data: prodData } = useGetProductsQuery(
    { businessId, limit: 200 },
    { skip: !businessId }
  );
  const [createTransfer, { isLoading }] = useCreateTransferMutation();

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const trackedProducts = useMemo(
    () => (prodData?.data?.products || []).filter((p) => p.track_inventory),
    [prodData]
  );

  const [sourceId, setSourceId] = useState('');
  const [destId, setDestId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ product_id: '', quantity: '1' }]);

  const effectiveSourceId = sourceId || warehouses[0]?.id || '';
  const effectiveDestId = destId || warehouses.find((w) => w.id !== effectiveSourceId)?.id || '';

  const updateItem = (idx, field, val) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!effectiveSourceId || !effectiveDestId || effectiveSourceId === effectiveDestId) {
      dispatch(addToast({ type: 'error', message: 'Select two different active warehouses.' }));
      return;
    }

    const parsedItems = items
      .filter((it) => it.product_id && parseFloat(it.quantity) > 0)
      .map((it) => ({
        product_id: it.product_id,
        quantity: parseFloat(it.quantity),
      }));

    if (parsedItems.length === 0) {
      dispatch(addToast({ type: 'error', message: 'Add at least one tracked product with quantity > 0.' }));
      return;
    }

    try {
      await createTransfer({
        businessId,
        source_warehouse_id: effectiveSourceId,
        destination_warehouse_id: effectiveDestId,
        notes: notes.trim() || null,
        items: parsedItems,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Stock transfer created as draft.' }));
      onClose();
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to create transfer.',
        })
      );
    }
  };

  return (
    <form className="tr-modal-form" onSubmit={handleSubmit}>
      <div className="tr-modal-grid">
        <FormField label="Source Warehouse" required>
          <select
            className="tr-select"
            value={effectiveSourceId}
            onChange={(e) => setSourceId(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Destination Warehouse" required>
          <select
            className="tr-select"
            value={effectiveDestId}
            onChange={(e) => setDestId(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id} disabled={w.id === effectiveSourceId}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <div className="tr-items-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>Items</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setItems((prev) => [...prev, { product_id: '', quantity: '1' }])}
          >
            Add line
          </Button>
        </div>

        {items.map((item, idx) => (
          <div className="tr-item-row" key={idx}>
            <select
              className="tr-select"
              value={item.product_id}
              onChange={(e) => updateItem(idx, 'product_id', e.target.value)}
            >
              <option value="">Select tracked product...</option>
              {trackedProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.sku ? `(${p.sku})` : ''}
                </option>
              ))}
            </select>

            <InputField
              type="number"
              min="0.0001"
              step="any"
              value={item.quantity}
              onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
            />

            {items.length > 1 && (
              <button
                type="button"
                className="tr-remove-btn"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      <FormField label="Notes (optional)">
        <InputField
          placeholder="Transfer reference or carrier notes..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormField>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={isLoading}>
          Create Transfer
        </Button>
      </div>
    </form>
  );
}

export default function CreateTransferModal({ isOpen, onClose, businessId }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="New Stock Transfer" size="md">
      {isOpen && <CreateTransferForm businessId={businessId} onClose={onClose} />}
    </Modal>
  );
}
