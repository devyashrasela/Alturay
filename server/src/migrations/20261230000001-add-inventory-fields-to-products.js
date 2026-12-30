'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('products');

    if (!tableInfo.track_inventory) {
      await queryInterface.addColumn('products', 'track_inventory', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }

    if (!tableInfo.low_stock_threshold) {
      await queryInterface.addColumn('products', 'low_stock_threshold', {
        type: Sequelize.DECIMAL(18, 4),
        allowNull: false,
        defaultValue: 0,
      });
    }

    // Normalize empty/whitespace SKUs to NULL so multiple products without an SKU
    // do not collide under the composite unique index (business_id, sku).
    await queryInterface.sequelize.query(
      "UPDATE products SET sku = NULL WHERE sku IS NOT NULL AND TRIM(sku) = ''"
    );

    const indexes = await queryInterface.showIndex('products');
    const hasUniqueSkuIndex = indexes.some((idx) => idx.name === 'uniq_products_business_sku');

    if (!hasUniqueSkuIndex) {
      await queryInterface.addIndex('products', ['business_id', 'sku'], {
        unique: true,
        name: 'uniq_products_business_sku',
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('products');
    const hasUniqueSkuIndex = indexes.some((idx) => idx.name === 'uniq_products_business_sku');

    if (hasUniqueSkuIndex) {
      await queryInterface.removeIndex('products', 'uniq_products_business_sku');
    }

    const tableInfo = await queryInterface.describeTable('products');

    if (tableInfo.low_stock_threshold) {
      await queryInterface.removeColumn('products', 'low_stock_threshold');
    }

    if (tableInfo.track_inventory) {
      await queryInterface.removeColumn('products', 'track_inventory');
    }
  },
};
