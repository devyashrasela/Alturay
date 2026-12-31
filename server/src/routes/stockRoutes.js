const router = require('express').Router({ mergeParams: true });
const stockController = require('../controllers/stockController');
const validate = require('../middlewares/validate');
const { requirePermission } = require('../middlewares/requirePermission');
const {
  openingStockSchema,
  stockInSchema,
  stockOutSchema,
  stockAdjustmentSchema,
  bulkStockSchema,
} = require('../validators/stockValidator');

router.get('/', requirePermission('inventory.view'), stockController.listStock);
router.get('/products/:productId', requirePermission('inventory.view'), stockController.getProductStock);
router.get('/warehouses/:warehouseId', requirePermission('inventory.view'), stockController.getWarehouseStock);
router.post('/opening', requirePermission('inventory.manage'), validate(openingStockSchema), stockController.openingStock);
router.post('/in', requirePermission('inventory.manage'), validate(stockInSchema), stockController.stockIn);
router.post('/out', requirePermission('inventory.manage'), validate(stockOutSchema), stockController.stockOut);
router.post('/bulk', requirePermission('inventory.manage'), validate(bulkStockSchema), stockController.bulkStock);
router.post('/adjustments', requirePermission('inventory.manage'), validate(stockAdjustmentSchema), stockController.adjustStock);
router.get('/adjustments', requirePermission('inventory.view'), stockController.listAdjustments);

module.exports = router;
