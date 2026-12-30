'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tables = await qi.showAllTables();
    if (!tables.includes('stock_transfers')) {
      await qi.createTable('stock_transfers', {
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
        source_warehouse_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'warehouses',
            key: 'id',
          },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        destination_warehouse_id: {
          type: Sequelize.CHAR(36),
          allowNull: false,
          references: {
            model: 'warehouses',
            key: 'id',
          },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        status: {
          type: Sequelize.ENUM('draft', 'in_transit', 'partially_received', 'completed', 'cancelled'),
          allowNull: false,
          defaultValue: 'draft',
        },
        notes: {
          type: Sequelize.TEXT,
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
        dispatched_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        completed_at: {
          type: Sequelize.DATE,
          allowNull: true,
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

      await qi.addIndex('stock_transfers', ['business_id', 'status'], {
        name: 'idx_stock_transfers_biz_status',
      });
      await qi.addIndex('stock_transfers', ['source_warehouse_id'], {
        name: 'idx_stock_transfers_source_wh',
      });
      await qi.addIndex('stock_transfers', ['destination_warehouse_id'], {
        name: 'idx_stock_transfers_dest_wh',
      });
      await qi.addIndex('stock_transfers', ['business_id', 'created_at'], {
        name: 'idx_stock_transfers_biz_created',
      });
    }
  },

  async down(qi) {
    const tables = await qi.showAllTables();
    if (tables.includes('stock_transfers')) {
      await qi.dropTable('stock_transfers');
    }
  },
};
