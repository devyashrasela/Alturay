const { sequelize, Warehouse, Product, StockLevel, StockTransfer, StockTransferItem } = require('../models');
const { toScaled, fromScaled, createAppError, applyStockMovement } = require('./stockService');

async function createTransfer({
  businessId,
  sourceWarehouseId,
  destinationWarehouseId,
  items,
  notes = null,
  userId = null,
}) {
  if (sourceWarehouseId === destinationWarehouseId) {
    throw createAppError(
      400,
      'SAME_WAREHOUSE',
      'Source and destination warehouses must be different.'
    );
  }

  const seenProducts = new Set();
  for (const item of items) {
    if (seenProducts.has(item.product_id)) {
      throw createAppError(
        400,
        'DUPLICATE_PRODUCT',
        'Each product may only appear once per transfer.'
      );
    }
    seenProducts.add(item.product_id);
  }

  return sequelize.transaction(async (t) => {
    const [sourceWh, destWh] = await Promise.all([
      Warehouse.findOne({ where: { id: sourceWarehouseId, business_id: businessId }, transaction: t }),
      Warehouse.findOne({ where: { id: destinationWarehouseId, business_id: businessId }, transaction: t }),
    ]);

    if (!sourceWh) {
      throw createAppError(404, 'SOURCE_WAREHOUSE_NOT_FOUND', 'Source warehouse not found in this business.');
    }
    if (!destWh) {
      throw createAppError(404, 'DEST_WAREHOUSE_NOT_FOUND', 'Destination warehouse not found in this business.');
    }
    if (!sourceWh.is_active) {
      throw createAppError(400, 'INACTIVE_WAREHOUSE', 'Source warehouse is inactive.');
    }
    if (!destWh.is_active) {
      throw createAppError(400, 'INACTIVE_WAREHOUSE', 'Destination warehouse is inactive.');
    }

    for (const item of items) {
      const product = await Product.findOne({
        where: { id: item.product_id, business_id: businessId },
        transaction: t,
      });
      if (!product) {
        throw createAppError(404, 'PRODUCT_NOT_FOUND', `Product ${item.product_id} not found in this business.`);
      }
      if (!product.track_inventory) {
        throw createAppError(
          400,
          'INVENTORY_NOT_TRACKED',
          `Inventory tracking is not enabled for product "${product.name}".`
        );
      }

      const reqScaled = toScaled(item.quantity);
      if (reqScaled <= 0) {
        throw createAppError(400, 'INVALID_QUANTITY', 'Transfer quantity must be greater than zero.');
      }

      const stockLevel = await StockLevel.findOne({
        where: {
          business_id: businessId,
          warehouse_id: sourceWarehouseId,
          product_id: item.product_id,
        },
        transaction: t,
      });

      const availableScaled = stockLevel
        ? toScaled(stockLevel.quantity) - toScaled(stockLevel.reserved_quantity)
        : 0;

      if (availableScaled < reqScaled) {
        throw createAppError(
          400,
          'INSUFFICIENT_STOCK',
          `Insufficient available stock for "${product.name}" in source warehouse. Available: ${fromScaled(availableScaled)}, Requested: ${fromScaled(reqScaled)}.`
        );
      }
    }

    const transfer = await StockTransfer.create(
      {
        business_id: businessId,
        source_warehouse_id: sourceWarehouseId,
        destination_warehouse_id: destinationWarehouseId,
        status: 'draft',
        notes: notes && notes.trim() ? notes.trim() : null,
        created_by: userId,
      },
      { transaction: t }
    );

    const transferItems = items.map((item) => ({
      transfer_id: transfer.id,
      product_id: item.product_id,
      quantity: fromScaled(toScaled(item.quantity)),
      received_quantity: 0,
      damaged_quantity: 0,
    }));

    await StockTransferItem.bulkCreate(transferItems, { transaction: t });
    return transfer;
  });
}

async function dispatchTransfer({ businessId, transferId, userId = null }) {
  return sequelize.transaction(async (t) => {
    const transfer = await StockTransfer.findOne({
      where: { id: transferId, business_id: businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!transfer) {
      throw createAppError(404, 'NOT_FOUND', 'Stock transfer not found.');
    }

    if (transfer.status === 'in_transit') {
      return { transfer, idempotent: true };
    }

    if (transfer.status !== 'draft') {
      throw createAppError(
        400,
        'INVALID_TRANSITION',
        `Cannot dispatch a transfer with status '${transfer.status}'.`
      );
    }

    const destWh = await Warehouse.findOne({
      where: { id: transfer.destination_warehouse_id, business_id: businessId },
      transaction: t,
    });
    if (!destWh || !destWh.is_active) {
      throw createAppError(400, 'INACTIVE_WAREHOUSE', 'Destination warehouse is inactive.');
    }

    const items = await StockTransferItem.findAll({
      where: { transfer_id: transfer.id },
      order: [['product_id', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    for (const item of items) {
      await applyStockMovement({
        businessId,
        warehouseId: transfer.source_warehouse_id,
        productId: item.product_id,
        movementType: 'transfer_out',
        deltaQuantity: -fromScaled(toScaled(item.quantity)),
        notes: transfer.notes || null,
        referenceType: 'stock_transfer',
        referenceId: transfer.id,
        userId,
        allowNegativeAvailable: false,
        transaction: t,
      });
    }

    await transfer.update(
      {
        status: 'in_transit',
        dispatched_at: new Date(),
      },
      { transaction: t }
    );

    return { transfer, idempotent: false };
  });
}

module.exports = {
  createTransfer,
  dispatchTransfer,
};
