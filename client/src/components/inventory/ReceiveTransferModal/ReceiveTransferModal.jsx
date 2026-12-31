import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useReceiveTransferMutation } from '../../../store/api/transferApi';
import { addToast } from '../../../store/slices/uiSlice';
import Modal from '../../ui/Modal/Modal';
import FormField from '../../ui/FormField/FormField';
import InputField from '../../ui/Input/InputField';
import Button from '../../ui/Button/Button';
import './ReceiveTransferModal.css';

function ReceiveTransferBody({ businessId, transfer, onClose }) {
  const dispatch = useDispatch();
  const [receiveTransfer, { isLoading }] = useReceiveTransferMutation();

  const [lines, setLines] = useState(() =>
    (transfer.items || []).map((it) => {
      const rem = Math.max(
        0,
        Number(it.quantity) - Number(it.received_quantity || 0) - Number(it.damaged_quantity || 0)
      );
      return {
        product_id: it.product_id,
        name: it.product?.name || it.product_id,
        ordered: Number(it.quantity),
        remaining: rem,
        received_quantity: String(rem),
        damaged_quantity: '0',
      };
    })
  );
  const [notes, setNotes] = useState('');

  const updateLine = (idx, field, val) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payloadItems = lines
      .map((l) => ({
        product_id: l.product_id,
        received_quantity: parseFloat(l.received_quantity) || 0,
        damaged_quantity: parseFloat(l.damaged_quantity) || 0,
      }))
      .filter((l) => l.received_quantity + l.damaged_quantity > 0);

    if (payloadItems.length === 0) {
      dispatch(addToast({ type: 'error', message: 'Enter at least one received or damaged quantity.' }));
      return;
    }

    try {
      await receiveTransfer({
        businessId,
        transferId: transfer.id,
        items: payloadItems,
        notes: notes.trim() || null,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Transfer receipt recorded.' }));
      onClose();
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to receive transfer.',
        })
      );
    }
  };

  return (
    <form className="recv-modal-form" onSubmit={handleSubmit}>
      <div className="recv-table-wrap">
        <table className="recv-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Remaining</th>
            <th>Receive</th>
            <th>Damaged</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, idx) => (
            <tr key={line.product_id}>
              <td>{line.name}</td>
              <td>{line.remaining}</td>
              <td>
                <div className="recv-input">
                  <InputField
                    type="number"
                    min="0"
                    max={line.remaining}
                    step="any"
                    value={line.received_quantity}
                    onChange={(e) => updateLine(idx, 'received_quantity', e.target.value)}
                  />
                </div>
              </td>
              <td>
                <div className="recv-input">
                  <InputField
                    type="number"
                    min="0"
                    max={line.remaining}
                    step="any"
                    value={line.damaged_quantity}
                    onChange={(e) => updateLine(idx, 'damaged_quantity', e.target.value)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <FormField label="Receiving Notes (optional)">
        <InputField
          placeholder="Condition notes or partial delivery comment..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormField>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={isLoading}>
          Confirm Receipt
        </Button>
      </div>
    </form>
  );
}

export default function ReceiveTransferModal({ isOpen, onClose, businessId, transfer }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Receive Transfer Items" size="lg">
      {isOpen && transfer && (
        <ReceiveTransferBody
          key={transfer.id}
          businessId={businessId}
          transfer={transfer}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
