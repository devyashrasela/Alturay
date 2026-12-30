const { InvoiceItem, Product, Warehouse, StockMovement } = require('../models');
const { toScaled, fromScaled, createAppError, applyStockMovement } = require('./stockService');

/**
 * Deducts tracked inventory when an invoice transitions from draft -> issued.
 * Runs inside the caller's database transaction with row-level locking.
 */
async function deductStockForInvoice({ invoice, businessId, userId, transaction }) {
  const items = await InvoiceItem.findAll({
    where: { invoice_id: invoice.id },
    order: [['product_id', 'ASC']],
    transaction,
  });

  // Aggregate quantities per tracked product_id
  const qtyByProduct = new Map();
  const productIds = [...new Set(items.map((it) => it.product_id).filter(Boolean))];

  if (productIds.length > 0) {
    const products = await Product.findAll({
      where: { id: productIds, business_id: businessId },
      transaction,
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of items) {
      if (!item.product_id) continue;
      const product = productMap.get(item.product_id);
      if (!product) {
        throw createAppError(
          404,
          'PRODUCT_NOT_FOUND',
          `Product "${item.item_name}" was not found or has been deleted.`
        );
      }
      if (!product.track_inventory) continue;

      const prevScaled = qtyByProduct.get(product.id) || 0;
      qtyByProduct.set(product.id, prevScaled + toScaled(item.quantity));
    }
  }

  if (qtyByProduct.size === 0) {
    return { deducted: false, movements: [] };
  }

  if (!invoice.warehouse_id) {
    throw createAppError(
      400,
      'WAREHOUSE_REQUIRED',
      'A warehouse must be selected before issuing an invoice with tracked inventory products.'
    );
  }

  const warehouse = await Warehouse.findOne({
    where: { id: invoice.warehouse_id, business_id: businessId },
    transaction,
  });
  if (!warehouse) {
    throw createAppError(404, 'WAREHOUSE_NOT_FOUND', 'Selected warehouse not found in this business.');
  }
  if (!warehouse.is_active) {
    throw createAppError(400, 'INACTIVE_WAREHOUSE', 'Selected warehouse is inactive.');
  }

  // Idempotency guard: do not deduct twice if sale movements already exist for this invoice
  const existingDeduction = await StockMovement.findOne({
    where: {
      business_id: businessId,
      reference_type: 'invoice',
      reference_id: invoice.id,
      movement_type: 'sale',
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (existingDeduction) {
    return { deducted: false, movements: [] };
  }

  const movements = [];
  const sortedProductIds = [...qtyByProduct.keys()].sort();

  for (const productId of sortedProductIds) {
    const reqScaled = qtyByProduct.get(productId);
    if (reqScaled <= 0) continue;

    const { movement } = await applyStockMovement({
      businessId,
      warehouseId: invoice.warehouse_id,
      productId,
      movementType: 'sale',
      deltaQuantity: -fromScaled(reqScaled),
      notes: `Invoice ${invoice.invoice_number} issued`,
      referenceType: 'invoice',
      referenceId: invoice.id,
      userId,
      allowNegativeAvailable: false,
      transaction,
    });
    movements.push(movement);
  }

  return { deducted: true, movements };
}

/**
 * Restores previously deducted stock when an issued invoice is cancelled.
 * Uses the recorded `sale` movements as the source of truth so untracked
 * or draft invoices never trigger spurious restorations.
 */
async function restoreStockForInvoice({ invoice, businessId, userId, transaction }) {
  const existingRestore = await StockMovement.findOne({
    where: {
      business_id: businessId,
      reference_type: 'invoice_cancel',
      reference_id: invoice.id,
      movement_type: 'sale_return',
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (existingRestore) {
    return { restored: false, movements: [] };
  }

  const saleMovements = await StockMovement.findAll({
    where: {
      business_id: businessId,
      reference_type: 'invoice',
      reference_id: invoice.id,
      movement_type: 'sale',
    },
    order: [['product_id', 'ASC']],
    transaction,
  });

  if (saleMovements.length === 0) {
    return { restored: false, movements: [] };
  }

  const movements = [];
  for (const saleMv of saleMovements) {
    const restoreScaled = Math.abs(toScaled(saleMv.quantity));
    if (restoreScaled <= 0) continue;

    const { movement } = await applyStockMovement({
      businessId,
      warehouseId: saleMv.warehouse_id,
      productId: saleMv.product_id,
      movementType: 'sale_return',
      deltaQuantity: fromScaled(restoreScaled),
      notes: `Invoice ${invoice.invoice_number} cancelled (stock restored)`,
      referenceType: 'invoice_cancel',
      referenceId: invoice.id,
      userId,
      requireActiveWarehouse: false,
      requireTrackedProduct: false,
      transaction,
    });
    movements.push(movement);
  }

  return { restored: true, movements };
}

module.exports = {
  deductStockForInvoice,
  restoreStockForInvoice,
};
