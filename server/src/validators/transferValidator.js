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

module.exports = {
  createTransferSchema,
};
