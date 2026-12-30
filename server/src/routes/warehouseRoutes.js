const router = require('express').Router({ mergeParams: true });
const warehouseController = require('../controllers/warehouseController');
const validate = require('../middlewares/validate');
const { requirePermission } = require('../middlewares/requirePermission');
const { createWarehouseSchema, updateWarehouseSchema } = require('../validators/warehouseValidator');

router.get('/', requirePermission('warehouse.view'), warehouseController.list);
router.post('/initialize', requirePermission('warehouse.create'), warehouseController.initializeDefault);
router.post('/', requirePermission('warehouse.create'), validate(createWarehouseSchema), warehouseController.create);
router.get('/:warehouseId', requirePermission('warehouse.view'), warehouseController.getById);
router.put('/:warehouseId', requirePermission('warehouse.update'), validate(updateWarehouseSchema), warehouseController.update);
router.patch('/:warehouseId/activate', requirePermission('warehouse.update'), warehouseController.activate);
router.patch('/:warehouseId/deactivate', requirePermission('warehouse.update'), warehouseController.deactivate);
router.patch('/:warehouseId/set-default', requirePermission('warehouse.update'), warehouseController.setDefault);
router.delete('/:warehouseId', requirePermission('warehouse.delete'), warehouseController.remove);

module.exports = router;
