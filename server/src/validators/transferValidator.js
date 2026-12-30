const Joi = require('joi');

const transferItemSchema = Joi.object({
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().precision(4).required(),
});

const createTransferSchema = Joi.object({
  source_warehouse_id: Joi.string().uuid().required(),
  destination_warehouse_id: Joi.string().uuid().required(),
  notes: Joi.string().trim().max(2000).allow('', null),
  items: Joi.array().items(transferItemSchema).min(1).required()
    .messages({ 'array.min': 'At least one transfer item is required.' }),
});

const receiveItemSchema = Joi.object({
  product_id: Joi.string().uuid().required(),
  received_quantity: Joi.number().min(0).precision(4).default(0),
  damaged_quantity: Joi.number().min(0).precision(4).default(0),
});

const receiveTransferSchema = Joi.object({
  notes: Joi.string().trim().max(500).allow('', null),
  items: Joi.array().items(receiveItemSchema).min(1),
});

const cancelTransferSchema = Joi.object({
  reason: Joi.string().trim().max(500).allow('', null),
});

const discrepancySchema = Joi.object({
  reason: Joi.string().trim().min(1).max(500).required(),
});

module.exports = {
  createTransferSchema,
  receiveTransferSchema,
  cancelTransferSchema,
  discrepancySchema,
};
