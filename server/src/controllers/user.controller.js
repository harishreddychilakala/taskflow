const userService = require('../services/user.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const getMyProfile = asyncHandler(async (req, res) => {
  const user = await userService.getProfile(req.user._id);
  return sendSuccess(res, { data: { user } });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateProfile(req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Profile updated successfully',
    data: { user },
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await userService.listAuthorizedUsers(req.user, req.query);
  return sendSuccess(res, { data: { users }, meta });
});

module.exports = {
  getMyProfile,
  updateMyProfile,
  listUsers,
};
