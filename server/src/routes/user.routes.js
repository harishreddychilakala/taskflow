const express = require('express');
const userController = require('../controllers/user.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const { listUsersSchema, updateProfileSchema } = require('../validators/user.validator');

const router = express.Router();

router.use(authenticate);

router.get('/me', userController.getMyProfile);
router.patch('/me', validate(updateProfileSchema), userController.updateMyProfile);
router.get('/', validate(listUsersSchema), userController.listUsers);

module.exports = router;
