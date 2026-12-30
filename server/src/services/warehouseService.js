const { sequelize, Warehouse } = require('../models');

/**
 * Idempotently ensures a business has an active default warehouse.
 * Safe to call concurrently and safe to retry.
 *
 * @param {string} businessId
 * @param {import('sequelize').Transaction} [externalTransaction]
 * @returns {Promise<{ warehouse: import('sequelize').Model, created: boolean }>}
 */
async function ensureDefaultWarehouse(businessId, externalTransaction = null) {
  const run = async (t) => {
    const warehouses = await Warehouse.findAll({
      where: { business_id: businessId },
      order: [
        ['is_default', 'DESC'],
        ['is_active', 'DESC'],
        ['created_at', 'ASC'],
      ],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    const existingDefault = warehouses.find((w) => w.is_default);
    if (existingDefault) {
      if (!existingDefault.is_active) {
        await existingDefault.update({ is_active: true }, { transaction: t });
      }
      return { warehouse: existingDefault, created: false };
    }

    if (warehouses.length > 0) {
      const candidate = warehouses[0];
      await candidate.update({ is_default: true, is_active: true }, { transaction: t });
      return { warehouse: candidate, created: false };
    }

    const warehouse = await Warehouse.create(
      {
        business_id: businessId,
        name: 'Main Warehouse',
        code: 'MAIN',
        address: null,
        is_default: true,
        is_active: true,
      },
      { transaction: t }
    );

    return { warehouse, created: true };
  };

  if (externalTransaction) {
    return run(externalTransaction);
  }

  return sequelize.transaction(run);
}

module.exports = {
  ensureDefaultWarehouse,
};
