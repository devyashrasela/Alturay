import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useGetAdjustmentsQuery } from '../../../store/api/inventoryApi';
import { usePermissions } from '../../../hooks/usePermissions';
import DataTable from '../../../components/ui/DataTable';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import StockAdjustmentModal from '../../../components/inventory/StockAdjustmentModal/StockAdjustmentModal';
import './StockAdjustmentsPage.css';

export default function StockAdjustmentsPage() {
  const { activeBusinessId } = useSelector((s) => s.business);
  const { can } = usePermissions();
  const canManage = can('inventory.manage');

  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);

  const { data: adjData, isLoading } = useGetAdjustmentsQuery(
    { businessId: activeBusinessId, page },
    { skip: !activeBusinessId }
  );

  const adjustments = adjData?.data?.adjustments || [];
  const meta = adjData?.meta || {};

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
      render: (a) => (a.warehouse ? `${a.warehouse.name} (${a.warehouse.code})` : '–'),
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
        <div className="ph-left">
          <h1>Stock Adjustments</h1>
          <p>Reconcile physical stock counts with an immutable audit trail.</p>
        </div>
        {canManage && (
          <Button size="sm" onClick={() => setShowModal(true)}>
            <Icon name="plus" size={14} />
            Record adjustment
          </Button>
        )}
      </div>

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

      <StockAdjustmentModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        businessId={activeBusinessId}
      />
    </div>
  );
}
