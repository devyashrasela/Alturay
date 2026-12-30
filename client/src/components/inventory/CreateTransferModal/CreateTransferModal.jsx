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
import SearchableSelectDropdown from '../../ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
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
          <SearchableSelectDropdown
            id="tr-source-wh"
            value={effectiveSourceId}
            onChange={setSourceId}
            options={warehouses.map((w) => ({
              value: w.id,
              label: `${w.name} (${w.code})`,
            }))}
            placeholder="Select source..."
            searchPlaceholder="Search warehouses..."
          />
        </FormField>

        <FormField label="Destination Warehouse" required>
          <SearchableSelectDropdown
            id="tr-dest-wh"
            value={effectiveDestId}
            onChange={setDestId}
            options={warehouses
              .filter((w) => w.id !== effectiveSourceId)
              .map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              }))}
            placeholder="Select destination..."
            searchPlaceholder="Search warehouses..."
          />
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
            <SearchableSelectDropdown
              id={`tr-item-prod-${idx}`}
              value={item.product_id}
              onChange={(val) => updateItem(idx, 'product_id', val)}
              options={trackedProducts.map((p) => ({
                value: p.id,
                label: `${p.name}${p.sku ? ` (${p.sku})` : ''}`,
              }))}
              placeholder="Select tracked product..."
              searchPlaceholder="Search products..."
              clearable
            />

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
