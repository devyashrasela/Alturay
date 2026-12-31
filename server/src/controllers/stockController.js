const { Op } = require('sequelize');
const { StockLevel, StockMovement, Warehouse, Product, User } = require('../models');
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

exports.bulkStock = async (req, res, next) => {
  try {
    const { warehouse_id, mode, items, notes } = req.body;
    const results = await stockService.recordBulkStockOperation({
      businessId: req.businessId,
      warehouseId: warehouse_id,
      mode,
      items,
      notes,
      userId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: { results, count: results.length },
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

exports.listStock = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', warehouse_id } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (parsedPage - 1) * parsedLimit;

    if (warehouse_id) {
      const wh = await Warehouse.findOne({
        where: { id: warehouse_id, business_id: req.businessId },
        attributes: ['id'],
      });
      if (!wh) {
        return res.status(404).json({
          success: false,
          error: { code: 'WAREHOUSE_NOT_FOUND', message: 'Warehouse not found in this business.' },
        });
      }
    }

    const productWhere = { business_id: req.businessId, track_inventory: true };
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      productWhere[Op.or] = [
        { name: { [Op.like]: term } },
        { sku: { [Op.like]: term } },
      ];
    }

    const { count, rows: products } = await Product.findAndCountAll({
      where: productWhere,
      attributes: ['id', 'name', 'sku', 'unit', 'selling_price', 'cost_price', 'mrp', 'low_stock_threshold', 'is_active', 'track_inventory'],
      limit: parsedLimit,
      offset,
      order: [['name', 'ASC']],
    });

    const productIds = products.map((p) => p.id);
    const levelWhere = { business_id: req.businessId, product_id: productIds };
    if (warehouse_id) levelWhere.warehouse_id = warehouse_id;

    const levels = productIds.length > 0
      ? await StockLevel.findAll({
        where: levelWhere,
        include: [{ model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code', 'is_active', 'is_default'] }],
      })
      : [];

    const byProduct = new Map();
    for (const lvl of levels) {
      if (!byProduct.has(lvl.product_id)) byProduct.set(lvl.product_id, []);
      byProduct.get(lvl.product_id).push(lvl);
    }

    const items = products.map((prod) => {
      const prodLevels = byProduct.get(prod.id) || [];
      let qtyScaled = 0;
      let resScaled = 0;
      for (const l of prodLevels) {
        qtyScaled += stockService.toScaled(l.quantity);
        resScaled += stockService.toScaled(l.reserved_quantity);
      }
      const totalQty = stockService.fromScaled(qtyScaled);
      const totalRes = stockService.fromScaled(resScaled);
      const totalAvail = stockService.fromScaled(qtyScaled - resScaled);
      const threshold = Number(prod.low_stock_threshold || 0);

      return {
        product: prod,
        quantity: totalQty,
        reserved_quantity: totalRes,
        available_quantity: totalAvail,
        is_low_stock: totalAvail <= threshold,
        warehouses: prodLevels.map((l) => ({
          warehouse_id: l.warehouse_id,
          warehouse: l.warehouse,
          quantity: Number(l.quantity),
          reserved_quantity: Number(l.reserved_quantity),
          available_quantity: l.available_quantity,
        })),
      };
    });

    return res.json({
      success: true,
      data: { stock: items },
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

exports.getProductStock = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      where: { id: req.params.productId, business_id: req.businessId },
      attributes: ['id', 'name', 'sku', 'unit', 'selling_price', 'cost_price', 'mrp', 'low_stock_threshold', 'is_active', 'track_inventory'],
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Product not found.' },
      });
    }

    const levels = await StockLevel.findAll({
      where: { business_id: req.businessId, product_id: product.id },
      include: [{ model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code', 'is_active', 'is_default'] }],
      order: [[{ model: Warehouse, as: 'warehouse' }, 'is_default', 'DESC']],
    });

    let qtyScaled = 0;
    let resScaled = 0;
    for (const l of levels) {
      qtyScaled += stockService.toScaled(l.quantity);
      resScaled += stockService.toScaled(l.reserved_quantity);
    }

    const totalQty = stockService.fromScaled(qtyScaled);
    const totalRes = stockService.fromScaled(resScaled);
    const totalAvail = stockService.fromScaled(qtyScaled - resScaled);

    return res.json({
      success: true,
      data: {
        product,
        total_quantity: totalQty,
        total_reserved_quantity: totalRes,
        total_available_quantity: totalAvail,
        warehouses: levels.map((l) => ({
          warehouse_id: l.warehouse_id,
          warehouse: l.warehouse,
          quantity: Number(l.quantity),
          reserved_quantity: Number(l.reserved_quantity),
          available_quantity: l.available_quantity,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getWarehouseStock = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
      attributes: ['id', 'name', 'code', 'is_active', 'is_default'],
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: { code: 'WAREHOUSE_NOT_FOUND', message: 'Warehouse not found in this business.' },
      });
    }

    const { page = 1, limit = 20, search = '' } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (parsedPage - 1) * parsedLimit;

    const productWhere = { business_id: req.businessId };
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      productWhere[Op.or] = [
        { name: { [Op.like]: term } },
        { sku: { [Op.like]: term } },
      ];
    }

    const { count, rows } = await StockLevel.findAndCountAll({
      where: { business_id: req.businessId, warehouse_id: warehouse.id },
      include: [
        {
          model: Product,
          as: 'product',
          where: productWhere,
          attributes: ['id', 'name', 'sku', 'unit', 'selling_price', 'cost_price', 'mrp', 'low_stock_threshold', 'is_active', 'track_inventory'],
        },
      ],
      limit: parsedLimit,
      offset,
      order: [['updated_at', 'DESC']],
    });

    const items = rows.map((l) => {
      const avail = l.available_quantity;
      const threshold = Number(l.product?.low_stock_threshold || 0);
      return {
        product: l.product,
        quantity: Number(l.quantity),
        reserved_quantity: Number(l.reserved_quantity),
        available_quantity: avail,
        is_low_stock: avail <= threshold,
      };
    });

    return res.json({
      success: true,
      data: { warehouse, stock: items },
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
