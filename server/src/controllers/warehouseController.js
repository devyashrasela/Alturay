const { Op } = require('sequelize');
const { sequelize, Warehouse, Invoice } = require('../models');
const { ensureDefaultWarehouse } = require('../services/warehouseService');

const hasWarehouseDependencies = async (warehouseId, transaction) => {
  const invoiceCount = await Invoice.count({
    where: { warehouse_id: warehouseId },
    transaction,
  });
  if (invoiceCount > 0) return true;

  const { StockLevel, StockMovement, StockTransfer } = sequelize.models;
  if (StockLevel) {
    const stockCount = await StockLevel.count({
      where: { warehouse_id: warehouseId },
      transaction,
    });
    if (stockCount > 0) return true;
  }
  if (StockMovement) {
    const movementCount = await StockMovement.count({
      where: { warehouse_id: warehouseId },
      transaction,
    });
    if (movementCount > 0) return true;
  }
  if (StockTransfer) {
    const transferCount = await StockTransfer.count({
      where: {
        [Op.or]: [
          { source_warehouse_id: warehouseId },
          { destination_warehouse_id: warehouseId },
        ],
      },
      transaction,
    });
    if (transferCount > 0) return true;
  }

  return false;
};

exports.list = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', is_active, all = false } = req.query;
    const isAll = all === 'true' || all === true;
    const parsedLimit = isAll ? 200 : Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = isAll ? 0 : (parsedPage - 1) * parsedLimit;

    const whereClause = { business_id: req.businessId };
    if (is_active !== undefined && is_active !== '') {
      whereClause.is_active = is_active === 'true' || is_active === true;
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      whereClause[Op.or] = [
        { name: { [Op.like]: term } },
        { code: { [Op.like]: term } },
      ];
    }

    const { count, rows } = await Warehouse.findAndCountAll({
      where: whereClause,
      limit: parsedLimit,
      offset,
      order: [
        ['is_default', 'DESC'],
        ['created_at', 'ASC'],
      ],
    });

    return res.json({
      success: true,
      data: { warehouses: rows },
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

exports.create = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const { name, code, address, is_default = false, is_active = true } = req.body;

    if (is_default && !is_active) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_WAREHOUSE_STATE',
          message: 'Default warehouse must be active.',
        },
      });
    }

    const existingCount = await Warehouse.count({
      where: { business_id: req.businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    const shouldBeDefault = Boolean(is_default) || existingCount === 0;
    if (shouldBeDefault) {
      await Warehouse.update(
        { is_default: false },
        { where: { business_id: req.businessId, is_default: true }, transaction: t }
      );
    }

    const warehouse = await Warehouse.create(
      {
        business_id: req.businessId,
        name,
        code,
        address: address || null,
        is_default: shouldBeDefault,
        is_active: shouldBeDefault ? true : Boolean(is_active),
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({ success: true, data: { warehouse } });
  } catch (error) {
    if (!t.finished) await t.rollback();
    next(error);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    return res.json({ success: true, data: { warehouse } });
  } catch (error) {
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    const updates = { ...req.body };
    if ('address' in updates) {
      updates.address = updates.address && updates.address.trim() ? updates.address.trim() : null;
    }

    await warehouse.update(updates);
    return res.json({ success: true, data: { warehouse } });
  } catch (error) {
    next(error);
  }
};

exports.activate = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    await warehouse.update({ is_active: true });
    return res.json({ success: true, data: { warehouse } });
  } catch (error) {
    next(error);
  }
};

exports.deactivate = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    if (warehouse.is_default) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'CANNOT_DEACTIVATE_DEFAULT',
          message: 'Cannot deactivate the default warehouse. Set another warehouse as default first.',
        },
      });
    }

    await warehouse.update({ is_active: false });
    return res.json({ success: true, data: { warehouse } });
  } catch (error) {
    next(error);
  }
};

exports.setDefault = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!warehouse) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    if (!warehouse.is_active) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INACTIVE_WAREHOUSE',
          message: 'Cannot set an inactive warehouse as default. Activate it first.',
        },
      });
    }

    await Warehouse.update(
      { is_default: false },
      { where: { business_id: req.businessId, is_default: true }, transaction: t }
    );
    await warehouse.update({ is_default: true }, { transaction: t });

    await t.commit();
    return res.json({ success: true, data: { warehouse } });
  } catch (error) {
    if (!t.finished) await t.rollback();
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const warehouse = await Warehouse.findOne({
      where: { id: req.params.warehouseId, business_id: req.businessId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!warehouse) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Warehouse not found.' },
      });
    }

    if (warehouse.is_default) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'CANNOT_DELETE_DEFAULT',
          message: 'Cannot delete the default warehouse. Set another warehouse as default first.',
        },
      });
    }

    const inUse = await hasWarehouseDependencies(warehouse.id, t);
    if (inUse) {
      await t.rollback();
      return res.status(409).json({
        success: false,
        error: {
          code: 'WAREHOUSE_IN_USE',
          message: 'Cannot delete warehouse with existing invoices or stock history. Deactivate it instead.',
        },
      });
    }

    await warehouse.destroy({ transaction: t });
    await t.commit();
    return res.json({ success: true, data: { message: 'Warehouse deleted successfully.' } });
  } catch (error) {
    if (!t.finished) await t.rollback();
    next(error);
  }
};

exports.initializeDefault = async (req, res, next) => {
  try {
    const { warehouse, created } = await ensureDefaultWarehouse(req.businessId);
    return res.status(created ? 201 : 200).json({
      success: true,
      data: { warehouse, created },
    });
  } catch (error) {
    next(error);
  }
};
