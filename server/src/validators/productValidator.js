const Joi = require('joi');

const createProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200).required(),
  sku: Joi.string().trim().max(50).allow('', null),
  description: Joi.string().trim().max(1000).allow('', null),
  selling_price: Joi.number().min(0).precision(2).required(),
  cost_price: Joi.number().min(0).precision(2).required(),
  mrp: Joi.number().min(0).precision(2).allow(null),
  tax_rate: Joi.number().min(0).max(100).precision(2).default(0),
  unit: Joi.string().trim().max(20).default('pcs'),
  track_inventory: Joi.boolean().default(false),
  low_stock_threshold: Joi.number().min(0).precision(4).default(0),
});

const updateProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200),
  sku: Joi.string().trim().max(50).allow('', null),
  description: Joi.string().trim().max(1000).allow('', null),
  selling_price: Joi.number().min(0).precision(2),
  cost_price: Joi.number().min(0).precision(2).allow(null),
  mrp: Joi.number().min(0).precision(2).allow(null),
  tax_rate: Joi.number().min(0).max(100).precision(2),
  unit: Joi.string().trim().max(20),
  track_inventory: Joi.boolean(),
  low_stock_threshold: Joi.number().min(0).precision(4),
}).min(1);

module.exports = { createProductSchema, updateProductSchema };
