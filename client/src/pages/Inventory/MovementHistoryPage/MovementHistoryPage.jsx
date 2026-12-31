import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { useGetProductsQuery } from '../../../store/api/productApi';
import { useGetMovementHistoryQuery } from '../../../store/api/inventoryApi';
import DataTable from '../../../components/ui/DataTable';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import CalendarDatePicker from '../../../components/ui/CalendarDatePicker/CalendarDatePicker';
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
  const [search, setSearch] = useState('');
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
      search: search.trim() || undefined,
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

  const hasActiveFilters = Boolean(
    search || warehouseId || productId || movementType || startDate || endDate
  );

  const clearFilters = () => {
    setSearch('');
    setWarehouseId('');
    setProductId('');
    setMovementType('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const columns = [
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
      key: 'created_at',
      header: 'Date',
      width: '18%',
      render: (m) => new Date(m.created_at).toLocaleString(),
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
          <DataTable.Search
            placeholder="Search "
            ariaLabel="Search stock movements"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
          />
          <div className="mv-filters">
            <div style={{ minWidth: 190 }}>
              <SearchableSelectDropdown
                id="mv-wh-filter"
                value={warehouseId}
                onChange={(val) => {
                  setWarehouseId(val);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'All warehouses' },
                  ...warehouses.map((w) => ({
                    value: w.id,
                    label: `${w.name} (${w.code})`,
                  })),
                ]}
                placeholder="All warehouses"
                searchPlaceholder="Search warehouses..."
                clearable
              />
            </div>

            <div style={{ minWidth: 190 }}>
              <SearchableSelectDropdown
                id="mv-prod-filter"
                value={productId}
                onChange={(val) => {
                  setProductId(val);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'All products' },
                  ...products.map((p) => ({
                    value: p.id,
                    label: p.name,
                  })),
                ]}
                placeholder="All products"
                searchPlaceholder="Search products..."
                clearable
              />
            </div>

            <div style={{ minWidth: 170 }}>
              <SearchableSelectDropdown
                id="mv-type-filter"
                value={movementType}
                onChange={(val) => {
                  setMovementType(val);
                  setPage(1);
                }}
                searchable={false}
                options={[
                  { value: '', label: 'All types' },
                  ...MOVEMENT_TYPES,
                ]}
                placeholder="All types"
                clearable
              />
            </div>

            <div style={{ minWidth: 155 }}>
              <CalendarDatePicker
                compact
                clearable
                ariaLabel="Start date"
                placeholder="Start date"
                value={startDate}
                max={endDate || undefined}
                onChange={(val) => {
                  setStartDate(val);
                  setPage(1);
                }}
              />
            </div>
            <div style={{ minWidth: 155 }}>
              <CalendarDatePicker
                compact
                clearable
                ariaLabel="End date"
                placeholder="End date"
                value={endDate}
                min={startDate || undefined}
                onChange={(val) => {
                  setEndDate(val);
                  setPage(1);
                }}
              />
            </div>
            {hasActiveFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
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
