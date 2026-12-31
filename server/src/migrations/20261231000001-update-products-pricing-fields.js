'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('products');

    if (table.unit_price && !table.selling_price) {
      await queryInterface.renameColumn('products', 'unit_price', 'selling_price');
    }

    if (!table.cost_price) {
      await queryInterface.addColumn('products', 'cost_price', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: null,
      });
    }

    if (!table.mrp) {
      await queryInterface.addColumn('products', 'mrp', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('products');

    if (table.mrp) {
      await queryInterface.removeColumn('products', 'mrp');
    }

    if (table.cost_price) {
      await queryInterface.removeColumn('products', 'cost_price');
    }

    if (table.selling_price && !table.unit_price) {
      await queryInterface.renameColumn('products', 'selling_price', 'unit_price');
    }
  },
};
