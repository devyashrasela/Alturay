'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tables = await qi.showAllTables();
    if (!tables.includes('stock_transfer_items')) {
      await qi.createTable('stock_transfer_items', {
        id: {
          type: Sequelize.CHAR(36),
          primaryKey: true,
          allowNull: false,
        },
        transfer_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'stock_transfers',
            key: 'id',
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE',
        },
        product_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'products',
            key: 'id',
          },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        quantity: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: false,
        },
        received_quantity: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: false,
          defaultValue: 0,
        },
        damaged_quantity: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: false,
          defaultValue: 0,
        },
      });

      await qi.addIndex('stock_transfer_items', ['transfer_id', 'product_id'], {
        unique: true,
        name: 'uniq_transfer_items_transfer_product',
      });
      await qi.addIndex('stock_transfer_items', ['product_id'], {
        name: 'idx_transfer_items_product',
      });
    }
  },

  async down(qi) {
    const tables = await qi.showAllTables();
    if (tables.includes('stock_transfer_items')) {
      await qi.dropTable('stock_transfer_items');
    }
  },
};
