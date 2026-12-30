const { DataTypes } = require('sequelize');

const MOVEMENT_TYPES = [
  'opening_stock',
  'stock_in',
  'stock_out',
  'sale',
  'sale_return',
  'purchase_return',
  'adjustment',
  'transfer_in',
  'transfer_out',
];

module.exports = (sequelize) => {
  const StockMovement = sequelize.define('StockMovement', {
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
    movement_type: {
      type: DataTypes.ENUM(...MOVEMENT_TYPES),
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: false,
    },
    unit_cost: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: true,
    },
    notes: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    reference_type: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    reference_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  }, {
    tableName: 'stock_movements',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    underscored: true,
    hooks: {
      beforeUpdate() {
        throw new Error('Stock movements are immutable historical records and cannot be updated.');
      },
      beforeDestroy() {
        throw new Error('Stock movements are immutable historical records and cannot be deleted.');
      },
    },
  });

  StockMovement.MOVEMENT_TYPES = MOVEMENT_TYPES;
  return StockMovement;
};
