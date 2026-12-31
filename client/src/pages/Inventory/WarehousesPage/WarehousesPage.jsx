import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  useGetWarehousesQuery,
  useActivateWarehouseMutation,
  useDeactivateWarehouseMutation,
  useSetDefaultWarehouseMutation,
  useDeleteWarehouseMutation,
} from '../../../store/api/warehouseApi';
import { addToast, openDock, closeDock } from '../../../store/slices/uiSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import DataTable from '../../../components/ui/DataTable';
import ConfirmDialog from '../../../components/ui/ConfirmDialog/ConfirmDialog';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import WarehouseModal from '../../../components/inventory/WarehouseModal/WarehouseModal';
import './WarehousesPage.css';

export default function WarehousesPage() {
  const dispatch = useDispatch();
  const { activeBusinessId, activeBusiness } = useSelector((s) => s.business);
  const { dock } = useSelector((s) => s.ui);
  const { can } = usePermissions();
  const selectedWarehouseId = dock?.open && dock?.type === 'warehouse' ? dock.data?.id : null;

  const handleRowClick = (wh) => {
    if (selectedWarehouseId === wh.id) {
      dispatch(closeDock());
    } else {
      dispatch(openDock({ type: 'warehouse', data: wh }));
    }
  };

  const canCreate = can('warehouse.create');
  const canUpdate = can('warehouse.update');
  const canDelete = can('warehouse.delete');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editWarehouse, setEditWarehouse] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, isLoading } = useGetWarehousesQuery(
    { businessId: activeBusinessId, page, search },
    { skip: !activeBusinessId }
  );
  const [activateWarehouse] = useActivateWarehouseMutation();
  const [deactivateWarehouse] = useDeactivateWarehouseMutation();
  const [setDefaultWarehouse] = useSetDefaultWarehouseMutation();
  const [deleteWarehouse, { isLoading: deleting }] = useDeleteWarehouseMutation();

  const warehouses = data?.data?.warehouses || [];
  const meta = data?.meta || {};

  const handleToggleActive = async (wh) => {
    try {
      if (wh.is_active) {
        await deactivateWarehouse({ businessId: activeBusinessId, warehouseId: wh.id }).unwrap();
        dispatch(addToast({ type: 'success', message: `${wh.name} deactivated.` }));
      } else {
        await activateWarehouse({ businessId: activeBusinessId, warehouseId: wh.id }).unwrap();
        dispatch(addToast({ type: 'success', message: `${wh.name} activated.` }));
      }
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to update warehouse status.',
        })
      );
    }
  };

  const handleSetDefault = async (wh) => {
    try {
      await setDefaultWarehouse({ businessId: activeBusinessId, warehouseId: wh.id }).unwrap();
      dispatch(addToast({ type: 'success', message: `${wh.name} is now the default warehouse.` }));
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to set default warehouse.',
        })
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteWarehouse({
        businessId: activeBusinessId,
        warehouseId: deleteTarget.id,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Warehouse deleted.' }));
      setDeleteTarget(null);
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.error?.message || 'Failed to delete warehouse.',
        })
      );
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Warehouse',
      width: '24%',
      render: (wh) => (
        <div className="wh-name-cell">
          <span className="wh-name-title">{wh.name}</span>
          {wh.is_default && <span className="wh-badge wh-badge--default">Default</span>}
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      width: '12%',
      render: (wh) => <span className="wh-code">{wh.code}</span>,
    },
    {
      key: 'address',
      header: 'Address',
      width: '22%',
      render: (wh) => wh.address || '–',
    },
    {
      key: 'is_active',
      header: 'Status',
      width: '12%',
      render: (wh) => (
        <span className={`wh-badge ${wh.is_active ? 'wh-badge--active' : 'wh-badge--inactive'}`}>
          {wh.is_active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    ...(canUpdate || canDelete
      ? [
          {
            key: 'actions',
            header: 'Actions',
            width: '30%',
            align: 'right',
            render: (wh) => (
              <DataTable.RowActions>
                {canUpdate && !wh.is_default && wh.is_active && (
                  <button
                    type="button"
                    className="wh-text-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSetDefault(wh);
                    }}
                  >
                    Set default
                  </button>
                )}
                {canUpdate && !wh.is_default && (
                  <button
                    type="button"
                    className="wh-text-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleActive(wh);
                    }}
                  >
                    {wh.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                )}
                {canUpdate && (
                  <DataTable.ActionButton
                    icon="edit"
                    label={`Edit ${wh.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditWarehouse(wh);
                      setShowModal(true);
                    }}
                  />
                )}
                {canDelete && !wh.is_default && (
                  <DataTable.ActionButton
                    icon="trash"
                    variant="danger"
                    label={`Delete ${wh.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(wh);
                    }}
                  />
                )}
              </DataTable.RowActions>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="warehouses-page">
      <div className="ph">
        <div className="ph-left">
          <h1>Warehouses</h1>
          <p>Manage storage locations for {activeBusiness?.name || 'your business'}.</p>
        </div>
        <div className="actions">
          {canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setEditWarehouse(null);
                setShowModal(true);
              }}
            >
              <Icon name="plus" size={14} />
              Add warehouse
            </Button>
          )}
        </div>
      </div>

      <DataTable>
        <DataTable.Toolbar>
          <DataTable.Search
            placeholder="Search warehouses by name or code..."
            ariaLabel="Search warehouses"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
          />
        </DataTable.Toolbar>

        <DataTable.Content
          isLoading={isLoading}
          isEmpty={warehouses.length === 0}
          emptyState={{
            icon: <Icon name="wh" size={36} />,
            title: 'No warehouses found',
            description: 'Add a warehouse to start tracking inventory by location.',
            actionLabel: canCreate ? 'Add warehouse' : undefined,
            onAction: canCreate
              ? () => {
                  setEditWarehouse(null);
                  setShowModal(true);
                }
              : undefined,
          }}
          columns={columns}
          data={warehouses}
          onRowClick={handleRowClick}
          selectedId={selectedWarehouseId}
        />

        <DataTable.Pagination
          page={meta.page || page}
          meta={meta}
          onPageChange={setPage}
          limit={20}
        />
      </DataTable>

      <WarehouseModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        businessId={activeBusinessId}
        warehouse={editWarehouse}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Warehouse"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Warehouses with existing invoices or stock history cannot be deleted.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
