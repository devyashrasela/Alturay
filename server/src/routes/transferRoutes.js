const router = require('express').Router({ mergeParams: true });
const transferController = require('../controllers/transferController');
const validate = require('../middlewares/validate');
const { requirePermission } = require('../middlewares/requirePermission');
const { createTransferSchema } = require('../validators/transferValidator');

router.get('/', requirePermission('inventory.view'), transferController.list);
router.get('/:transferId', requirePermission('inventory.view'), transferController.getById);
router.post('/', requirePermission('inventory.manage'), validate(createTransferSchema), transferController.create);
router.post('/:transferId/dispatch', requirePermission('inventory.manage'), transferController.dispatch);

module.exports = router;
