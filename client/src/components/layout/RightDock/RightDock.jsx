import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Icon from '../../ui/Icon/Icon';
import StatusBadge from '../../ui/StatusBadge/StatusBadge';
import SearchInput from '../../ui/SearchInput/SearchInput';
import SearchableSelectDropdown from '../../ui/Select/SearchableSelectDropdown/SearchableSelectDropdown';
import { useGetInvoiceQuery } from '../../../store/api/invoiceApi';
import {
  useGetProductStockQuery,
  useGetWarehouseStockQuery,
  useGetInventoryValuationQuery,
  useGetMovementHistoryQuery,
} from '../../../store/api/inventoryApi';
import { useGetTransferQuery } from '../../../store/api/transferApi';
import { formatCurrency } from '../../../utils/formatCurrency';
import { formatDate } from '../../../utils/formatDate';
import { effectiveStatus } from '../../../utils/invoiceStatus';
import './RightDock.css';

const PRODUCT_HISTORY_FILTERS = [
  { value: 'all', label: 'All activity' },
  { value: 'invoice', label: 'In Invoice' },
  { value: 'bill', label: 'In Bill' },
  { value: 'transfer', label: 'Stock Transfer' },
  { value: 'stock_in', label: 'Stock In' },
  { value: 'stock_out', label: 'Stock Out' },
  { value: 'opening_stock', label: 'Opening Stock' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'sale_return', label: 'Sale Return' },
  { value: 'purchase_return', label: 'Purchase Return' },
];

const MOVEMENT_TYPE_LABELS = {
  opening_stock: 'Opening Stock',
  stock_in: 'Stock In',
  stock_out: 'Stock Out',
  sale: 'Invoice / Sale',
  sale_return: 'Sale Return',
  purchase_return: 'Purchase Return',
  adjustment: 'Adjustment',
  transfer_in: 'Transfer In',
  transfer_out: 'Transfer Out',
};

function formatProductMovementTitle(m) {
  if (m.reference_doc) {
    const docLabel = m.reference_doc.type === 'bill' ? 'Bill' : 'Invoice';
    const cancelled = m.reference_type === 'invoice_cancel' ? ' (Cancelled)' : '';
    return `${docLabel} #${m.reference_doc.number}${cancelled}`;
  }
  return MOVEMENT_TYPE_LABELS[m.movement_type] || String(m.movement_type).replace(/_/g, ' ');
}

const TRANSFER_STATUS_LABELS = {
  draft: 'Draft',
  in_transit: 'In Transit',
  partially_received: 'Partially Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Lightweight shimmer rows shown while line items are loading */
function ItemsSkeleton() {
  return (
    <div className="dock-invoice__skeleton" aria-busy="true" aria-label="Loading invoice details">
      {[1, 2, 3].map((i) => (
        <div key={i} className="dock-invoice__skeleton-row">
          <span className="dock-invoice__skeleton-bar" style={{ width: '38%' }} />
          <span className="dock-invoice__skeleton-bar" style={{ width: '10%' }} />
          <span className="dock-invoice__skeleton-bar" style={{ width: '18%' }} />
          <span className="dock-invoice__skeleton-bar" style={{ width: '10%' }} />
          <span className="dock-invoice__skeleton-bar" style={{ width: '20%' }} />
        </div>
      ))}
    </div>
  );
}

export default function RightDock({
  open,
  wide,
  type,
  data,
  onToggleWide,
  onClose,
  onEdit,
  onIssue,
  onMarkPaid,
  onCancel,
  onDownloadPdf,
  onEditProduct,
  onDeleteProduct,
}) {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness } = useSelector((s) => s.business);
  const currentUserId = useSelector((s) => s.auth.user?.id);
  const currentTheme =
    useSelector((s) => s.theme?.currentTheme || s.theme?.current) ||
    (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme')) ||
    'dark';

  const invoiceId = type === 'invoice' ? data?.id : null;
  const { data: detailData } = useGetInvoiceQuery(
    { businessId: activeBusinessId, invoiceId },
    { skip: !activeBusinessId || !invoiceId }
  );

  const transferId = type === 'transfer' ? data?.id : null;
  const { data: transferRes, isFetching: isTransferFetching } = useGetTransferQuery(
    { businessId: activeBusinessId, transferId },
    { skip: !open || type !== 'transfer' || !activeBusinessId || !transferId }
  );
  const fullTransfer = transferRes?.data?.transfer;
  const transferMatchesCurrent = Boolean(fullTransfer && fullTransfer.id === transferId);
  const transferData = transferMatchesCurrent ? fullTransfer : data;
  const transferHistory = transferMatchesCurrent ? fullTransfer.history || [] : [];

  const warehouseId = type === 'warehouse' ? data?.id : null;
  const [warehouseSearchState, setWarehouseSearchState] = useState({
    warehouseId: null,
    query: '',
  });
  const warehouseSearch =
    warehouseSearchState.warehouseId === warehouseId ? warehouseSearchState.query : '';

  const { data: warehouseStockRes, isFetching: isWarehouseStockFetching } =
    useGetWarehouseStockQuery(
      { businessId: activeBusinessId, warehouseId, limit: 200 },
      { skip: !open || type !== 'warehouse' || !activeBusinessId || !warehouseId }
    );
  const warehouseMatchesCurrent = Boolean(
    warehouseStockRes?.data?.warehouse?.id === warehouseId
  );
  const warehouseStockItems = warehouseMatchesCurrent ? warehouseStockRes?.data?.stock || [] : [];
  const filteredWarehouseStockItems = warehouseSearch.trim()
    ? warehouseStockItems.filter((row) => {
        const q = warehouseSearch.trim().toLowerCase();
        return (
          (row.product?.name && row.product.name.toLowerCase().includes(q)) ||
          (row.product?.sku && row.product.sku.toLowerCase().includes(q))
        );
      })
    : warehouseStockItems;

  const productId = type === 'product' ? data?.id : null;
  const skipProductInventory =
    !open || type !== 'product' || !activeBusinessId || !productId || !data?.track_inventory;

  const [historyQuery, setHistoryQuery] = useState({ productId: null, page: 1, filter: 'all' });
  const historyPage = historyQuery.productId === productId ? historyQuery.page : 1;
  const historyFilter = historyQuery.productId === productId ? historyQuery.filter : 'all';

  const { data: productStockRes, isFetching: isProductStockFetching } = useGetProductStockQuery(
    { businessId: activeBusinessId, productId },
    { skip: skipProductInventory }
  );
  const { data: valuationRes, isFetching: isValuationFetching } = useGetInventoryValuationQuery(
    { businessId: activeBusinessId },
    { skip: skipProductInventory }
  );
  const { data: historyRes, isFetching: isHistoryFetching } = useGetMovementHistoryQuery(
    {
      businessId: activeBusinessId,
      product_id: productId,
      page: historyPage,
      limit: 5,
      ...(historyFilter === 'invoice' || historyFilter === 'bill'
        ? { reference_doc_type: historyFilter }
        : historyFilter !== 'all'
          ? { movement_type: historyFilter }
          : {}),
    },
    { skip: skipProductInventory }
  );

  const productStock = productStockRes?.data;
  const stockMatchesCurrent = Boolean(productStock && productStock.product?.id === productId);
  const isInventoryUpdating =
    isProductStockFetching || isValuationFetching || !stockMatchesCurrent;
  const isWarehousesUpdating = isProductStockFetching || !stockMatchesCurrent;

  const productWarehouses = stockMatchesCurrent ? productStock?.warehouses || [] : [];
  const totalQuantity = stockMatchesCurrent ? (productStock?.total_quantity ?? 0) : 0;
  const valuationItem = valuationRes?.data?.items?.find(
    (item) => item.product?.id === productId
  );
  const totalInvested = valuationItem?.total_value ?? null;

  const movements = historyRes?.data?.movements || [];
  const historyMeta = historyRes?.meta || { page: historyPage, total: 0, totalPages: 1 };

  const fullInvoice = detailData?.data?.invoice;

  // Determine whether the fetched detail matches the currently selected row.
  // If still fetching for a *different* invoice, use the summary row data
  // from the table click so the header updates instantly.
  const detailMatchesCurrent = fullInvoice && fullInvoice.id === invoiceId;
  const invoiceData = detailMatchesCurrent
    ? {
        ...fullInvoice,
        status: data?.status || fullInvoice.status,
        business: fullInvoice.business || data?.business || activeBusiness,
      }
    : data
      ? { ...data, business: data.business || activeBusiness }
      : null;
  // Line items are only available once the full detail response arrives for this invoice
  const isLoadingItems = type === 'invoice' && invoiceId && !detailMatchesCurrent;

  const handleEditProduct = onEditProduct || data?.onEdit;
  const handleDeleteProduct = onDeleteProduct || data?.onDelete;

  const getTitle = () => {
    if (type === 'help') return 'Invoices & Bills guide';
    if (type === 'invoice') return invoiceData?.invoice_number || 'Document details';
    if (type === 'notification') return 'Notification details';
    if (type === 'product') return data?.name || 'Product details';
    if (type === 'transfer') {
      const src = transferData?.sourceWarehouse?.code;
      const dst = transferData?.destinationWarehouse?.code;
      return src && dst ? `${src} → ${dst}` : 'Transfer details';
    }
    if (type === 'warehouse') {
      return data?.name
        ? `${data.name}${data.code ? ` (${data.code})` : ''}`
        : 'Warehouse details';
    }
    return 'Details';
  };

  return (
    <aside className="dock" aria-label="Details panel" aria-hidden={!open}>
      {open && (
        <div className="dock-in">
          {/* Dock Header */}
          <div className="dock-h">
            <span className="dock-t" id="dockT">{getTitle()}</span>

            <div className="dock-a" id="dockA">
              {type === 'invoice' && invoiceData && (
                <>
                  {/* Draft: Edit, Issue, PDF */}
                  {invoiceData.status === 'draft' && (
                    <>
                      {onEdit && (
                        <button
                          type="button"
                          className="dock-action"
                          title={invoiceData.type === 'bill' ? 'Edit bill' : 'Edit invoice'}
                          aria-label={invoiceData.type === 'bill' ? 'Edit bill' : 'Edit invoice'}
                          data-tooltip={invoiceData.type === 'bill' ? 'Edit Bill' : 'Edit Invoice'}
                          onClick={() => onEdit(invoiceData)}
                        >
                          <Icon name="pencil" size={15} />
                        </button>
                      )}
                      {onIssue && (
                        <button
                          type="button"
                          className="dock-action dock-action--issue"
                          title={invoiceData.type === 'bill' ? 'Issue bill' : 'Issue invoice'}
                          aria-label={invoiceData.type === 'bill' ? 'Issue bill' : 'Issue invoice'}
                          data-tooltip={invoiceData.type === 'bill' ? 'Issue Bill' : 'Issue Invoice'}
                          onClick={() => onIssue(invoiceData)}
                        >
                          <Icon name="send" size={15} />
                        </button>
                      )}
                      {onCancel && (
                        <button
                          type="button"
                          className="dock-action dock-action--danger"
                          title={invoiceData.type === 'bill' ? 'Cancel bill' : 'Cancel invoice'}
                          aria-label={invoiceData.type === 'bill' ? 'Cancel bill' : 'Cancel invoice'}
                          data-tooltip={invoiceData.type === 'bill' ? 'Cancel Bill' : 'Cancel Invoice'}
                          onClick={() => onCancel(invoiceData)}
                        >
                          <Icon name="cancel" size={15} />
                        </button>
                      )}
                      {onDownloadPdf && (
                        <button
                          type="button"
                          className="ib"
                          title="Download PDF"
                          aria-label="Download PDF"
                          data-tooltip="Download PDF"
                          onClick={() => onDownloadPdf(invoiceData)}
                        >
                          <Icon name="download" size={15} />
                        </button>
                      )}
                    </>
                  )}

                  {/* Issued / Pending / Overdue: Mark Paid, Cancel, PDF */}
                  {(invoiceData.status === 'issued' || invoiceData.status === 'pending' || invoiceData.status === 'unpaid' || invoiceData.status === 'overdue') && (
                    <>
                      {onMarkPaid && (
                        <button
                          type="button"
                          className="dock-action dock-action--success"
                          title="Mark invoice as paid"
                          aria-label="Mark invoice as paid"
                          data-tooltip="Mark as Paid"
                          onClick={() => onMarkPaid(invoiceData)}
                        >
                          <Icon name="check" size={15} />
                        </button>
                      )}
                      {onCancel && (
                        <button
                          type="button"
                          className="dock-action dock-action--danger"
                          title={invoiceData.type === 'bill' ? 'Cancel bill' : 'Cancel invoice'}
                          aria-label={invoiceData.type === 'bill' ? 'Cancel bill' : 'Cancel invoice'}
                          data-tooltip={invoiceData.type === 'bill' ? 'Cancel Bill' : 'Cancel Invoice'}
                          onClick={() => onCancel(invoiceData)}
                        >
                          <Icon name="cancel" size={15} />
                        </button>
                      )}
                      {onDownloadPdf && (
                        <button
                          type="button"
                          className="ib"
                          title="Download PDF"
                          aria-label="Download PDF"
                          data-tooltip="Download PDF"
                          onClick={() => onDownloadPdf(invoiceData)}
                        >
                          <Icon name="download" size={15} />
                        </button>
                      )}
                    </>
                  )}

                  {/* Paid / Cancelled: PDF only */}
                  {(invoiceData.status === 'paid' || invoiceData.status === 'cancelled') && onDownloadPdf && (
                    <button
                      type="button"
                      className="ib"
                      title="Download PDF"
                      aria-label="Download PDF"
                      data-tooltip="Download PDF"
                      onClick={() => onDownloadPdf(invoiceData)}
                    >
                      <Icon name="download" size={15} />
                    </button>
                  )}
                </>
              )}

            {type === 'notification' && data && (
              <>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => {
                    onClose();
                    navigate(`/invoices/${data.id}`);
                  }}
                >
                  <Icon name="file" size={14} />
                  <span>View invoice</span>
                </button>
                {onDownloadPdf && (
                  <button
                    type="button"
                    className="ib"
                    title="Download PDF"
                    aria-label="Download PDF"
                    data-tooltip="Download PDF"
                    onClick={() => onDownloadPdf(data)}
                  >
                    <Icon name="download" size={15} />
                  </button>
                )}
              </>
            )}

            {type === 'product' && data && (
              <>
                {handleEditProduct && (
                  <button
                    type="button"
                    className="ib"
                    title="Edit product"
                    aria-label="Edit product"
                    data-tooltip="Edit Product"
                    onClick={() => handleEditProduct(data)}
                  >
                    <Icon name="pencil" size={15} />
                  </button>
                )}
                {handleDeleteProduct && (
                  <button
                    type="button"
                    className="ib danger"
                    title="Delete product"
                    aria-label="Delete product"
                    data-tooltip="Delete Product"
                    onClick={() => handleDeleteProduct(data)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                )}
              </>
            )}

            <div className="vr" />

            <button
              type="button"
              className="ib"
              id="dockX"
              aria-label={wide ? 'Collapse panel' : 'Expand panel'}
              title={wide ? 'Collapse panel' : 'Expand panel'}
              data-tooltip={wide ? 'Collapse Panel' : 'Expand Panel'}
              onClick={onToggleWide}
            >
              <Icon name={wide ? 'shrink' : 'expand'} size={15} />
            </button>

            <button
              type="button"
              className="ib"
              id="dockC"
              aria-label="Close panel"
              title="Close panel"
              data-tooltip="Close"
              onClick={onClose}
            >
              <Icon name="xmark" size={16} />
            </button>
          </div>
        </div>

        {/* Dock Body */}
        <div className="dock-b">
          {/* Help Guide */}
          {type === 'help' && (
            <div className="hb">
              <h2>Invoices &amp; Bills guide</h2>
              <p>
                This page lists every invoice (sent to customers) and bill (received from vendors)
                for the active business. Click any row in the table to inspect full details in this panel.
              </p>

              <div className="st">
                <StatusBadge status="paid" />
                <div>
                  <b>Paid</b>
                  <p>Payment has been recorded in full. The document is finalized and archived.</p>
                </div>
              </div>

              <div className="st">
                <StatusBadge status="issued" />
                <div>
                  <b>Issued</b>
                  <p>Sent to the customer with an active due date. Ready to record payments or send reminders.</p>
                </div>
              </div>

              <div className="st">
                <StatusBadge status="pending" />
                <div>
                  <b>Pending</b>
                  <p>Awaiting customer approval or verification before formal issuance.</p>
                </div>
              </div>

              <div className="st">
                <StatusBadge status="overdue" />
                <div>
                  <b>Overdue</b>
                  <p>Due date has passed without full payment. Requires immediate follow-up.</p>
                </div>
              </div>

              <div className="st">
                <StatusBadge status="draft" />
                <div>
                  <b>Draft</b>
                  <p>Editable draft document. Not yet issued or visible to external customers.</p>
                </div>
              </div>

              <div className="st">
                <StatusBadge status="cancelled" />
                <div>
                  <b>Cancelled</b>
                  <p>Voided document with zero financial liability.</p>
                </div>
              </div>
            </div>
          )}

          {/* Notification Details */}
          {type === 'notification' && data && (
            <div className="dock-notif">
              <div className={`dock-notif__banner ${data.overdue ? 'dock-notif__banner--warn' : ''}`}>
                <div className="dock-notif__icon">
                  <Icon name="file" size={20} />
                </div>
                <div>
                  <div className="dock-notif__heading">
                    {data.overdue ? 'Payment Overdue Alert' : 'Invoice Payment Awaiting'}
                  </div>
                  <div className="dock-notif__desc">
                    {data.overdue
                      ? `Invoice ${data.invoice_number} is overdue. The payment was due on ${formatDate(data.due_date)}.`
                      : `Invoice ${data.invoice_number} is currently issued and payment is expected by ${formatDate(data.due_date)}.`}
                  </div>
                </div>
              </div>

              <div className="mini">
                <h4>Invoice Summary</h4>
                <div className="kv">
                  <span>Document</span>
                  <span style={{ fontWeight: 600 }}>{data.invoice_number}</span>
                </div>
                <div className="kv">
                  <span>Customer</span>
                  <span>{data.customer_name || 'Walk-in customer'}</span>
                </div>
                <div className="kv">
                  <span>Total amount</span>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>
                    {formatCurrency(data.total_amount, data.business?.currency)}
                  </span>
                </div>
                <div className="kv">
                  <span>Issue date</span>
                  <span>{formatDate(data.issue_date)}</span>
                </div>
                <div className="kv">
                  <span>Due date</span>
                  <span style={{ color: data.overdue ? 'var(--danger)' : 'var(--text)' }}>
                    {formatDate(data.due_date)}
                  </span>
                </div>
                <div className="kv">
                  <span>Status</span>
                  <StatusBadge status={data.overdue ? 'overdue' : (data.status || 'issued')} />
                </div>
              </div>

              <div className="mini">
                <h4>Recommended Actions</h4>
                <p>
                  Review the document to reconcile payments, download a PDF receipt, or send a reminder notice.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn primary full"
                    onClick={() => {
                      onClose();
                      navigate(`/invoices/${data.id}`);
                    }}
                  >
                    Open invoice details
                  </button>
                  {onDownloadPdf && (
                    <button
                      type="button"
                      className="btn full"
                      onClick={() => onDownloadPdf(data)}
                    >
                      Download PDF copy
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Product Details */}
          {type === 'product' && data && (() => {
            const currency = data.business?.currency;
            const sellingPrice = Number(data.selling_price ?? 0);
            const hasCost = data.cost_price !== null && data.cost_price !== undefined;
            const costPrice = hasCost ? Number(data.cost_price) : null;
            const profitPerUnit = hasCost ? sellingPrice - costPrice : null;
            const profitMarginPct =
              hasCost && sellingPrice > 0 ? (profitPerUnit / sellingPrice) * 100 : null;
            const markupPct = hasCost && costPrice > 0 ? (profitPerUnit / costPrice) * 100 : null;
            const taxRate = Number(data.tax_rate ?? 0);
            const priceWithTax = taxRate > 0 ? sellingPrice * (1 + taxRate / 100) : null;
            const hasMrp = data.mrp !== null && data.mrp !== undefined;
            const mrpValue = hasMrp ? Number(data.mrp) : null;
            const discountOffMrpPct =
              hasMrp && mrpValue > sellingPrice && mrpValue > 0
                ? ((mrpValue - sellingPrice) / mrpValue) * 100
                : null;
            const stockRetailValue = totalQuantity * sellingPrice;
            const potentialProfit = hasCost ? totalQuantity * profitPerUnit : null;

            return (
            <div className="dock-product">
              <div className="mini">
                <h4>{data.name}</h4>
                <div className="kv">
                  <span>Status</span>
                  <span style={{ color: data.is_active === false ? 'var(--danger)' : 'var(--good)', fontWeight: 500 }}>
                    {data.is_active === false ? 'Inactive' : 'Active'}
                  </span>
                </div>
                <div className="kv">
                  <span>Selling price</span>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    {formatCurrency(sellingPrice, currency)}
                  </span>
                </div>
                <div className="kv">
                  <span>Cost price</span>
                  <span>
                    {hasCost ? formatCurrency(costPrice, currency) : '—'}
                  </span>
                </div>
                <div className="kv">
                  <span>MRP</span>
                  <span>
                    {hasMrp ? formatCurrency(mrpValue, currency) : '—'}
                  </span>
                </div>
                {discountOffMrpPct !== null && (
                  <div className="kv">
                    <span>Discount off MRP</span>
                    <span>{discountOffMrpPct.toFixed(1)}%</span>
                  </div>
                )}
                {profitPerUnit !== null && (
                  <div className="kv">
                    <span>Profit per unit</span>
                    <span
                      style={{
                        fontWeight: 600,
                        color: profitPerUnit >= 0 ? 'var(--good)' : 'var(--danger)',
                      }}
                    >
                      {profitPerUnit >= 0 ? '+' : ''}
                      {formatCurrency(profitPerUnit, currency)}
                    </span>
                  </div>
                )}
                {profitMarginPct !== null && (
                  <div className="kv">
                    <span>Profit margin</span>
                    <span
                      style={{
                        fontWeight: 600,
                        color: profitMarginPct >= 0 ? 'var(--good)' : 'var(--danger)',
                      }}
                    >
                      {profitMarginPct.toFixed(1)}%
                    </span>
                  </div>
                )}
                {markupPct !== null && (
                  <div className="kv">
                    <span>Markup</span>
                    <span>{markupPct.toFixed(1)}%</span>
                  </div>
                )}
                <div className="kv">
                  <span>Tax rate</span>
                  <span>{taxRate}%</span>
                </div>
                {priceWithTax !== null && (
                  <div className="kv">
                    <span>Price with tax</span>
                    <span>{formatCurrency(priceWithTax, currency)}</span>
                  </div>
                )}
                <div className="kv">
                  <span>SKU</span>
                  <span>{data.sku || '—'}</span>
                </div>
                <div className="kv">
                  <span>Unit</span>
                  <span>{data.unit || 'pcs'}</span>
                </div>
                {data.track_inventory && (
                  <div className="kv">
                    <span>Low-stock threshold</span>
                    <span>
                      {Number(data.low_stock_threshold ?? 0)} {data.unit || 'pcs'}
                    </span>
                  </div>
                )}
              </div>

              {data.description && (
                <div className="mini">
                  <h4>Description</h4>
                  <p>{data.description}</p>
                </div>
              )}

              <div className="mini">
                <h4>Inventory</h4>
                {!data.track_inventory ? (
                  <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                    Inventory tracking is not enabled for this product.
                  </p>
                ) : isInventoryUpdating ? (
                  <div className="dock-product__skeleton" aria-label="Loading inventory">
                    <div className="dock-product__skeleton-row">
                      <div className="dock-product__skeleton-bar" style={{ width: '42%' }} />
                      <div className="dock-product__skeleton-bar" style={{ width: '24%' }} />
                    </div>
                    <div className="dock-product__skeleton-row">
                      <div className="dock-product__skeleton-bar" style={{ width: '54%' }} />
                      <div className="dock-product__skeleton-bar" style={{ width: '28%' }} />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="kv">
                      <span>Total quantity</span>
                      <span style={{ fontWeight: 600 }}>
                        {totalQuantity} {data.unit || 'pcs'}
                      </span>
                    </div>
                    <div className="kv">
                      <span>Total amount invested</span>
                      <span style={{ fontWeight: 600 }}>
                        {totalInvested !== null
                          ? formatCurrency(totalInvested, currency)
                          : '— (Unvalued)'}
                      </span>
                    </div>
                    <div className="kv">
                      <span>Stock retail value</span>
                      <span>{formatCurrency(stockRetailValue, currency)}</span>
                    </div>
                    {potentialProfit !== null && (
                      <div className="kv">
                        <span>Potential profit</span>
                        <span
                          style={{
                            fontWeight: 600,
                            color: potentialProfit >= 0 ? 'var(--good)' : 'var(--danger)',
                          }}
                        >
                          {potentialProfit >= 0 ? '+' : ''}
                          {formatCurrency(potentialProfit, currency)}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {data.track_inventory && (
                <div className="mini">
                  <h4>Warehouses</h4>
                  {isWarehousesUpdating ? (
                    <div className="dock-product__skeleton" aria-label="Loading warehouses">
                      <div className="dock-product__skeleton-row">
                        <div className="dock-product__skeleton-bar" style={{ width: '56%' }} />
                        <div className="dock-product__skeleton-bar" style={{ width: '22%' }} />
                      </div>
                      <div className="dock-product__skeleton-row">
                        <div className="dock-product__skeleton-bar" style={{ width: '48%' }} />
                        <div className="dock-product__skeleton-bar" style={{ width: '20%' }} />
                      </div>
                    </div>
                  ) : productWarehouses.length === 0 ? (
                    <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                      No stock recorded in any warehouse.
                    </p>
                  ) : (
                    productWarehouses.map((w) => (
                      <div className="kv" key={w.warehouse_id}>
                        <span>
                          {w.warehouse?.name || 'Warehouse'}
                          {w.warehouse?.code ? ` (${w.warehouse.code})` : ''}
                        </span>
                        <span>
                          {w.quantity} {data.unit || 'pcs'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {data.track_inventory && (
                <div className="mini">
                  <h4>History</h4>
                  <div className="dock-product__history-filter">
                    <SearchableSelectDropdown
                      id="dock-product-history-filter"
                      value={historyFilter}
                      onChange={(val) =>
                        setHistoryQuery({
                          productId,
                          page: 1,
                          filter: val || 'all',
                        })
                      }
                      options={PRODUCT_HISTORY_FILTERS}
                      placeholder="All activity"
                      searchPlaceholder="Filter activity..."
                    />
                  </div>
                  {isHistoryFetching || !stockMatchesCurrent ? (
                    <div className="dock-product__skeleton" aria-label="Loading history">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="dock-product__skeleton-row">
                          <div className="dock-product__skeleton-bar" style={{ width: '58%' }} />
                          <div className="dock-product__skeleton-bar" style={{ width: '22%' }} />
                        </div>
                      ))}
                    </div>
                  ) : movements.length === 0 ? (
                    <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                      No movement history found for this filter.
                    </p>
                  ) : (
                    <>
                      <div className="dock-product__history-list">
                        {movements.map((m) => {
                          const qty = Number(m.quantity);
                          return (
                            <div className="dock-product__history-item" key={m.id}>
                              <div className="dock-product__history-top">
                                <span className="dock-product__history-title">
                                  {formatProductMovementTitle(m)}
                                </span>
                                <span
                                  className={`dock-product__history-qty ${
                                    qty >= 0
                                      ? 'dock-product__history-qty--pos'
                                      : 'dock-product__history-qty--neg'
                                  }`}
                                >
                                  {qty >= 0 ? `+${qty}` : qty} {data.unit || 'pcs'}
                                </span>
                              </div>
                              <div className="dock-product__history-meta">
                                <span>
                                  {m.warehouse
                                    ? `${m.warehouse.name} (${m.warehouse.code})`
                                    : 'Warehouse'}
                                </span>
                                <span>{formatDate(m.created_at)}</span>
                              </div>
                              {m.notes && !m.reference_doc && (
                                <div className="dock-product__history-notes">{m.notes}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {historyMeta.totalPages > 1 && (
                        <div className="dock-product__history-pagination">
                          <button
                            type="button"
                            className="dock-product__history-page-btn"
                            aria-label="Previous history page"
                            disabled={historyPage <= 1}
                            onClick={() =>
                              setHistoryQuery({
                                productId,
                                page: Math.max(1, historyPage - 1),
                                filter: historyFilter,
                              })
                            }
                          >
                            <ChevronLeft size={14} aria-hidden="true" />
                          </button>
                          <span>
                            {(historyPage - 1) * 5 + 1 === Math.min(historyPage * 5, historyMeta.total)
                              ? `Showing ${(historyPage - 1) * 5 + 1} of ${historyMeta.total}`
                              : `Showing ${(historyPage - 1) * 5 + 1}–${Math.min(historyPage * 5, historyMeta.total)} of ${historyMeta.total}`}
                          </span>
                          <button
                            type="button"
                            className="dock-product__history-page-btn"
                            aria-label="Next history page"
                            disabled={historyPage >= historyMeta.totalPages}
                            onClick={() =>
                              setHistoryQuery({
                                productId,
                                page: Math.min(historyMeta.totalPages, historyPage + 1),
                                filter: historyFilter,
                              })
                            }
                          >
                            <ChevronRight size={14} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            );
          })()}

          {type === 'transfer' && transferData && (
            <div className="dock-product">
              <div className="mini">
                <h4>Transfer Details</h4>
                <div className="kv">
                  <span>From warehouse</span>
                  <span>
                    {transferData.sourceWarehouse
                      ? `${transferData.sourceWarehouse.name} (${transferData.sourceWarehouse.code})`
                      : '—'}
                  </span>
                </div>
                <div className="kv">
                  <span>To warehouse</span>
                  <span>
                    {transferData.destinationWarehouse
                      ? `${transferData.destinationWarehouse.name} (${transferData.destinationWarehouse.code})`
                      : '—'}
                  </span>
                </div>
                <div className="kv">
                  <span>Status</span>
                  <span>{TRANSFER_STATUS_LABELS[transferData.status] || transferData.status}</span>
                </div>
                <div className="kv">
                  <span>Created date</span>
                  <span>
                    {transferData.createdAt || transferData.created_at
                      ? formatDate(transferData.createdAt || transferData.created_at)
                      : '—'}
                  </span>
                </div>
                {transferData.dispatched_at && (
                  <div className="kv">
                    <span>Dispatched date</span>
                    <span>{formatDate(transferData.dispatched_at)}</span>
                  </div>
                )}
                {transferData.completed_at && (
                  <div className="kv">
                    <span>Completed date</span>
                    <span>{formatDate(transferData.completed_at)}</span>
                  </div>
                )}
              </div>

              {transferData.notes && (
                <div className="mini">
                  <h4>Notes</h4>
                  <p>{transferData.notes}</p>
                </div>
              )}

              <div className="mini">
                <h4>Items</h4>
                {!transferData.items || transferData.items.length === 0 ? (
                  <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                    No items in this transfer.
                  </p>
                ) : (
                  transferData.items.map((it) => (
                    <div className="kv" key={it.id || it.product_id}>
                      <span>{it.product?.name || 'Item'}</span>
                      <span>
                        {Number(it.received_quantity || 0)}/{Number(it.quantity)}{' '}
                        {it.product?.unit || 'pcs'}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="mini">
                <h4>History</h4>
                {isTransferFetching || !transferMatchesCurrent ? (
                  <div className="dock-product__skeleton" aria-label="Loading transfer history">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="dock-product__skeleton-row">
                        <div className="dock-product__skeleton-bar" style={{ width: '54%' }} />
                        <div className="dock-product__skeleton-bar" style={{ width: '28%' }} />
                      </div>
                    ))}
                  </div>
                ) : transferHistory.length === 0 ? (
                  <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                    No history recorded.
                  </p>
                ) : (
                  <div className="dock-product__history-list">
                    {transferHistory.map((h) => (
                      <div className="dock-product__history-item" key={h.id}>
                        <div className="dock-product__history-top">
                          <span className="dock-product__history-title">{h.action}</span>
                          <span className="dock-product__history-notes">
                            {h.timestamp ? formatDate(h.timestamp) : '—'}
                          </span>
                        </div>
                        <div className="dock-product__history-meta">
                          <span>By {h.user?.name || h.user?.email || 'System'}</span>
                          <span>
                            {h.timestamp
                              ? new Date(h.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {type === 'warehouse' && data && (
            <div className="dock-product">
              <div className="mini">
                <h4>Warehouse Details</h4>
                <div className="kv">
                  <span>Name</span>
                  <span>{data.name}</span>
                </div>
                <div className="kv">
                  <span>Code</span>
                  <span>{data.code}</span>
                </div>
                <div className="kv">
                  <span>Status</span>
                  <span>{data.is_active ? 'Active' : 'Inactive'}</span>
                </div>
                <div className="kv">
                  <span>Default</span>
                  <span>{data.is_default ? 'Yes' : 'No'}</span>
                </div>
                {data.address && (
                  <div className="kv">
                    <span>Address</span>
                    <span>{data.address}</span>
                  </div>
                )}
              </div>

              <div className="mini">
                <div className="dock-warehouse__header">
                  <h4>Products in Warehouse</h4>
                  <SearchInput
                    className="dock-warehouse__search"
                    value={warehouseSearch}
                    onChange={(q) => setWarehouseSearchState({ warehouseId, query: q })}
                    placeholder="Search product..."
                    label="Search products in warehouse"
                  />
                </div>
                {isWarehouseStockFetching || !warehouseMatchesCurrent ? (
                  <div className="dock-product__skeleton" aria-label="Loading warehouse stock">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="dock-product__skeleton-row">
                        <div className="dock-product__skeleton-bar" style={{ width: '58%' }} />
                        <div className="dock-product__skeleton-bar" style={{ width: '22%' }} />
                      </div>
                    ))}
                  </div>
                ) : filteredWarehouseStockItems.length === 0 ? (
                  <p style={{ color: 'var(--text-muted, var(--text-dim))', fontSize: 13 }}>
                    {warehouseSearch.trim()
                      ? 'No matching products in this warehouse.'
                      : 'No products recorded in this warehouse.'}
                  </p>
                ) : (
                  <table className="dock-warehouse__table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Available</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWarehouseStockItems.map((row) => (
                        <tr key={row.product?.id || row.id}>
                          <td>{row.product?.name || 'Product'}</td>
                          <td>
                            {row.available_quantity} {row.product?.unit || 'pcs'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* Full Invoice Document (Flat, clean, unboxed) */}
          {type === 'invoice' && invoiceData && (
            <div className="dock-invoice">
              <div className="dock-invoice__header">
                <div className="dock-invoice__top">
                  <div className="dock-invoice__brand">
                    <img
                      className="dock-brand-logo"
                      src={invoiceData.business?.logo_url || (currentTheme === 'light' ? '/alturay_dark.png' : '/alturay_light.png')}
                      alt={invoiceData.business?.name || 'Alturay'}
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                    <div className="dock-invoice__identity">
                      <div className="dock-invoice__title-row">
                        <h2>{invoiceData.invoice_number}</h2>
                        <StatusBadge status={effectiveStatus(invoiceData)} />
                      </div>
                      <div className="dock-invoice__sub">
                        {invoiceData.type === 'bill' ? 'Vendor Bill' : 'Customer Invoice'} · {invoiceData.business?.name || 'Alturay'}
                      </div>
                    </div>
                  </div>

                  <div className="dock-invoice__dates">
                    <div className="dock-invoice__date-row">
                      <span className="dock-invoice__date-label">Issue date:</span>
                      <b className="dock-invoice__date-value">{formatDate(invoiceData.issue_date)}</b>
                    </div>
                    {invoiceData.due_date && (
                      <div className="dock-invoice__date-row">
                        <span className="dock-invoice__date-label">Due date:</span>
                        <b className="dock-invoice__date-value">{formatDate(invoiceData.due_date)}</b>
                      </div>
                    )}
                  </div>
                </div>

                <div className="dock-invoice__parties">
                  <div className="dock-invoice__party">
                    <h5>FROM</h5>
                    <b>{invoiceData.business?.name || 'Alturay Studio'}</b>
                    {invoiceData.business?.email && <p>{invoiceData.business.email}</p>}
                    {invoiceData.business?.phone && <p>Phone: {invoiceData.business.phone}</p>}
                    {(invoiceData.business?.address_line1 || invoiceData.business?.city) && (
                      <p>
                        {[
                          invoiceData.business.address_line1,
                          invoiceData.business.address_line2,
                          invoiceData.business.city,
                          invoiceData.business.state,
                          invoiceData.business.postal_code,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                    {(invoiceData.business?.tax_id || invoiceData.business?.gstin) && (
                      <p>GSTIN / Tax ID: {invoiceData.business.tax_id || invoiceData.business.gstin}</p>
                    )}
                  </div>

                  <div className="dock-invoice__party">
                    <h5>{invoiceData.type === 'bill' ? 'VENDOR' : 'BILLED TO'}</h5>
                    <b>{invoiceData.customer_name || invoiceData.customer?.name || (invoiceData.type === 'bill' ? 'Vendor' : 'Walk-in customer')}</b>
                    {(invoiceData.customer_phone || invoiceData.customer?.phone) && (
                      <p>Phone: {invoiceData.customer_phone || invoiceData.customer?.phone}</p>
                    )}
                    {(invoiceData.customer_email || invoiceData.customer?.email) && (
                      <p>{invoiceData.customer_email || invoiceData.customer?.email}</p>
                    )}
                    {(invoiceData.customer_address || invoiceData.customer?.address || invoiceData.customer?.address_line1 || invoiceData.customer?.city) && (
                      <p>
                        {invoiceData.customer_address ||
                          invoiceData.customer?.address ||
                          [
                            invoiceData.customer?.address_line1,
                            invoiceData.customer?.address_line2,
                            invoiceData.customer?.city,
                            invoiceData.customer?.state,
                            invoiceData.customer?.pincode || invoiceData.customer?.postal_code,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                      </p>
                    )}
                    {(invoiceData.customer?.tax_id || invoiceData.customer?.gstin) && (
                      <p>GSTIN: {invoiceData.customer.tax_id || invoiceData.customer.gstin}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Full-Width Line-Items Table */}
              <div className="dock-invoice__body">
                {isLoadingItems ? (
                  <ItemsSkeleton />
                ) : (
                  <>
                    <table className="dock-invoice__table">
                      <colgroup>
                        <col style={{ width: '36%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '20%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '22%' }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th>Billing items</th>
                          <th className="num">Qty</th>
                          <th className="num">Rate</th>
                          <th className="num">Tax</th>
                          <th className="num">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(invoiceData.items || []).map((it, idx) => {
                          const qty = Number(it.quantity || 0);
                          const rate = Number(it.unit_price || 0);
                          const taxRate = Number(it.tax_rate || 0);
                          const base = qty * rate;
                          const tax = (base * taxRate) / 100;
                          const lineTotal = it.line_total != null ? Number(it.line_total) : it.total != null ? Number(it.total) : base + tax;
                          return (
                            <tr key={it.id || idx}>
                              <td>{it.item_name || it.product_name || it.name || it.description || 'Billing item'}</td>
                              <td className="num">{qty}</td>
                              <td className="num">{formatCurrency(rate, invoiceData.business?.currency || activeBusiness?.currency)}</td>
                              <td className="num">{taxRate}%</td>
                              <td className="num">{formatCurrency(lineTotal, invoiceData.business?.currency || activeBusiness?.currency)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Totals Summary */}
                    <div className="dock-invoice__totals">
                      <div>
                        <span>Subtotal</span>
                        <span>{formatCurrency(invoiceData.subtotal ?? (Number(invoiceData.total_amount || 0) - Number(invoiceData.tax_total || 0)), invoiceData.business?.currency || activeBusiness?.currency)}</span>
                      </div>
                      {invoiceData.discount_amount > 0 && (
                        <div>
                          <span>Discount</span>
                          <span>-{formatCurrency(invoiceData.discount_amount, invoiceData.business?.currency || activeBusiness?.currency)}</span>
                        </div>
                      )}
                      {invoiceData.tax_total !== undefined && (
                        <div>
                          <span>Tax</span>
                          <span>{formatCurrency(invoiceData.tax_total, invoiceData.business?.currency || activeBusiness?.currency)}</span>
                        </div>
                      )}
                      <div className="dock-invoice__total-row">
                        <span>Total</span>
                        <span>{formatCurrency(invoiceData.total_amount, invoiceData.business?.currency || activeBusiness?.currency)}</span>
                      </div>
                    </div>
                  </>
                )}

                {invoiceData.notes && (
                  <div className="dock-invoice__notes">
                    <div className="dock-invoice__notes-title">
                      Notes / Payment Terms
                    </div>
                    <p>{invoiceData.notes}</p>
                  </div>
                )}

                <div className="dock-invoice__creator">
                  <span className="dock-invoice__creator-label">Created by</span>
                  <div className="dock-invoice__creator-person">
                    <span className="dock-invoice__creator-name">
                      {invoiceData.creator?.name || 'Unknown'}
                      {invoiceData.creator?.id && invoiceData.creator.id === currentUserId && (
                        <span className="dock-invoice__creator-you"> (you)</span>
                      )}
                    </span>
                    {invoiceData.creator?.email && (
                      <span className="dock-invoice__creator-email">
                        {invoiceData.creator.email}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </aside>
  );
}
