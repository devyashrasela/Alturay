const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const StockTransferItem = sequelize.define('StockTransferItem', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    transfer_id: {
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
    },
    received_quantity: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: false,
      defaultValue: 0,
    },
    damaged_quantity: {
      type: DataTypes.DECIMAL(18, 4),
      allowNull: false,
      defaultValue: 0,
    },
    remaining_quantity: {
      type: DataTypes.VIRTUAL,
      get() {
        const qty = Math.round(Number(this.getDataValue('quantity') || 0) * 10000);
        const rec = Math.round(Number(this.getDataValue('received_quantity') || 0) * 10000);
        const dmg = Math.round(Number(this.getDataValue('damaged_quantity') || 0) * 10000);
        return Math.max(0, qty - rec - dmg) / 10000;
      },
    },
  }, {
    tableName: 'stock_transfer_items',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        unique: true,
        name: 'uniq_transfer_items_transfer_product',
        fields: ['transfer_id', 'product_id'],
      },
    ],
  });

  return StockTransferItem;
};
