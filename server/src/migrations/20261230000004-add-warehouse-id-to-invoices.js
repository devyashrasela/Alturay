'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tableInfo = await qi.describeTable('invoices');

    if (!tableInfo.warehouse_id) {
      await qi.addColumn('invoices', 'warehouse_id', {
        type: Sequelize.CHAR(36),
        allowNull: true,
      });
    }

    const indexes = await qi.showIndex('invoices');
    if (!indexes.some((idx) => idx.name === 'idx_invoices_warehouse_id')) {
      await qi.addIndex('invoices', ['warehouse_id'], {
        name: 'idx_invoices_warehouse_id',
      });
    }

    const constraints = await qi.showConstraint('invoices');
    if (!constraints.some((c) => c.constraintName === 'fk_invoices_warehouse_id')) {
      await qi.addConstraint('invoices', {
        fields: ['warehouse_id'],
        type: 'foreign key',
        name: 'fk_invoices_warehouse_id',
        references: {
          table: 'warehouses',
          field: 'id',
        },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }
  },

  async down(qi) {
    const constraints = await qi.showConstraint('invoices');
    if (constraints.some((c) => c.constraintName === 'fk_invoices_warehouse_id')) {
      await qi.removeConstraint('invoices', 'fk_invoices_warehouse_id');
    }

    const indexes = await qi.showIndex('invoices');
    if (indexes.some((idx) => idx.name === 'idx_invoices_warehouse_id')) {
      await qi.removeIndex('invoices', 'idx_invoices_warehouse_id');
    }

    const tableInfo = await qi.describeTable('invoices');
    if (tableInfo.warehouse_id) {
      await qi.removeColumn('invoices', 'warehouse_id');
    }
  },
};
