const Joi = require('joi');

const openingStockSchema = Joi.object({
  warehouse_id: Joi.string().uuid().required(),
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().precision(4).required(),
  unit_cost: Joi.number().min(0).precision(4).allow(null),
  notes: Joi.string().trim().max(500).allow('', null),
});

const stockInSchema = Joi.object({
  warehouse_id: Joi.string().uuid().required(),
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().precision(4).required(),
  unit_cost: Joi.number().min(0).precision(4).allow(null),
  notes: Joi.string().trim().max(500).allow('', null),
});

const stockOutSchema = Joi.object({
  warehouse_id: Joi.string().uuid().required(),
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().precision(4).required(),
  notes: Joi.string().trim().max(500).allow('', null),
});

const stockAdjustmentSchema = Joi.object({
  warehouse_id: Joi.string().uuid().required(),
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().invalid(0).precision(4).required()
    .messages({ 'any.invalid': 'Adjustment quantity cannot be zero.' }),
  reason: Joi.string().trim().min(1).max(500).required(),
});

const bulkStockItemSchema = Joi.object({
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().precision(4).required(),
  unit_cost: Joi.number().min(0).precision(4).allow(null),
});

const bulkStockSchema = Joi.object({
  warehouse_id: Joi.string().uuid().required(),
  mode: Joi.string().valid('in', 'out', 'opening').required(),
  notes: Joi.string().trim().max(500).allow('', null),
  items: Joi.array().items(bulkStockItemSchema).min(1).required()
    .messages({ 'array.min': 'At least one product line is required.' }),
});

module.exports = {
  openingStockSchema,
  stockInSchema,
  stockOutSchema,
  stockAdjustmentSchema,
  bulkStockSchema,
};
