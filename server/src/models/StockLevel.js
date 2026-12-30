const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const StockLevel = sequelize.define('StockLevel', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    warehouse_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    reserved_quantity: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    available_quantity: {
      type: DataTypes.VIRTUAL,
      get() {
        const qtyScaled = Math.round(Number(this.getDataValue('quantity') || 0) * 10000);
        const resScaled = Math.round(Number(this.getDataValue('reserved_quantity') || 0) * 10000);
        return (qtyScaled - resScaled) / 10000;
      },
    },
  }, {
    tableName: 'stock_levels',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        name: 'uniq_stock_levels_biz_wh_prod',
        fields: ['business_id', 'warehouse_id', 'product_id'],
      },
    ],
  });

  return StockLevel;
};
