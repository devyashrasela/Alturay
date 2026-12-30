const { Sequelize } = require('sequelize');
const mysql2 = require('mysql2');
const config = require('../config');

const sequelize = new Sequelize(
  config.db.name,
  config.db.user,
  config.db.password,
  {
    host: config.db.host,
    port: config.db.port,
    dialect: 'mysql',
    dialectModule: mysql2,
    dialectOptions: { ssl: config.db.ssl },
    logging: false,
    pool: {
      max: 10,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
  }
);

// Import models
const User = require('./User')(sequelize);
const Business = require('./Business')(sequelize);
const BusinessMember = require('./BusinessMember')(sequelize);
const Product = require('./Product')(sequelize);
const Customer = require('./Customer')(sequelize);
const Invoice = require('./Invoice')(sequelize);
const InvoiceItem = require('./InvoiceItem')(sequelize);
const Warehouse = require('./Warehouse')(sequelize);
const StockLevel = require('./StockLevel')(sequelize);
const StockMovement = require('./StockMovement')(sequelize);
const StockTransfer = require('./StockTransfer')(sequelize);
const StockTransferItem = require('./StockTransferItem')(sequelize);

// Define associations
// User <-> Business (many-to-many through BusinessMember)
User.belongsToMany(Business, { through: BusinessMember, foreignKey: 'user_id', otherKey: 'business_id', as: 'businesses' });
Business.belongsToMany(User, { through: BusinessMember, foreignKey: 'business_id', otherKey: 'user_id', as: 'users' });

User.hasMany(BusinessMember, { foreignKey: 'user_id', as: 'memberships' });
BusinessMember.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Business.hasMany(BusinessMember, { foreignKey: 'business_id', as: 'members' });
BusinessMember.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

// Business -> Products
Business.hasMany(Product, { foreignKey: 'business_id', as: 'products' });
Product.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

// Business -> Customers
Business.hasMany(Customer, { foreignKey: 'business_id', as: 'customers' });
Customer.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

// Business -> Invoices
Business.hasMany(Invoice, { foreignKey: 'business_id', as: 'invoices' });
Invoice.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

// Business -> Warehouses
Business.hasMany(Warehouse, { foreignKey: 'business_id', as: 'warehouses' });
Warehouse.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

// Warehouse -> Invoices
Warehouse.hasMany(Invoice, { foreignKey: 'warehouse_id', as: 'invoices' });
Invoice.belongsTo(Warehouse, { foreignKey: 'warehouse_id', as: 'warehouse' });

// StockLevel associations
Business.hasMany(StockLevel, { foreignKey: 'business_id', as: 'stockLevels' });
StockLevel.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

Warehouse.hasMany(StockLevel, { foreignKey: 'warehouse_id', as: 'stockLevels' });
StockLevel.belongsTo(Warehouse, { foreignKey: 'warehouse_id', as: 'warehouse' });

Product.hasMany(StockLevel, { foreignKey: 'product_id', as: 'stockLevels' });
StockLevel.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// StockMovement associations
Business.hasMany(StockMovement, { foreignKey: 'business_id', as: 'stockMovements' });
StockMovement.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

Warehouse.hasMany(StockMovement, { foreignKey: 'warehouse_id', as: 'stockMovements' });
StockMovement.belongsTo(Warehouse, { foreignKey: 'warehouse_id', as: 'warehouse' });

Product.hasMany(StockMovement, { foreignKey: 'product_id', as: 'stockMovements' });
StockMovement.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

User.hasMany(StockMovement, { foreignKey: 'created_by', as: 'stockMovements' });
StockMovement.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// StockTransfer associations
Business.hasMany(StockTransfer, { foreignKey: 'business_id', as: 'stockTransfers' });
StockTransfer.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

Warehouse.hasMany(StockTransfer, { foreignKey: 'source_warehouse_id', as: 'outgoingTransfers' });
StockTransfer.belongsTo(Warehouse, { foreignKey: 'source_warehouse_id', as: 'sourceWarehouse' });

Warehouse.hasMany(StockTransfer, { foreignKey: 'destination_warehouse_id', as: 'incomingTransfers' });
StockTransfer.belongsTo(Warehouse, { foreignKey: 'destination_warehouse_id', as: 'destinationWarehouse' });

User.hasMany(StockTransfer, { foreignKey: 'created_by', as: 'createdTransfers' });
StockTransfer.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

StockTransfer.hasMany(StockTransferItem, { foreignKey: 'transfer_id', as: 'items' });
StockTransferItem.belongsTo(StockTransfer, { foreignKey: 'transfer_id', as: 'transfer' });

Product.hasMany(StockTransferItem, { foreignKey: 'product_id', as: 'transferItems' });
StockTransferItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Customer -> Invoices
Customer.hasMany(Invoice, { foreignKey: 'customer_id', as: 'invoices' });
Invoice.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });

// Invoice -> Creator (User)
Invoice.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
User.hasMany(Invoice, { foreignKey: 'created_by', as: 'createdInvoices' });

// Invoice -> InvoiceItems
Invoice.hasMany(InvoiceItem, { foreignKey: 'invoice_id', as: 'items' });
InvoiceItem.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });

// Product -> InvoiceItems (optional reference)
Product.hasMany(InvoiceItem, { foreignKey: 'product_id', as: 'invoiceItems' });
InvoiceItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

module.exports = {
  sequelize,
  Sequelize,
  User,
  Business,
  BusinessMember,
  Product,
  Customer,
  Invoice,
  InvoiceItem,
  Warehouse,
  StockLevel,
  StockMovement,
  StockTransfer,
  StockTransferItem,
};
