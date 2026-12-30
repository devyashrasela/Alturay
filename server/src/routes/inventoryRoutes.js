const router = require('express').Router({ mergeParams: true });
const inventoryReportController = require('../controllers/inventoryReportController');
const { requirePermission } = require('../middlewares/requirePermission');

router.get('/low-stock', requirePermission('inventory.view'), inventoryReportController.getLowStock);
router.get('/movements', requirePermission('inventory.view'), inventoryReportController.getMovementHistory);

module.exports = router;
