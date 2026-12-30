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

async function receiveTransfer({ businessId, transferId, items = null, notes = null, userId = null }) {
  return sequelize.transaction(async (t) => {
    const transfer = await StockTransfer.findOne({
      where: { id: transferId, business_id: businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!transfer) {
      throw createAppError(404, 'NOT_FOUND', 'Stock transfer not found.');
    }

    if (transfer.status === 'completed' && (!items || items.length === 0)) {
      return { transfer, idempotent: true };
    }

    if (!['in_transit', 'partially_received'].includes(transfer.status)) {
      throw createAppError(
        400,
        'INVALID_TRANSITION',
        `Cannot receive a transfer with status '${transfer.status}'.`
      );
    }

    const dbItems = await StockTransferItem.findAll({
      where: { transfer_id: transfer.id },
      order: [['product_id', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    const itemMap = new Map(dbItems.map((it) => [it.product_id, it]));

    // Build normalized receipt list: if items omitted, receive all remaining quantities
    const receiptLines = [];
    if (!items || items.length === 0) {
      for (const dbItem of dbItems) {
        const remScaled =
          toScaled(dbItem.quantity) - toScaled(dbItem.received_quantity) - toScaled(dbItem.damaged_quantity);
        if (remScaled > 0) {
          receiptLines.push({
            dbItem,
            recScaled: remScaled,
            dmgScaled: 0,
          });
        }
      }
    } else {
      const seen = new Set();
      for (const line of items) {
        if (seen.has(line.product_id)) {
          throw createAppError(400, 'DUPLICATE_PRODUCT', 'Duplicate product in receive payload.');
        }
        seen.add(line.product_id);

        const dbItem = itemMap.get(line.product_id);
        if (!dbItem) {
          throw createAppError(
            404,
            'TRANSFER_ITEM_NOT_FOUND',
            `Product ${line.product_id} is not part of this transfer.`
          );
        }

        const recScaled = toScaled(line.received_quantity || 0);
        const dmgScaled = toScaled(line.damaged_quantity || 0);
        if (recScaled < 0 || dmgScaled < 0 || recScaled + dmgScaled <= 0) {
          throw createAppError(
            400,
            'INVALID_QUANTITY',
            'Received or damaged quantity must be greater than zero.'
          );
        }

        const remScaled =
          toScaled(dbItem.quantity) - toScaled(dbItem.received_quantity) - toScaled(dbItem.damaged_quantity);
        if (recScaled + dmgScaled > remScaled) {
          throw createAppError(
            400,
            'EXCEEDS_REMAINING_QUANTITY',
            `Cannot receive/damage ${fromScaled(recScaled + dmgScaled)}; only ${fromScaled(remScaled)} remaining.`
          );
        }

        receiptLines.push({ dbItem, recScaled, dmgScaled });
      }
    }

    if (receiptLines.length === 0) {
      throw createAppError(400, 'NOTHING_TO_RECEIVE', 'No remaining items to receive.');
    }

    for (const { dbItem, recScaled, dmgScaled } of receiptLines) {
      if (recScaled > 0) {
        await applyStockMovement({
          businessId,
          warehouseId: transfer.destination_warehouse_id,
          productId: dbItem.product_id,
          movementType: 'transfer_in',
          deltaQuantity: fromScaled(recScaled),
          notes: notes && notes.trim() ? notes.trim() : transfer.notes || null,
          referenceType: 'stock_transfer',
          referenceId: transfer.id,
          userId,
          transaction: t,
        });
      }

      const nextReceived = fromScaled(toScaled(dbItem.received_quantity) + recScaled);
      const nextDamaged = fromScaled(toScaled(dbItem.damaged_quantity) + dmgScaled);
      await dbItem.update(
        {
          received_quantity: nextReceived,
          damaged_quantity: nextDamaged,
        },
        { transaction: t }
      );
    }

    const allResolved = dbItems.every((dbItem) => {
      const rem =
        toScaled(dbItem.quantity) - toScaled(dbItem.received_quantity) - toScaled(dbItem.damaged_quantity);
      return rem <= 0;
    });

    await transfer.update(
      {
        status: allResolved ? 'completed' : 'partially_received',
        completed_at: allResolved ? new Date() : null,
      },
      { transaction: t }
    );

    return { transfer, idempotent: false };
  });
}

async function cancelTransfer({ businessId, transferId, reason = null, userId = null }) {
  return sequelize.transaction(async (t) => {
    const transfer = await StockTransfer.findOne({
      where: { id: transferId, business_id: businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!transfer) {
      throw createAppError(404, 'NOT_FOUND', 'Stock transfer not found.');
    }

    if (transfer.status === 'cancelled') {
      return { transfer, idempotent: true };
    }

    if (transfer.status === 'completed') {
      throw createAppError(400, 'INVALID_TRANSITION', 'Completed transfers cannot be cancelled.');
    }

    if (['in_transit', 'partially_received'].includes(transfer.status)) {
      const dbItems = await StockTransferItem.findAll({
        where: { transfer_id: transfer.id },
        order: [['product_id', 'ASC']],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      const cancelNote = reason && reason.trim()
        ? `Transfer cancelled: ${reason.trim()}`
        : 'Transfer cancelled (in-transit stock returned)';

      for (const dbItem of dbItems) {
        const remScaled =
          toScaled(dbItem.quantity) - toScaled(dbItem.received_quantity) - toScaled(dbItem.damaged_quantity);
        if (remScaled > 0) {
          await applyStockMovement({
            businessId,
            warehouseId: transfer.source_warehouse_id,
            productId: dbItem.product_id,
            movementType: 'transfer_in',
            deltaQuantity: fromScaled(remScaled),
            notes: cancelNote,
            referenceType: 'stock_transfer_cancel',
            referenceId: transfer.id,
            userId,
            requireActiveWarehouse: false,
            transaction: t,
          });
        }
      }
    }

    const updatedNotes = reason && reason.trim()
      ? (transfer.notes ? `${transfer.notes}\nCancelled: ${reason.trim()}` : `Cancelled: ${reason.trim()}`)
      : transfer.notes;

    await transfer.update(
      {
        status: 'cancelled',
        notes: updatedNotes,
      },
      { transaction: t }
    );

    return { transfer, idempotent: false };
  });
}

async function resolveTransferDiscrepancy({ businessId, transferId, reason, userId = null }) {
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmedReason) {
    throw createAppError(400, 'REASON_REQUIRED', 'Discrepancy reason is required.');
  }

  return sequelize.transaction(async (t) => {
    const transfer = await StockTransfer.findOne({
      where: { id: transferId, business_id: businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!transfer) {
      throw createAppError(404, 'NOT_FOUND', 'Stock transfer not found.');
    }

    if (!['in_transit', 'partially_received'].includes(transfer.status)) {
      throw createAppError(
        400,
        'INVALID_TRANSITION',
        `Cannot resolve discrepancies for a transfer with status '${transfer.status}'.`
      );
    }

    const dbItems = await StockTransferItem.findAll({
      where: { transfer_id: transfer.id },
      order: [['product_id', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    let resolvedCount = 0;
    for (const dbItem of dbItems) {
      const remScaled =
        toScaled(dbItem.quantity) - toScaled(dbItem.received_quantity) - toScaled(dbItem.damaged_quantity);
      if (remScaled > 0) {
        const nextDamaged = fromScaled(toScaled(dbItem.damaged_quantity) + remScaled);
        await dbItem.update({ damaged_quantity: nextDamaged }, { transaction: t });
        resolvedCount += 1;
      }
    }

    if (resolvedCount === 0) {
      throw createAppError(400, 'NO_DISCREPANCY', 'No unreceived quantities remain on this transfer.');
    }

    const updatedNotes = transfer.notes
      ? `${transfer.notes}\nDiscrepancy (${userId || 'system'}): ${trimmedReason}`
      : `Discrepancy: ${trimmedReason}`;

    await transfer.update(
      {
        status: 'completed',
        completed_at: new Date(),
        notes: updatedNotes,
      },
      { transaction: t }
    );

    return { transfer };
  });
}

module.exports = {
  createTransfer,
  dispatchTransfer,
  receiveTransfer,
  cancelTransfer,
  resolveTransferDiscrepancy,
};
