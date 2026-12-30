import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import { useGetMovementHistoryQuery } from '../../../store/api/inventoryApi';
import DataTable from '../../../components/ui/DataTable';
import Icon from '../../../components/ui/Icon/Icon';
import './MovementHistoryPage.css';

const MOVEMENT_TYPES = [
  { value: 'opening_stock', label: 'Opening Stock' },
  { value: 'stock_in', label: 'Stock In' },
  { value: 'stock_out', label: 'Stock Out' },
  { value: 'sale', label: 'Sale (Invoice)' },
  { value: 'sale_return', label: 'Sale Return' },
  { value: 'purchase_return', label: 'Purchase Return' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'transfer_in', label: 'Transfer In' },
  { value: 'transfer_out', label: 'Transfer Out' },
];

export default function MovementHistoryPage() {
  const { activeBusinessId } = useSelector((s) => s.business);

  const [page, setPage] = useState(1);
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [movementType, setMovementType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: whData } = useGetWarehousesQuery(
    { businessId: activeBusinessId, all: true },
    { skip: !activeBusinessId }
  );
  const { data: prodData } = useGetProductsQuery(
    { businessId: activeBusinessId, limit: 200 },
    { skip: !activeBusinessId }
  );
  const { data, isLoading } = useGetMovementHistoryQuery(
    {
      businessId: activeBusinessId,
      page,
      warehouse_id: warehouseId || undefined,
      product_id: productId || undefined,
      movement_type: movementType || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    },
    { skip: !activeBusinessId }
  );

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const products = useMemo(() => prodData?.data?.products || [], [prodData]);
  const movements = data?.data?.movements || [];
  const meta = data?.meta || {};

  const columns = [
    {
      key: 'created_at',
      header: 'Date',
      width: '18%',
      render: (m) => new Date(m.created_at).toLocaleString(),
    },
    {
      key: 'product',
      header: 'Product',
      width: '20%',
      render: (m) => m.product?.name || '–',
    },
    {
      key: 'warehouse',
      header: 'Warehouse',
      width: '14%',
      render: (m) => (m.warehouse ? `${m.warehouse.name} (${m.warehouse.code})` : '–'),
    },
    {
      key: 'movement_type',
      header: 'Type',
      width: '14%',
      render: (m) => (
        <span className="mv-type-badge">{String(m.movement_type).replace(/_/g, ' ')}</span>
      ),
    },
    {
      key: 'quantity',
      header: 'Quantity',
      width: '12%',
      align: 'right',
      render: (m) => {
        const val = Number(m.quantity);
        return (
          <span className={val >= 0 ? 'mv-qty--pos' : 'mv-qty--neg'}>
            {val >= 0 ? `+${val}` : val} {m.product?.unit || ''}
          </span>
        );
      },
    },
    {
      key: 'notes',
      header: 'Notes',
      width: '14%',
      render: (m) => m.notes || '–',
    },
    {
      key: 'creator',
      header: 'By',
      width: '8%',
      render: (m) => m.creator?.name || '–',
    },
  ];

  return (
    <div className="movements-page">
      <div className="ph">
        <h1>Stock Movement History</h1>
        <p>Immutable ledger of every stock receipt, sale, adjustment, and transfer.</p>
      </div>

      <DataTable>
        <DataTable.Toolbar>
          <div className="mv-filters">
            <select
              className="mv-select"
              aria-label="Filter by warehouse"
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>

            <select
              className="mv-select"
              aria-label="Filter by product"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              className="mv-select"
              aria-label="Filter by movement type"
              value={movementType}
              onChange={(e) => {
                setMovementType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {MOVEMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              className="mv-date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
            <input
              type="date"
              className="mv-date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </DataTable.Toolbar>

        <DataTable.Content
          isLoading={isLoading}
          isEmpty={movements.length === 0}
          emptyState={{
            icon: <Icon name="layers" size={36} />,
            title: 'No stock movements yet',
            description: 'Movements appear here as stock is received, issued, adjusted, or sold.',
          }}
          columns={columns}
          data={movements}
        />

        <DataTable.Pagination
          page={meta.page || page}
          meta={meta}
          onPageChange={setPage}
          limit={20}
        />
      </DataTable>
    </div>
  );
}
