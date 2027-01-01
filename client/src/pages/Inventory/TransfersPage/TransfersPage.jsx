import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  useGetTransfersQuery,
  useDispatchTransferMutation,
  useCancelTransferMutation,
} from '../../../store/api/transferApi';
import { addToast, openDock, closeDock } from '../../../store/slices/uiSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import DataTable from '../../../components/ui/DataTable';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import { formatDate } from '../../../utils/formatDate';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import CreateTransferModal from '../../../components/inventory/CreateTransferModal/CreateTransferModal';
import ReceiveTransferModal from '../../../components/inventory/ReceiveTransferModal/ReceiveTransferModal';
import ConfirmDialog from '../../../components/ui/ConfirmDialog/ConfirmDialog';
import './TransfersPage.css';

const STATUS_LABELS = {
  draft: 'Draft',
  in_transit: 'In Transit',
  partially_received: 'Partially Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function TransfersPage() {
  const dispatch = useDispatch();
  const { activeBusinessId } = useSelector((s) => s.business);
  const { dock } = useSelector((s) => s.ui);
  const { can } = usePermissions();
  const canManage = can('inventory.manage');
  const selectedTransferId = dock?.open && dock?.type === 'transfer' ? dock.data?.id : null;

  const handleRowClick = (tr) => {
    if (selectedTransferId === tr.id) {
      dispatch(closeDock());
    } else {
      dispatch(openDock({ type: 'transfer', data: tr }));
    }
  };

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const { data, isLoading } = useGetTransfersQuery(
    { businessId: activeBusinessId, page, status: statusFilter || undefined },
    { skip: !activeBusinessId }
  );
  const [dispatchTransfer, { isLoading: dispatching }] = useDispatchTransferMutation();
  const [cancelTransfer, { isLoading: cancelling }] = useCancelTransferMutation();

  const transfers = data?.data?.transfers || [];
  const meta = data?.meta || {};

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const { type, transfer: tr } = confirmAction;

    if (type === 'receive') {
      setConfirmAction(null);
      setReceiveTarget(tr);
      return;
    }

    try {
      if (type === 'dispatch') {
        await dispatchTransfer({ businessId: activeBusinessId, transferId: tr.id }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Transfer dispatched.' }));
      } else if (type === 'cancel') {
        await cancelTransfer({ businessId: activeBusinessId, transferId: tr.id }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Transfer cancelled.' }));
      }
      setConfirmAction(null);
    } catch (err) {
      const fallback = type === 'dispatch' ? 'Dispatch failed.' : 'Cancel failed.';
      dispatch(addToast({ type: 'error', message: err?.data?.error?.message || fallback }));
    }
  };

  const columns = [
    {
      key: 'route',
      header: 'Route',
      width: canManage ? '42%' : '56%',
      render: (tr) => (
        <div>
          <div style={{ fontWeight: 500, color: 'var(--text)' }}>
            {tr.sourceWarehouse?.code} → {tr.destinationWarehouse?.code}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {tr.sourceWarehouse?.name} to {tr.destinationWarehouse?.name}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: canManage ? '20%' : '24%',
      render: (tr) => (
        <span className={`tr-status-pill tr-status--${tr.status}`}>
          {STATUS_LABELS[tr.status] || tr.status}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      width: canManage ? '18%' : '20%',
      render: (tr) => {
        const raw = tr.createdAt || tr.created_at;
        if (!raw) return '—';
        const time = new Date(raw).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        return `${formatDate(raw)}, ${time}`;
      },
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            width: '18%',
            align: 'right',
            render: (tr) => (
              <DataTable.RowActions>
                {tr.status === 'draft' && (
                  <button
                    type="button"
                    className="tr-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmAction({ type: 'dispatch', transfer: tr });
                    }}
                  >
                    Dispatch
                  </button>
                )}
                {['in_transit', 'partially_received'].includes(tr.status) && (
                  <button
                    type="button"
                    className="tr-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmAction({ type: 'receive', transfer: tr });
                    }}
                  >
                    Receive
                  </button>
                )}
                {['draft', 'in_transit', 'partially_received'].includes(tr.status) && (
                  <button
                    type="button"
                    className="tr-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmAction({ type: 'cancel', transfer: tr });
                    }}
                  >
                    Cancel
                  </button>
                )}
                {tr.status === 'completed' && (
                  <span className="tr-action-note">
                    {tr.completed_at
                      ? `Received on ${formatDate(tr.completed_at)}`
                      : 'All items received'}
                  </span>
                )}
                {tr.status === 'cancelled' && (
                  <span className="tr-action-note">No actions available</span>
                )}
              </DataTable.RowActions>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="transfers-page">
      <div className="ph">
        <div className="ph-left">
          <h1>Warehouse Transfers</h1>
          <p>Move tracked stock between warehouses with full in-transit and partial receipt tracking.</p>
        </div>
        {canManage && (
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Icon name="plus" size={14} />
            New transfer
          </Button>
        )}
      </div>

      <DataTable>
        <DataTable.Toolbar>
          <div style={{ minWidth: 200 }}>
            <SearchableSelectDropdown
              id="tr-status-filter"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              searchable={false}
              clearable
              placeholder="All statuses"
              options={[
                { value: '', label: 'All statuses' },
                ...Object.entries(STATUS_LABELS).map(([val, label]) => ({
                  value: val,
                  label,
                })),
              ]}
            />
          </div>
        </DataTable.Toolbar>

        <DataTable.Content
          isLoading={isLoading}
          isEmpty={transfers.length === 0}
          emptyState={{
            icon: <Icon name="truck" size={36} />,
            title: 'No stock transfers yet',
            description: 'Create a warehouse transfer to move stock between locations.',
          }}
          columns={columns}
          data={transfers}
          onRowClick={handleRowClick}
          selectedId={selectedTransferId}
        />

        <DataTable.Pagination
          page={meta.page || page}
          meta={meta}
          onPageChange={setPage}
          limit={20}
        />
      </DataTable>

      <CreateTransferModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        businessId={activeBusinessId}
      />

      <ReceiveTransferModal
        isOpen={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        businessId={activeBusinessId}
        transfer={receiveTarget}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        loading={dispatching || cancelling}
        title={
          confirmAction?.type === 'dispatch'
            ? 'Dispatch Stock Transfer'
            : confirmAction?.type === 'receive'
              ? 'Receive Stock Transfer'
              : 'Cancel Stock Transfer'
        }
        message={
          confirmAction?.type === 'dispatch'
            ? `Dispatch transfer ${confirmAction.transfer?.sourceWarehouse?.code || ''} → ${confirmAction.transfer?.destinationWarehouse?.code || ''}? Stock will be deducted from the source warehouse.`
            : confirmAction?.type === 'receive'
              ? `Proceed to receive stock for transfer ${confirmAction.transfer?.sourceWarehouse?.code || ''} → ${confirmAction.transfer?.destinationWarehouse?.code || ''}?`
              : `Cancel transfer ${confirmAction?.transfer?.sourceWarehouse?.code || ''} → ${confirmAction?.transfer?.destinationWarehouse?.code || ''}? This action cannot be undone.`
        }
        confirmLabel={
          confirmAction?.type === 'dispatch'
            ? 'Dispatch'
            : confirmAction?.type === 'receive'
              ? 'Proceed to Receive'
              : 'Cancel Transfer'
        }
        confirmVariant={confirmAction?.type === 'cancel' ? 'danger' : 'primary'}
      />
    </div>
  );
}
