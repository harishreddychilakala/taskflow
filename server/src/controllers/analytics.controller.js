const analyticsService = require('../services/analytics.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const getOverview = asyncHandler(async (req, res) => {
  const overview = await analyticsService.getUserOverview(req.user._id);
  return sendSuccess(res, { data: overview });
});

const getProjectAnalytics = asyncHandler(async (req, res) => {
  const analytics = await analyticsService.getProjectAnalytics(req.project._id);
  return sendSuccess(res, { data: analytics });
});

module.exports = {
  getOverview,
  getProjectAnalytics,
};
