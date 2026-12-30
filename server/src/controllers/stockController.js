const { StockMovement, Warehouse, Product, User } = require('../models');
const stockService = require('../services/stockService');

exports.openingStock = async (req, res, next) => {
  try {
    const { warehouse_id, product_id, quantity, unit_cost, notes } = req.body;
    const result = await stockService.recordOpeningStock({
      businessId: req.businessId,
      warehouseId: warehouse_id,
      productId: product_id,
      quantity,
      unitCost: unit_cost,
      notes,
      userId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

exports.stockIn = async (req, res, next) => {
  try {
    const { warehouse_id, product_id, quantity, unit_cost, notes } = req.body;
    const result = await stockService.recordStockIn({
      businessId: req.businessId,
      warehouseId: warehouse_id,
      productId: product_id,
      quantity,
      unitCost: unit_cost,
      notes,
      userId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

exports.stockOut = async (req, res, next) => {
  try {
    const { warehouse_id, product_id, quantity, notes } = req.body;
    const result = await stockService.recordStockOut({
      businessId: req.businessId,
      warehouseId: warehouse_id,
      productId: product_id,
      quantity,
      notes,
      userId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

exports.adjustStock = async (req, res, next) => {
  try {
    const { warehouse_id, product_id, quantity, reason } = req.body;
    const result = await stockService.recordStockAdjustment({
      businessId: req.businessId,
      warehouseId: warehouse_id,
      productId: product_id,
      quantity,
      reason,
      userId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

exports.listAdjustments = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, warehouse_id, product_id } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (parsedPage - 1) * parsedLimit;

    const where = {
      business_id: req.businessId,
      movement_type: 'adjustment',
    };
    if (warehouse_id) where.warehouse_id = warehouse_id;
    if (product_id) where.product_id = product_id;

    const { count, rows } = await StockMovement.findAndCountAll({
      where,
      include: [
        { model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code'] },
        { model: Product, as: 'product', attributes: ['id', 'name', 'sku', 'unit'] },
        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
      ],
      limit: parsedLimit,
      offset,
      order: [['created_at', 'DESC']],
    });

    return res.json({
      success: true,
      data: { adjustments: rows },
      meta: {
        page: parsedPage,
        limit: parsedLimit,
        total: count,
        totalPages: Math.ceil(count / parsedLimit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};
