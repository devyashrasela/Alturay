'use strict';

module.exports = {
  async up(qi, Sequelize) {
    const tables = await qi.showAllTables();
    if (!tables.includes('warehouses')) {
      await qi.createTable('warehouses', {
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
        name: {
          type: Sequelize.STRING(200),
          allowNull: false,
        },
        code: {
          type: Sequelize.STRING(50),
          allowNull: false,
        },
        address: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        is_default: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        is_active: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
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

      await qi.addIndex('warehouses', ['business_id', 'code'], {
        unique: true,
        name: 'uniq_warehouses_business_code',
      });
      await qi.addIndex('warehouses', ['business_id', 'is_active'], {
        name: 'idx_warehouses_business_active',
      });
      await qi.addIndex('warehouses', ['business_id', 'is_default'], {
        name: 'idx_warehouses_business_default',
      });
    }
  },

  async down(qi) {
    const tables = await qi.showAllTables();
    if (tables.includes('warehouses')) {
      await qi.dropTable('warehouses');
    }
  },
};
