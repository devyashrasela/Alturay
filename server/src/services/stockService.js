const { sequelize, Warehouse, Product, StockLevel, StockMovement } = require('../models');

const SCALE = 10000;

const toScaled = (val) => Math.round(Number(val || 0) * SCALE);
const fromScaled = (scaled) => scaled / SCALE;

const createAppError = (statusCode, code, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.isOperational = true;
  return err;
};

async function validateBusinessWarehouseAndProduct({
  businessId,
  warehouseId,
  productId,
  requireActiveWarehouse = true,
  requireTrackedProduct = true,
  transaction,
}) {
  const warehouse = await Warehouse.findOne({
    where: { id: warehouseId, business_id: businessId },
    transaction,
  });
  if (!warehouse) {
    throw createAppError(404, 'WAREHOUSE_NOT_FOUND', 'Warehouse not found in this business.');
  }
  if (requireActiveWarehouse && !warehouse.is_active) {
    throw createAppError(400, 'INACTIVE_WAREHOUSE', 'Selected warehouse is inactive.');
  }

  const product = await Product.findOne({
    where: { id: productId, business_id: businessId },
    transaction,
  });
  if (!product) {
    throw createAppError(404, 'PRODUCT_NOT_FOUND', 'Product not found in this business.');
  }
  if (requireTrackedProduct && !product.track_inventory) {
    throw createAppError(
      400,
      'INVENTORY_NOT_TRACKED',
      'Inventory tracking is not enabled for this product.'
    );
  }

  return { warehouse, product };
}

async function getOrCreateLockedStockLevel({ businessId, warehouseId, productId, transaction }) {
  let stockLevel = await StockLevel.findOne({
    where: {
      business_id: businessId,
      warehouse_id: warehouseId,
      product_id: productId,
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!stockLevel) {
    try {
      stockLevel = await StockLevel.create(
        {
          business_id: businessId,
          warehouse_id: warehouseId,
          product_id: productId,
          quantity: 0,
          reserved_quantity: 0,
        },
        { transaction }
      );
      stockLevel = await StockLevel.findByPk(stockLevel.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        stockLevel = await StockLevel.findOne({
          where: {
            business_id: businessId,
            warehouse_id: warehouseId,
            product_id: productId,
          },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
      } else {
        throw err;
      }
    }
  }

  return stockLevel;
}

async function recordOpeningStock({
  businessId,
  warehouseId,
  productId,
  quantity,
  unitCost = null,
  notes = null,
  userId = null,
  transaction: externalTx = null,
}) {
  const qtyScaled = toScaled(quantity);
  if (qtyScaled <= 0) {
    throw createAppError(400, 'INVALID_QUANTITY', 'Opening stock quantity must be greater than zero.');
  }

  const run = async (t) => {
    await validateBusinessWarehouseAndProduct({
      businessId,
      warehouseId,
      productId,
      requireActiveWarehouse: true,
      requireTrackedProduct: true,
      transaction: t,
    });

    const existingOpening = await StockMovement.findOne({
      where: {
        business_id: businessId,
        warehouse_id: warehouseId,
        product_id: productId,
        movement_type: 'opening_stock',
      },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (existingOpening) {
      throw createAppError(
        409,
        'DUPLICATE_OPENING_STOCK',
        'Opening stock has already been recorded for this product in this warehouse.'
      );
    }

    const stockLevel = await getOrCreateLockedStockLevel({
      businessId,
      warehouseId,
      productId,
      transaction: t,
    });

    const currentScaled = toScaled(stockLevel.quantity);
    if (currentScaled > 0) {
      throw createAppError(
        409,
        'DUPLICATE_OPENING_STOCK',
        'Stock already exists for this product in this warehouse. Use stock in or adjustment instead.'
      );
    }

    const newQuantity = fromScaled(currentScaled + qtyScaled);
    await stockLevel.update({ quantity: newQuantity }, { transaction: t });

    const movement = await StockMovement.create(
      {
        business_id: businessId,
        warehouse_id: warehouseId,
        product_id: productId,
        movement_type: 'opening_stock',
        quantity: fromScaled(qtyScaled),
        unit_cost: unitCost !== undefined && unitCost !== null ? unitCost : null,
        notes: notes && notes.trim() ? notes.trim() : null,
        reference_type: 'opening_stock',
        reference_id: null,
        created_by: userId,
      },
      { transaction: t }
    );

    return { stockLevel, movement };
  };

  if (externalTx) return run(externalTx);
  return sequelize.transaction(run);
}

async function applyStockMovement({
  businessId,
  warehouseId,
  productId,
  movementType,
  deltaQuantity,
  unitCost = null,
  notes = null,
  referenceType = null,
  referenceId = null,
  userId = null,
  requireActiveWarehouse = true,
  requireTrackedProduct = true,
  allowNegativeAvailable = false,
  transaction: externalTx = null,
}) {
  const deltaScaled = toScaled(deltaQuantity);
  if (deltaScaled === 0) {
    throw createAppError(400, 'INVALID_QUANTITY', 'Stock movement quantity cannot be zero.');
  }

  const run = async (t) => {
    await validateBusinessWarehouseAndProduct({
      businessId,
      warehouseId,
      productId,
      requireActiveWarehouse,
      requireTrackedProduct,
      transaction: t,
    });

    const stockLevel = await getOrCreateLockedStockLevel({
      businessId,
      warehouseId,
      productId,
      transaction: t,
    });

    const currentQtyScaled = toScaled(stockLevel.quantity);
    const reservedScaled = toScaled(stockLevel.reserved_quantity);
    const nextQtyScaled = currentQtyScaled + deltaScaled;
    const nextAvailableScaled = nextQtyScaled - reservedScaled;

    if (nextQtyScaled < 0 || (!allowNegativeAvailable && deltaScaled < 0 && nextAvailableScaled < 0)) {
      throw createAppError(
        400,
        'INSUFFICIENT_STOCK',
        `Insufficient available stock. Available: ${fromScaled(currentQtyScaled - reservedScaled)}, Requested: ${fromScaled(Math.abs(deltaScaled))}.`
      );
    }

    await stockLevel.update({ quantity: fromScaled(nextQtyScaled) }, { transaction: t });

    const movement = await StockMovement.create(
      {
        business_id: businessId,
        warehouse_id: warehouseId,
        product_id: productId,
        movement_type: movementType,
        quantity: fromScaled(deltaScaled),
        unit_cost: unitCost !== undefined && unitCost !== null ? unitCost : null,
        notes: notes && notes.trim() ? notes.trim() : null,
        reference_type: referenceType,
        reference_id: referenceId,
        created_by: userId,
      },
      { transaction: t }
    );

    return { stockLevel, movement };
  };

  if (externalTx) return run(externalTx);
  return sequelize.transaction(run);
}

async function recordStockIn({
  businessId,
  warehouseId,
  productId,
  quantity,
  unitCost = null,
  notes = null,
  referenceType = 'manual',
  referenceId = null,
  userId = null,
  transaction = null,
}) {
  if (toScaled(quantity) <= 0) {
    throw createAppError(400, 'INVALID_QUANTITY', 'Stock in quantity must be greater than zero.');
  }

  return applyStockMovement({
    businessId,
    warehouseId,
    productId,
    movementType: 'stock_in',
    deltaQuantity: quantity,
    unitCost,
    notes,
    referenceType,
    referenceId,
    userId,
    transaction,
  });
}

async function recordStockOut({
  businessId,
  warehouseId,
  productId,
  quantity,
  notes = null,
  referenceType = 'manual',
  referenceId = null,
  userId = null,
  transaction = null,
}) {
  const qtyScaled = toScaled(quantity);
  if (qtyScaled <= 0) {
    throw createAppError(400, 'INVALID_QUANTITY', 'Stock out quantity must be greater than zero.');
  }

  return applyStockMovement({
    businessId,
    warehouseId,
    productId,
    movementType: 'stock_out',
    deltaQuantity: -fromScaled(qtyScaled),
    notes,
    referenceType,
    referenceId,
    userId,
    allowNegativeAvailable: false,
    transaction,
  });
}

async function recordStockAdjustment({
  businessId,
  warehouseId,
  productId,
  quantity,
  reason,
  userId = null,
  transaction = null,
}) {
  const deltaScaled = toScaled(quantity);
  if (deltaScaled === 0) {
    throw createAppError(400, 'INVALID_QUANTITY', 'Adjustment quantity cannot be zero.');
  }
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmedReason) {
    throw createAppError(400, 'REASON_REQUIRED', 'Adjustment reason is required.');
  }

  return applyStockMovement({
    businessId,
    warehouseId,
    productId,
    movementType: 'adjustment',
    deltaQuantity: fromScaled(deltaScaled),
    notes: trimmedReason,
    referenceType: 'adjustment',
    referenceId: null,
    userId,
    allowNegativeAvailable: false,
    transaction,
  });
}

async function recordBulkStockOperation({
  businessId,
  warehouseId,
  mode,
  items,
  notes = null,
  userId = null,
}) {
  if (!['in', 'out', 'opening'].includes(mode)) {
    throw createAppError(400, 'INVALID_MODE', "Mode must be 'in', 'out', or 'opening'.");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw createAppError(400, 'ITEMS_REQUIRED', 'At least one product line is required.');
  }

  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.product_id)) {
      throw createAppError(400, 'DUPLICATE_PRODUCT', 'Each product may only appear once per batch.');
    }
    seen.add(item.product_id);
  }

  const sortedItems = [...items].sort((a, b) => a.product_id.localeCompare(b.product_id));

  return sequelize.transaction(async (t) => {
    const results = [];
    for (const item of sortedItems) {
      if (mode === 'opening') {
        const res = await recordOpeningStock({
          businessId,
          warehouseId,
          productId: item.product_id,
          quantity: item.quantity,
          unitCost: item.unit_cost ?? null,
          notes,
          userId,
          transaction: t,
        });
        results.push(res);
      } else if (mode === 'in') {
        const res = await recordStockIn({
          businessId,
          warehouseId,
          productId: item.product_id,
          quantity: item.quantity,
          unitCost: item.unit_cost ?? null,
          notes,
          userId,
          transaction: t,
        });
        results.push(res);
      } else {
        const res = await recordStockOut({
          businessId,
          warehouseId,
          productId: item.product_id,
          quantity: item.quantity,
          notes,
          userId,
          transaction: t,
        });
        results.push(res);
      }
    }
    return results;
  });
}

module.exports = {
  toScaled,
  fromScaled,
  createAppError,
  validateBusinessWarehouseAndProduct,
  getOrCreateLockedStockLevel,
  recordOpeningStock,
  applyStockMovement,
  recordStockIn,
  recordStockOut,
  recordStockAdjustment,
  recordBulkStockOperation,
};
