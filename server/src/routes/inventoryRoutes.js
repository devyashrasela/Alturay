const router = require('express').Router({ mergeParams: true });
const inventoryReportController = require('../controllers/inventoryReportController');
const { requirePermission } = require('../middlewares/requirePermission');

router.get('/low-stock', requirePermission('inventory.view'), inventoryReportController.getLowStock);

module.exports = router;
