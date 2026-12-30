'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tables = await qi.showAllTables();
    if (!tables.includes('stock_levels')) {
      await qi.createTable('stock_levels', {
        id: {
          type: Sequelize.CHAR(36),
          primaryKey: true,
          allowNull: false,
        },
        business_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'businesses',
            key: 'id',
          },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        warehouse_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'warehouses',
            key: 'id',
          },
          onDelete: 'RESTRICT',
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
          defaultValue: 0,
        },
        reserved_quantity: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: false,
          defaultValue: 0,
        },
        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });

      await qi.addIndex('stock_levels', ['business_id', 'warehouse_id', 'product_id'], {
        unique: true,
        name: 'uniq_stock_levels_biz_wh_prod',
      });
      await qi.addIndex('stock_levels', ['business_id', 'product_id'], {
        name: 'idx_stock_levels_business_product',
      });
      await qi.addIndex('stock_levels', ['business_id', 'warehouse_id'], {
        name: 'idx_stock_levels_business_warehouse',
      });
    }
  },

  async down(qi) {
    const tables = await qi.showAllTables();
    if (tables.includes('stock_levels')) {
      await qi.dropTable('stock_levels');
    }
  },
};
