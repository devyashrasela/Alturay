'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tables = await qi.showAllTables();
    if (!tables.includes('stock_movements')) {
      await qi.createTable('stock_movements', {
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
        movement_type: {
          type: Sequelize.ENUM(
            'opening_stock',
            'stock_in',
            'stock_out',
            'sale',
            'sale_return',
            'purchase_return',
            'adjustment',
            'transfer_in',
            'transfer_out'
          ),
          allowNull: false,
        },
        quantity: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: false,
        },
        unit_cost: {
          type: Sequelize.DECIMAL(18, 4),
          allowNull: true,
        },
        notes: {
          type: Sequelize.STRING(500),
          allowNull: true,
        },
        reference_type: {
          type: Sequelize.STRING(50),
          allowNull: true,
        },
        reference_id: {
          type: Sequelize.CHAR(36),
          allowNull: true,
        },
        created_by: {
          type: Sequelize.CHAR(36),
          allowNull: true,
          references: {
            model: 'users',
            key: 'id',
          },
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE',
        },
        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
      });

      await qi.addIndex('stock_movements', ['business_id', 'created_at'], {
        name: 'idx_stock_movements_biz_created',
      });
      await qi.addIndex('stock_movements', ['business_id', 'warehouse_id', 'product_id'], {
        name: 'idx_stock_movements_biz_wh_prod',
      });
      await qi.addIndex('stock_movements', ['business_id', 'movement_type'], {
        name: 'idx_stock_movements_biz_type',
      });
      await qi.addIndex('stock_movements', ['business_id', 'reference_type', 'reference_id'], {
        name: 'idx_stock_movements_ref',
      });
    }
  },

  async down(qi) {
    const tables = await qi.showAllTables();
    if (tables.includes('stock_movements')) {
      await qi.dropTable('stock_movements');
    }
  },
};
