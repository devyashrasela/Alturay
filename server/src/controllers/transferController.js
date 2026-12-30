const { Op } = require('sequelize');
const { StockTransfer, StockTransferItem, Warehouse, Product, User } = require('../models');
const transferService = require('../services/transferService');

const TRANSFER_INCLUDES = [
  { model: Warehouse, as: 'sourceWarehouse', attributes: ['id', 'name', 'code'] },
  { model: Warehouse, as: 'destinationWarehouse', attributes: ['id', 'name', 'code'] },
  { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
  {
    model: StockTransferItem,
    as: 'items',
    include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'sku', 'unit'] }],
  },
];

exports.list = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, warehouse_id } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (parsedPage - 1) * parsedLimit;

    const where = { business_id: req.businessId };
    if (status) where.status = status;
    if (warehouse_id) {
      where[Op.or] = [
        { source_warehouse_id: warehouse_id },
        { destination_warehouse_id: warehouse_id },
      ];
    }

    const { count, rows } = await StockTransfer.findAndCountAll({
      where,
      include: TRANSFER_INCLUDES,
      limit: parsedLimit,
      offset,
      distinct: true,
      order: [['created_at', 'DESC']],
    });

    return res.json({
      success: true,
      data: { transfers: rows },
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

exports.getById = async (req, res, next) => {
  try {
    const transfer = await StockTransfer.findOne({
      where: { id: req.params.transferId, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    if (!transfer) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Stock transfer not found.' },
      });
    }

    return res.json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { source_warehouse_id, destination_warehouse_id, items, notes } = req.body;
    const created = await transferService.createTransfer({
      businessId: req.businessId,
      sourceWarehouseId: source_warehouse_id,
      destinationWarehouseId: destination_warehouse_id,
      items,
      notes,
      userId: req.user.id,
    });

    const transfer = await StockTransfer.findOne({
      where: { id: created.id, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    return res.status(201).json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};

exports.dispatch = async (req, res, next) => {
  try {
    const { transfer: updated } = await transferService.dispatchTransfer({
      businessId: req.businessId,
      transferId: req.params.transferId,
      userId: req.user.id,
    });

    const transfer = await StockTransfer.findOne({
      where: { id: updated.id, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    return res.json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};

exports.receive = async (req, res, next) => {
  try {
    const { items, notes } = req.body || {};
    const { transfer: updated } = await transferService.receiveTransfer({
      businessId: req.businessId,
      transferId: req.params.transferId,
      items,
      notes,
      userId: req.user.id,
    });

    const transfer = await StockTransfer.findOne({
      where: { id: updated.id, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    return res.json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};

exports.cancel = async (req, res, next) => {
  try {
    const { reason } = req.body || {};
    const { transfer: updated } = await transferService.cancelTransfer({
      businessId: req.businessId,
      transferId: req.params.transferId,
      reason,
      userId: req.user.id,
    });

    const transfer = await StockTransfer.findOne({
      where: { id: updated.id, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    return res.json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};

exports.resolveDiscrepancy = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const { transfer: updated } = await transferService.resolveTransferDiscrepancy({
      businessId: req.businessId,
      transferId: req.params.transferId,
      reason,
      userId: req.user.id,
    });

    const transfer = await StockTransfer.findOne({
      where: { id: updated.id, business_id: req.businessId },
      include: TRANSFER_INCLUDES,
    });

    return res.json({ success: true, data: { transfer } });
  } catch (error) {
    next(error);
  }
};
