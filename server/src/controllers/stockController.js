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
