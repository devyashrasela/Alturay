const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Warehouse = sequelize.define('Warehouse', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      set(val) {
        const trimmed = typeof val === 'string' ? val.trim().toUpperCase() : val;
        this.setDataValue('code', trimmed);
      },
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_default: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  }, {
    tableName: 'warehouses',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        name: 'uniq_warehouses_business_code',
        fields: ['business_id', 'code'],
      },
    ],
  });

  return Warehouse;
};
