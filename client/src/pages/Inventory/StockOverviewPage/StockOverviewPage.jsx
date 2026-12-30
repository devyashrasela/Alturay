import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  useGetInventorySummaryQuery,
  useGetLowStockQuery,
  useGetStockQuery,
} from '../../../store/api/inventoryApi';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import { usePermissions } from '../../../hooks/usePermissions';
import DataTable from '../../../components/ui/DataTable';
import Button from '../../../components/ui/Button/Button';
import Icon from '../../../components/ui/Icon/Icon';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './StockOverviewPage.css';

export default function StockOverviewPage() {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness } = useSelector((s) => s.business);
  const { can } = usePermissions();
  const canManage = can('inventory.manage');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('');

  const { data: summaryData } = useGetInventorySummaryQuery(
    { businessId: activeBusinessId },
    { skip: !activeBusinessId }
  );
  const { data: lowStockData } = useGetLowStockQuery(
    { businessId: activeBusinessId, limit: 10 },
    { skip: !activeBusinessId }
  );
  const { data: whData } = useGetWarehousesQuery(
    { businessId: activeBusinessId, all: true },
    { skip: !activeBusinessId }
  );
  const { data: stockData, isLoading: stockLoading } = useGetStockQuery(
    {
      businessId: activeBusinessId,
      page,
      search,
      warehouse_id: warehouseFilter || undefined,
    },
    { skip: !activeBusinessId }
  );

  const summary = summaryData?.data || {};
  const warehouseSummary = summary.warehouses || [];
  const lowStockItems = lowStockData?.data?.items || [];
  const warehouses = whData?.data?.warehouses || [];
  const stockItems = stockData?.data?.stock || [];
  const meta = stockData?.meta || {};

  const stockColumns = [
    {
      key: 'product',
      header: 'Product',
      width: '32%',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 500, color: 'var(--text)' }}>{row.product?.name}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{row.product?.sku || 'No SKU'}</div>
        </div>
      ),
    },
    {
      key: 'quantity',
      header: 'On Hand',
      width: '16%',
      align: 'right',
      render: (row) => `${row.quantity} ${row.product?.unit || 'pcs'}`,
    },
    {
      key: 'reserved',
      header: 'Reserved',
      width: '16%',
      align: 'right',
      render: (row) => `${row.reserved_quantity} ${row.product?.unit || 'pcs'}`,
    },
    {
      key: 'available',
      header: 'Available',
      width: '18%',
      align: 'right',
      render: (row) => (
        <span style={{ fontWeight: 600 }}>
          {row.available_quantity} {row.product?.unit || 'pcs'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '18%',
      render: (row) => (
        <span className={row.is_low_stock ? 'inv-pill-low' : 'inv-pill-ok'}>
          {row.is_low_stock ? 'Low Stock' : 'In Stock'}
        </span>
      ),
    },
  ];

  return (
    <div className="stock-overview-page">
      <div className="ph">
        <div className="ph-left">
          <h1>Inventory Overview</h1>
          <p>Real-time stock levels and alerts for {activeBusiness?.name || 'your business'}.</p>
        </div>
        <div className="actions">
          {canManage && (
            <Button variant="secondary" onClick={() => navigate('/inventory/warehouses')}>
              Warehouses
            </Button>
          )}
        </div>
      </div>

      <div className="inv-kpi-grid">
        <div className="inv-kpi-card">
          <span className="inv-kpi-label">Tracked Products</span>
          <span className="inv-kpi-value">{summary.total_tracked_products ?? 0}</span>
          <span className="inv-kpi-sub">{summary.active_warehouses_count ?? 0} active warehouses</span>
        </div>
        <div className="inv-kpi-card">
          <span className="inv-kpi-label">Total On Hand</span>
          <span className="inv-kpi-value">{summary.total_quantity ?? 0}</span>
          <span className="inv-kpi-sub">Reserved: {summary.total_reserved_quantity ?? 0}</span>
        </div>
        <div className="inv-kpi-card">
          <span className="inv-kpi-label">Available Stock</span>
          <span className="inv-kpi-value">{summary.total_available_quantity ?? 0}</span>
          <span className="inv-kpi-sub">Ready for sale & transfer</span>
        </div>
        <div className="inv-kpi-card">
          <span className="inv-kpi-label">Low-Stock Alerts</span>
          <span className={`inv-kpi-value ${(summary.low_stock_count || 0) > 0 ? 'inv-kpi-value--warn' : ''}`}>
            {summary.low_stock_count ?? 0}
          </span>
          <span className="inv-kpi-sub">{summary.in_transit_transfers_count ?? 0} transfers in transit</span>
        </div>
      </div>

      <div className="inv-section-grid">
        <div className="inv-card">
          <div className="inv-card-header">
            <h2 className="inv-card-title">Warehouse-wise Stock</h2>
          </div>
          {warehouseSummary.length === 0 ? (
            <div className="inv-empty-inline">No warehouses configured yet.</div>
          ) : (
            <table className="inv-mini-table">
              <thead>
                <tr>
                  <th>Warehouse</th>
                  <th className="inv-num">Products</th>
                  <th className="inv-num">On Hand</th>
                  <th className="inv-num">Available</th>
                </tr>
              </thead>
              <tbody>
                {warehouseSummary.map((wh) => (
                  <tr key={wh.warehouse_id}>
                    <td>
                      <span style={{ fontWeight: 500 }}>{wh.name}</span>{' '}
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>({wh.code})</span>
                    </td>
                    <td className="inv-num">{wh.product_count}</td>
                    <td className="inv-num">{wh.total_quantity}</td>
                    <td className="inv-num" style={{ fontWeight: 600 }}>{wh.total_available_quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="inv-card">
          <div className="inv-card-header">
            <h2 className="inv-card-title">Low-Stock Alerts</h2>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="inv-empty-inline">All tracked products are above their low-stock thresholds.</div>
          ) : (
            <table className="inv-mini-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Warehouse</th>
                  <th className="inv-num">Avail / Min</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.map((item) => (
                  <tr key={`${item.warehouse.id}-${item.product.id}`}>
                    <td style={{ fontWeight: 500 }}>{item.product.name}</td>
                    <td style={{ color: 'var(--muted)' }}>{item.warehouse.code}</td>
                    <td className="inv-num">
                      <span className="inv-pill-low">
                        {item.available_quantity} / {item.low_stock_threshold}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <DataTable>
        <DataTable.Toolbar>
          <DataTable.Search
            placeholder="Search tracked products..."
            ariaLabel="Search tracked products"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
          />
          <div style={{ minWidth: 220 }}>
            <SearchableSelectDropdown
              id="overview-wh-filter"
              value={warehouseFilter}
              onChange={(val) => {
                setWarehouseFilter(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All warehouses' },
                ...warehouses.map((wh) => ({
                  value: wh.id,
                  label: `${wh.name} (${wh.code})`,
                })),
              ]}
              placeholder="All warehouses"
              searchPlaceholder="Search warehouses..."
              clearable
            />
          </div>
        </DataTable.Toolbar>

        <DataTable.Content
          isLoading={stockLoading}
          isEmpty={stockItems.length === 0}
          emptyState={{
            icon: <Icon name="pkg" size={36} />,
            title: 'No tracked stock yet',
            description: 'Enable inventory tracking on products to monitor stock levels here.',
          }}
          columns={stockColumns}
          data={stockItems}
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
