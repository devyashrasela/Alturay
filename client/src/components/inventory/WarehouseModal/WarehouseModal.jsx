import { useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  useCreateWarehouseMutation,
  useUpdateWarehouseMutation,
} from '../../../store/api/warehouseApi';
import { addToast } from '../../../store/slices/uiSlice';
import Modal from '../../ui/Modal/Modal';
import FormField from '../../ui/FormField/FormField';
import InputField from '../../ui/Input/InputField';
import Button from '../../ui/Button/Button';
import './WarehouseModal.css';

const CODE_REGEX = /^[A-Z0-9_-]+$/;

function WarehouseFormBody({ businessId, warehouse, onClose, onSuccess }) {
  const dispatch = useDispatch();
  const [createWarehouse, { isLoading: creating }] = useCreateWarehouseMutation();
  const [updateWarehouse, { isLoading: updating }] = useUpdateWarehouseMutation();

  const [form, setForm] = useState({
    name: warehouse?.name || '',
    code: warehouse?.code || '',
    address: warehouse?.address || '',
    is_default: Boolean(warehouse?.is_default),
  });
  const [errors, setErrors] = useState({});

  const validate = () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Warehouse name is required.';
    const normalizedCode = form.code.trim().toUpperCase();
    if (!normalizedCode) {
      nextErrors.code = 'Warehouse code is required.';
    } else if (!CODE_REGEX.test(normalizedCode)) {
      nextErrors.code = 'Use only letters, numbers, hyphens, and underscores.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const payload = {
      businessId,
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      address: form.address.trim() || null,
    };

    try {
      let saved;
      if (warehouse) {
        const res = await updateWarehouse({
          ...payload,
          warehouseId: warehouse.id,
        }).unwrap();
        saved = res?.data?.warehouse;
        dispatch(addToast({ type: 'success', message: 'Warehouse updated.' }));
      } else {
        const res = await createWarehouse({
          ...payload,
          is_default: form.is_default,
        }).unwrap();
        saved = res?.data?.warehouse;
        dispatch(addToast({ type: 'success', message: 'Warehouse created.' }));
      }
      onSuccess?.(saved);
      onClose();
    } catch (err) {
      const msg =
        err?.data?.error?.details?.[0]?.message ||
        err?.data?.error?.message ||
        'Failed to save warehouse.';
      dispatch(addToast({ type: 'error', message: msg }));
    }
  };

  return (
    <form className="wh-modal-form" onSubmit={handleSubmit}>
      <FormField label="Warehouse Name" required error={errors.name}>
        <InputField
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder="e.g., Main Warehouse"
          autoFocus
        />
      </FormField>

      <FormField
        label="Warehouse Code"
        required
        error={errors.code}
        hint="Unique short code within this business (e.g., MAIN, WH-02)"
      >
        <InputField
          value={form.code}
          onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
          placeholder="e.g., WH-02"
        />
      </FormField>

      <FormField label="Address">
        <InputField
          multiline
          rows={3}
          value={form.address}
          onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
          placeholder="Street address, city, state..."
        />
      </FormField>

      {!warehouse && (
        <label className="wh-modal-checkbox">
          <input
            type="checkbox"
            checked={form.is_default}
            onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
          />
          <span>Set as default warehouse</span>
        </label>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={creating || updating}>
          {warehouse ? 'Update Warehouse' : 'Create Warehouse'}
        </Button>
      </div>
    </form>
  );
}

export default function WarehouseModal({ isOpen, onClose, businessId, warehouse = null, onSuccess }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={warehouse ? 'Edit Warehouse' : 'Add Warehouse'}
      size="sm"
    >
      {isOpen && (
        <WarehouseFormBody
          key={warehouse?.id || 'new'}
          businessId={businessId}
          warehouse={warehouse}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  );
}
