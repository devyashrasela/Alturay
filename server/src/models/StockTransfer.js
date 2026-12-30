const { DataTypes } = require('sequelize');

const TRANSFER_STATUSES = [
  'draft',
  'in_transit',
  'partially_received',
  'completed',
  'cancelled',
];

module.exports = (sequelize) => {
  const StockTransfer = sequelize.define('StockTransfer', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    source_warehouse_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    destination_warehouse_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(...TRANSFER_STATUSES),
      allowNull: false,
      defaultValue: 'draft',
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    dispatched_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    completed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, {
    tableName: 'stock_transfers',
    timestamps: true,
    underscored: true,
  });

  StockTransfer.TRANSFER_STATUSES = TRANSFER_STATUSES;
  return StockTransfer;
};
