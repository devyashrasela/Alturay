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

module.exports = {
  openingStockSchema,
  stockInSchema,
  stockOutSchema,
};
