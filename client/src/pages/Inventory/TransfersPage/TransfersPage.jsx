import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  useGetTransfersQuery,
  useDispatchTransferMutation,
  useCancelTransferMutation,
} from '../../../store/api/transferApi';
import { addToast } from '../../../store/slices/uiSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import DataTable from '../../../components/ui/DataTable';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import CreateTransferModal from '../../../components/inventory/CreateTransferModal/CreateTransferModal';
import ReceiveTransferModal from '../../../components/inventory/ReceiveTransferModal/ReceiveTransferModal';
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
  const { can } = usePermissions();
  const canManage = can('inventory.manage');

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState(null);

  const { data, isLoading } = useGetTransfersQuery(
    { businessId: activeBusinessId, page, status: statusFilter || undefined },
    { skip: !activeBusinessId }
  );
  const [dispatchTransfer] = useDispatchTransferMutation();
  const [cancelTransfer] = useCancelTransferMutation();

  const transfers = data?.data?.transfers || [];
  const meta = data?.meta || {};

  const handleDispatch = async (tr) => {
    try {
      await dispatchTransfer({ businessId: activeBusinessId, transferId: tr.id }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Transfer dispatched.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.error?.message || 'Dispatch failed.' }));
    }
  };

  const handleCancel = async (tr) => {
    try {
      await cancelTransfer({ businessId: activeBusinessId, transferId: tr.id }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Transfer cancelled.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.error?.message || 'Cancel failed.' }));
    }
  };

  const columns = [
    {
      key: 'route',
      header: 'Route',
      width: '28%',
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
      key: 'items',
      header: 'Items',
      width: '24%',
      render: (tr) => {
        const list = tr.items || [];
        return list.map((it) => `${it.product?.name || 'Item'} (${Number(it.received_quantity)}/${Number(it.quantity)})`).join(', ');
      },
    },
    {
      key: 'status',
      header: 'Status',
      width: '16%',
      render: (tr) => (
        <span className={`tr-status-pill tr-status--${tr.status}`}>
          {STATUS_LABELS[tr.status] || tr.status}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      width: '14%',
      render: (tr) => new Date(tr.created_at).toLocaleDateString(),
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
                    onClick={() => handleDispatch(tr)}
                  >
                    Dispatch
                  </button>
                )}
                {['in_transit', 'partially_received'].includes(tr.status) && (
                  <button
                    type="button"
                    className="tr-action-btn"
                    onClick={() => setReceiveTarget(tr)}
                  >
                    Receive
                  </button>
                )}
                {['draft', 'in_transit', 'partially_received'].includes(tr.status) && (
                  <button
                    type="button"
                    className="tr-action-btn"
                    onClick={() => handleCancel(tr)}
                  >
                    Cancel
                  </button>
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
          <Button onClick={() => setShowCreate(true)}>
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
    </div>
  );
}
