const Joi = require('joi');

const CODE_PATTERN = /^[A-Z0-9_-]+$/;

const createWarehouseSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200).required(),
  code: Joi.string().trim().uppercase().min(1).max(50).pattern(CODE_PATTERN).required()
    .messages({
      'string.pattern.base': 'Warehouse code may only contain letters, numbers, hyphens, and underscores.',
    }),
  address: Joi.string().trim().max(2000).allow('', null),
  is_default: Joi.boolean().default(false),
  is_active: Joi.boolean().default(true),
});

const updateWarehouseSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200),
  code: Joi.string().trim().uppercase().min(1).max(50).pattern(CODE_PATTERN)
    .messages({
      'string.pattern.base': 'Warehouse code may only contain letters, numbers, hyphens, and underscores.',
    }),
  address: Joi.string().trim().max(2000).allow('', null),
}).min(1);

module.exports = {
  createWarehouseSchema,
  updateWarehouseSchema,
};
