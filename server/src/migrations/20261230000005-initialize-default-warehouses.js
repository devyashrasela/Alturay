'use strict';

const { randomUUID } = require('crypto');

module.exports = {
  async up(qi) {
    const [businesses] = await qi.sequelize.query('SELECT id FROM businesses');
    const now = new Date();

    for (const biz of businesses) {
      const [existing] = await qi.sequelize.query(
        'SELECT id, is_default FROM warehouses WHERE business_id = :businessId ORDER BY is_default DESC, is_active DESC, created_at ASC',
        { replacements: { businessId: biz.id } }
      );

      if (existing.some((w) => w.is_default)) {
        continue;
      }

      if (existing.length > 0) {
        await qi.sequelize.query(
          'UPDATE warehouses SET is_default = 1, is_active = 1, updated_at = :now WHERE id = :id',
          { replacements: { id: existing[0].id, now } }
        );
        continue;
      }

      await qi.bulkInsert('warehouses', [
        {
          id: randomUUID(),
          business_id: biz.id,
          name: 'Main Warehouse',
          code: 'MAIN',
          address: null,
          is_default: true,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ]);
    }
  },

  async down() {
    // Non-destructive rollback: do not delete warehouses that may be referenced by invoices or stock.
  },
};
