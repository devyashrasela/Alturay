const router = require('express').Router({ mergeParams: true });
const transferController = require('../controllers/transferController');
const validate = require('../middlewares/validate');
const { requirePermission } = require('../middlewares/requirePermission');
const {
  createTransferSchema,
  receiveTransferSchema,
  cancelTransferSchema,
  discrepancySchema,
} = require('../validators/transferValidator');

router.get('/', requirePermission('inventory.view'), transferController.list);
router.get('/:transferId', requirePermission('inventory.view'), transferController.getById);
router.post('/', requirePermission('inventory.manage'), validate(createTransferSchema), transferController.create);
router.post('/:transferId/dispatch', requirePermission('inventory.manage'), transferController.dispatch);
router.post('/:transferId/receive', requirePermission('inventory.manage'), validate(receiveTransferSchema), transferController.receive);
router.post('/:transferId/cancel', requirePermission('inventory.manage'), validate(cancelTransferSchema), transferController.cancel);
router.post('/:transferId/discrepancy', requirePermission('inventory.manage'), validate(discrepancySchema), transferController.resolveDiscrepancy);

module.exports = router;
