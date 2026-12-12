const authService = require('../services/auth.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { REFRESH_COOKIE_NAME, getRefreshCookieOptions } = require('../utils/jwt');

const register = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.registerUser(req.body);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: { user, accessToken },
  });
});

const login = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(req.body);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Signed in successfully',
    data: { user, accessToken },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  const { accessToken, user } = await authService.refreshSession(token);

  return sendSuccess(res, {
    statusCode: 200,
    data: { accessToken, user },
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user._id);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...getRefreshCookieOptions(),
    maxAge: undefined,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
  });
});

const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    data: { user: req.user },
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
};
