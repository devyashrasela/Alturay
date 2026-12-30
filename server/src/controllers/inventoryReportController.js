const { Op } = require('sequelize');
const { Product, Warehouse, StockLevel, StockMovement, User } = require('../models');
const { toScaled, fromScaled } = require('../services/stockService');

exports.getLowStock = async (req, res, next) => {
  try {
    const { warehouse_id, page = 1, limit = 20 } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);

    const warehouseWhere = { business_id: req.businessId, is_active: true };
    if (warehouse_id) warehouseWhere.id = warehouse_id;

    const warehouses = await Warehouse.findAll({
      where: warehouseWhere,
      attributes: ['id', 'name', 'code', 'is_default'],
      order: [['is_default', 'DESC'], ['name', 'ASC']],
    });

    if (warehouse_id && warehouses.length === 0) {
      return res.status(404).json({
        success: false,
        error: { code: 'WAREHOUSE_NOT_FOUND', message: 'Active warehouse not found in this business.' },
      });
    }

    const products = await Product.findAll({
      where: { business_id: req.businessId, track_inventory: true, is_active: true },
      attributes: ['id', 'name', 'sku', 'unit', 'low_stock_threshold'],
      order: [['name', 'ASC']],
    });

    if (products.length === 0 || warehouses.length === 0) {
      return res.json({
        success: true,
        data: { items: [] },
        meta: { page: parsedPage, limit: parsedLimit, total: 0, totalPages: 1 },
      });
    }

    const levels = await StockLevel.findAll({
      where: {
        business_id: req.businessId,
        warehouse_id: warehouses.map((w) => w.id),
        product_id: products.map((p) => p.id),
      },
    });

    const levelMap = new Map(
      levels.map((l) => [`${l.warehouse_id}:${l.product_id}`, l])
    );

    const lowStockItems = [];
    for (const product of products) {
      const thresholdScaled = toScaled(product.low_stock_threshold || 0);
      for (const warehouse of warehouses) {
        const lvl = levelMap.get(`${warehouse.id}:${product.id}`);
        const qtyScaled = lvl ? toScaled(lvl.quantity) : 0;
        const resScaled = lvl ? toScaled(lvl.reserved_quantity) : 0;
        const availScaled = qtyScaled - resScaled;

        if (availScaled <= thresholdScaled) {
          lowStockItems.push({
            product: {
              id: product.id,
              name: product.name,
              sku: product.sku,
              unit: product.unit,
              low_stock_threshold: Number(product.low_stock_threshold),
            },
            warehouse,
            quantity: fromScaled(qtyScaled),
            reserved_quantity: fromScaled(resScaled),
            available_quantity: fromScaled(availScaled),
            low_stock_threshold: fromScaled(thresholdScaled),
            shortage: fromScaled(Math.max(0, thresholdScaled - availScaled)),
          });
        }
      }
    }

    const total = lowStockItems.length;
    const offset = (parsedPage - 1) * parsedLimit;
    const paged = lowStockItems.slice(offset, offset + parsedLimit);

    return res.json({
      success: true,
      data: { items: paged },
      meta: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        totalPages: Math.ceil(total / parsedLimit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getMovementHistory = async (req, res, next) => {
  try {
    const {
      product_id,
      warehouse_id,
      movement_type,
      start_date,
      end_date,
      page = 1,
      limit = 20,
      sort_dir = 'DESC',
    } = req.query;

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (parsedPage - 1) * parsedLimit;
    const direction = String(sort_dir).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const where = { business_id: req.businessId };
    if (product_id) where.product_id = product_id;
    if (warehouse_id) where.warehouse_id = warehouse_id;
    if (movement_type) where.movement_type = movement_type;

    if (start_date || end_date) {
      where.created_at = {};
      if (start_date) {
        const start = new Date(start_date);
        if (!Number.isNaN(start.getTime())) {
          where.created_at[Op.gte] = start;
        }
      }
      if (end_date) {
        const end = new Date(end_date);
        if (!Number.isNaN(end.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(String(end_date).trim())) {
            end.setUTCHours(23, 59, 59, 999);
          }
          where.created_at[Op.lte] = end;
        }
      }
      if (Object.getOwnPropertySymbols(where.created_at).length === 0) {
        delete where.created_at;
      }
    }

    const { count, rows } = await StockMovement.findAndCountAll({
      where,
      include: [
        { model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code'] },
        { model: Product, as: 'product', attributes: ['id', 'name', 'sku', 'unit'] },
        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
      ],
      limit: parsedLimit,
      offset,
      order: [['created_at', direction]],
    });

    return res.json({
      success: true,
      data: { movements: rows },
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
