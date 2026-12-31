const { Op } = require('sequelize');
const { Product, Warehouse, StockLevel, StockMovement, StockTransfer, User, Invoice } = require('../models');
const { toScaled, fromScaled } = require('../services/stockService');
const { calculateWeightedAverageValuation } = require('../services/inventoryValuationService');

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
      reference_doc_type,
      search,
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
    if (movement_type === 'transfer') {
      where.movement_type = { [Op.in]: ['transfer_in', 'transfer_out'] };
    } else if (movement_type) {
      where.movement_type = movement_type;
    }

    if (reference_doc_type === 'invoice' || reference_doc_type === 'bill') {
      const matchingDocs = await Invoice.findAll({
        where: { business_id: req.businessId, type: reference_doc_type },
        attributes: ['id'],
      });
      const matchingIds = matchingDocs.map((d) => d.id);
      if (matchingIds.length === 0) {
        return res.json({
          success: true,
          data: { movements: [] },
          meta: { page: parsedPage, limit: parsedLimit, total: 0, totalPages: 1 },
        });
      }
      where.reference_type = { [Op.in]: ['invoice', 'invoice_cancel'] };
      where.reference_id = { [Op.in]: matchingIds };
    }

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

    const trimmedSearch = String(search || '').trim();
    if (trimmedSearch) {
      const pattern = `%${trimmedSearch}%`;
      where[Op.or] = [
        { notes: { [Op.like]: pattern } },
        { movement_type: { [Op.like]: pattern } },
        { '$product.name$': { [Op.like]: pattern } },
        { '$product.sku$': { [Op.like]: pattern } },
        { '$warehouse.name$': { [Op.like]: pattern } },
        { '$warehouse.code$': { [Op.like]: pattern } },
        { '$creator.name$': { [Op.like]: pattern } },
      ];
    }

    const { count, rows } = await StockMovement.findAndCountAll({
      where,
      include: [
        { model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'code'] },
        { model: Product, as: 'product', attributes: ['id', 'name', 'sku', 'unit'] },
        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
      ],
      subQuery: false,
      distinct: true,
      limit: parsedLimit,
      offset,
      order: [['created_at', direction]],
    });

    const invoiceIds = [
      ...new Set(
        rows
          .filter(
            (r) =>
              (r.reference_type === 'invoice' || r.reference_type === 'invoice_cancel') &&
              r.reference_id
          )
          .map((r) => r.reference_id)
      ),
    ];

    let invoiceMap = new Map();
    if (invoiceIds.length > 0) {
      const docs = await Invoice.findAll({
        where: { id: invoiceIds, business_id: req.businessId },
        attributes: ['id', 'invoice_number', 'type'],
      });
      invoiceMap = new Map(
        docs.map((d) => [d.id, { id: d.id, number: d.invoice_number, type: d.type }])
      );
    }

    const movements = rows.map((r) => {
      const plain = r.toJSON();
      if (
        (plain.reference_type === 'invoice' || plain.reference_type === 'invoice_cancel') &&
        plain.reference_id &&
        invoiceMap.has(plain.reference_id)
      ) {
        plain.reference_doc = invoiceMap.get(plain.reference_id);
      }
      return plain;
    });

    return res.json({
      success: true,
      data: { movements },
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

exports.getInventorySummary = async (req, res, next) => {
  try {
    const [warehouses, trackedProducts, stockLevels, inTransitCount] = await Promise.all([
      Warehouse.findAll({
        where: { business_id: req.businessId },
        attributes: ['id', 'name', 'code', 'is_default', 'is_active'],
        order: [['is_default', 'DESC'], ['name', 'ASC']],
      }),
      Product.findAll({
        where: { business_id: req.businessId, track_inventory: true, is_active: true },
        attributes: ['id', 'name', 'sku', 'unit', 'low_stock_threshold'],
        order: [['name', 'ASC']],
      }),
      StockLevel.findAll({
        where: { business_id: req.businessId },
      }),
      StockTransfer.count({
        where: {
          business_id: req.businessId,
          status: { [Op.in]: ['in_transit', 'partially_received'] },
        },
      }),
    ]);

    const trackedIds = new Set(trackedProducts.map((p) => p.id));
    const levelMap = new Map(
      stockLevels.map((l) => [`${l.warehouse_id}:${l.product_id}`, l])
    );

    let totalQtyScaled = 0;
    let totalResScaled = 0;
    const warehouseStats = new Map();

    for (const wh of warehouses) {
      warehouseStats.set(wh.id, {
        warehouse_id: wh.id,
        name: wh.name,
        code: wh.code,
        is_default: wh.is_default,
        is_active: wh.is_active,
        product_count: 0,
        qtyScaled: 0,
        resScaled: 0,
      });
    }

    for (const lvl of stockLevels) {
      if (!trackedIds.has(lvl.product_id)) continue;
      const q = toScaled(lvl.quantity);
      const r = toScaled(lvl.reserved_quantity);
      totalQtyScaled += q;
      totalResScaled += r;

      const ws = warehouseStats.get(lvl.warehouse_id);
      if (ws) {
        if (q > 0 || r > 0) ws.product_count += 1;
        ws.qtyScaled += q;
        ws.resScaled += r;
      }
    }

    const activeWarehouses = warehouses.filter((w) => w.is_active);
    const lowStockProducts = [];
    for (const product of trackedProducts) {
      const thresholdScaled = toScaled(product.low_stock_threshold || 0);
      let prodAvailScaled = 0;
      for (const wh of activeWarehouses) {
        const lvl = levelMap.get(`${wh.id}:${product.id}`);
        if (lvl) {
          prodAvailScaled += toScaled(lvl.quantity) - toScaled(lvl.reserved_quantity);
        }
      }
      if (prodAvailScaled <= thresholdScaled) {
        lowStockProducts.push({
          id: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          available_quantity: fromScaled(prodAvailScaled),
          low_stock_threshold: fromScaled(thresholdScaled),
        });
      }
    }

    const warehouseSummary = [...warehouseStats.values()].map((ws) => ({
      warehouse_id: ws.warehouse_id,
      name: ws.name,
      code: ws.code,
      is_default: ws.is_default,
      is_active: ws.is_active,
      product_count: ws.product_count,
      total_quantity: fromScaled(ws.qtyScaled),
      total_reserved_quantity: fromScaled(ws.resScaled),
      total_available_quantity: fromScaled(ws.qtyScaled - ws.resScaled),
    }));

    return res.json({
      success: true,
      data: {
        total_tracked_products: trackedProducts.length,
        active_warehouses_count: activeWarehouses.length,
        in_transit_transfers_count: inTransitCount,
        total_quantity: fromScaled(totalQtyScaled),
        total_reserved_quantity: fromScaled(totalResScaled),
        total_available_quantity: fromScaled(totalQtyScaled - totalResScaled),
        low_stock_count: lowStockProducts.length,
        low_stock_products: lowStockProducts.slice(0, 10),
        warehouses: warehouseSummary,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getInventoryValuation = async (req, res, next) => {
  try {
    const { warehouse_id } = req.query;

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

    const valuation = await calculateWeightedAverageValuation({
      businessId: req.businessId,
      warehouseId: warehouse_id || null,
    });

    return res.json({
      success: true,
      data: valuation,
    });
  } catch (error) {
    next(error);
  }
};
