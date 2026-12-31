const { Op } = require('sequelize');
const { Product, Warehouse, StockLevel, StockMovement } = require('../models');
const { toScaled, fromScaled } = require('./stockService');

/**
 * Computes inventory valuation using Weighted Average Cost (WAC) from
 * inbound movements (`opening_stock`, `stock_in`) that carry an explicit `unit_cost`.
 *
 * Inventory cost is kept strictly separate from `products.selling_price`.
 * When no `unit_cost` history exists on inbound movements, falls back to `products.cost_price`
 * if configured; otherwise returns `null` rather than inventing a cost.
 */
async function calculateWeightedAverageValuation({ businessId, warehouseId = null }) {
  const levelWhere = { business_id: businessId };
  if (warehouseId) levelWhere.warehouse_id = warehouseId;

  const [products, levels, costedMovements] = await Promise.all([
    Product.findAll({
      where: { business_id: businessId, track_inventory: true },
      attributes: ['id', 'name', 'sku', 'unit', 'cost_price', 'is_active'],
      order: [['name', 'ASC']],
    }),
    StockLevel.findAll({
      where: levelWhere,
      include: [{ model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code'] }],
    }),
    StockMovement.findAll({
      where: {
        business_id: businessId,
        movement_type: { [Op.in]: ['opening_stock', 'stock_in'] },
        unit_cost: { [Op.ne]: null },
        quantity: { [Op.gt]: 0 },
      },
      attributes: ['product_id', 'quantity', 'unit_cost'],
    }),
  ]);

  // Aggregate WAC per product: sum(qty * unit_cost) / sum(qty)
  const costAgg = new Map();
  for (const mv of costedMovements) {
    const qty = Number(mv.quantity || 0);
    const cost = Number(mv.unit_cost);
    if (qty <= 0 || Number.isNaN(cost) || cost < 0) continue;

    const entry = costAgg.get(mv.product_id) || { totalCostWeighted: 0, totalQty: 0 };
    entry.totalCostWeighted += qty * cost;
    entry.totalQty += qty;
    costAgg.set(mv.product_id, entry);
  }

  const levelsByProduct = new Map();
  for (const lvl of levels) {
    if (!levelsByProduct.has(lvl.product_id)) levelsByProduct.set(lvl.product_id, []);
    levelsByProduct.get(lvl.product_id).push(lvl);
  }

  let totalValuedAmount = 0;
  let valuedCount = 0;
  let unvaluedCount = 0;
  const items = [];

  for (const product of products) {
    const prodLevels = levelsByProduct.get(product.id) || [];
    let qtyScaled = 0;
    for (const l of prodLevels) {
      qtyScaled += toScaled(l.quantity);
    }

    if (qtyScaled <= 0) continue;

    const currentQty = fromScaled(qtyScaled);
    const agg = costAgg.get(product.id);
    const hasMovementCost = Boolean(agg && agg.totalQty > 0);
    const hasFallbackCost = product.cost_price !== null && product.cost_price !== undefined;
    const hasReliableCost = hasMovementCost || hasFallbackCost;

    const avgUnitCost = hasMovementCost
      ? Math.round((agg.totalCostWeighted / agg.totalQty) * 10000) / 10000
      : hasFallbackCost
        ? Math.round(Number(product.cost_price) * 10000) / 10000
        : null;
    const totalValue = hasReliableCost
      ? Math.round(currentQty * avgUnitCost * 100) / 100
      : null;

    if (hasReliableCost) {
      totalValuedAmount = Math.round((totalValuedAmount + totalValue) * 100) / 100;
      valuedCount += 1;
    } else {
      unvaluedCount += 1;
    }

    items.push({
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        is_active: product.is_active,
      },
      quantity: currentQty,
      average_unit_cost: avgUnitCost,
      total_value: totalValue,
      valuation_status: hasReliableCost ? 'valued' : 'unvalued',
    });
  }

  return {
    method: 'weighted_average_cost',
    total_inventory_value: totalValuedAmount,
    valued_products_count: valuedCount,
    unvalued_products_count: unvaluedCount,
    items,
  };
}

module.exports = {
  calculateWeightedAverageValuation,
};
