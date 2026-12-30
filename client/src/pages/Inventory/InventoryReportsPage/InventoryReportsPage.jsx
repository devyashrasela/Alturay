import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useGetWarehousesQuery } from '../../../store/api/warehouseApi';
import {
  useGetInventoryValuationQuery,
  useGetLowStockQuery,
} from '../../../store/api/inventoryApi';
import { formatCurrency } from '../../../utils/formatCurrency';
import SearchableSelectDropdown from '../../../components/ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import './InventoryReportsPage.css';

export default function InventoryReportsPage() {
  const { activeBusinessId, activeBusiness } = useSelector((s) => s.business);
  const [warehouseId, setWarehouseId] = useState('');

  const { data: whData } = useGetWarehousesQuery(
    { businessId: activeBusinessId, all: true },
    { skip: !activeBusinessId }
  );
  const { data: valData, isLoading: valLoading } = useGetInventoryValuationQuery(
    { businessId: activeBusinessId, warehouse_id: warehouseId || undefined },
    { skip: !activeBusinessId }
  );
  const { data: lowData } = useGetLowStockQuery(
    { businessId: activeBusinessId, warehouse_id: warehouseId || undefined, limit: 50 },
    { skip: !activeBusinessId }
  );

  const warehouses = useMemo(() => whData?.data?.warehouses || [], [whData]);
  const valuation = valData?.data || {};
  const valItems = valuation.items || [];
  const lowItems = lowData?.data?.items || [];
  const currency = activeBusiness?.currency;

  return (
    <div className="inv-reports-page">
      <div className="ph">
        <div>
          <h1>Inventory Reports</h1>
          <p>Weighted-average inventory valuation and low-stock replenishment insights.</p>
        </div>
        <div style={{ minWidth: 220 }}>
          <SearchableSelectDropdown
            id="rep-wh-filter"
            value={warehouseId}
            onChange={setWarehouseId}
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
      </div>

      <div className="rep-kpi-row">
        <div className="rep-kpi-card">
          <span className="rep-kpi-label">Total Valued Inventory</span>
          <span className="rep-kpi-value">
            {formatCurrency(valuation.total_inventory_value ?? 0, currency)}
          </span>
        </div>
        <div className="rep-kpi-card">
          <span className="rep-kpi-label">Valued Products</span>
          <span className="rep-kpi-value">{valuation.valued_products_count ?? 0}</span>
        </div>
        <div className="rep-kpi-card">
          <span className="rep-kpi-label">Unvalued Products (No Cost History)</span>
          <span className="rep-kpi-value">{valuation.unvalued_products_count ?? 0}</span>
        </div>
      </div>

      <div className="rep-card">
        <h2>Inventory Valuation (Weighted Average Cost)</h2>
        {valLoading ? (
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>Calculating valuation...</p>
        ) : valItems.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>No stocked inventory items to value.</p>
        ) : (
          <table className="rep-table">
            <thead>
              <tr>
                <th>Product</th>
                <th className="rep-num">On Hand</th>
                <th className="rep-num">Avg Unit Cost</th>
                <th className="rep-num">Total Value</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {valItems.map((row) => (
                <tr key={row.product.id}>
                  <td style={{ fontWeight: 500 }}>
                    {row.product.name}{' '}
                    {row.product.sku && (
                      <span style={{ color: 'var(--muted)', fontSize: 12 }}>({row.product.sku})</span>
                    )}
                  </td>
                  <td className="rep-num">
                    {row.quantity} {row.product.unit || 'pcs'}
                  </td>
                  <td className="rep-num">
                    {row.average_unit_cost !== null
                      ? formatCurrency(row.average_unit_cost, currency)
                      : '–'}
                  </td>
                  <td className="rep-num" style={{ fontWeight: 600 }}>
                    {row.total_value !== null ? formatCurrency(row.total_value, currency) : '–'}
                  </td>
                  <td>
                    {row.valuation_status === 'valued' ? (
                      'Valued'
                    ) : (
                      <span className="rep-badge-unvalued">Unvalued</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="rep-card">
        <h2>Low-Stock Replenishment Report</h2>
        {lowItems.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>No products are at or below their low-stock threshold.</p>
        ) : (
          <table className="rep-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Warehouse</th>
                <th className="rep-num">Available</th>
                <th className="rep-num">Threshold</th>
                <th className="rep-num">Shortage</th>
              </tr>
            </thead>
            <tbody>
              {lowItems.map((item) => (
                <tr key={`${item.warehouse.id}-${item.product.id}`}>
                  <td style={{ fontWeight: 500 }}>{item.product.name}</td>
                  <td>
                    {item.warehouse.name} ({item.warehouse.code})
                  </td>
                  <td className="rep-num">
                    {item.available_quantity} {item.product.unit || 'pcs'}
                  </td>
                  <td className="rep-num">{item.low_stock_threshold}</td>
                  <td className="rep-num" style={{ fontWeight: 600, color: 'var(--warning, #d97706)' }}>
                    {item.shortage}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
