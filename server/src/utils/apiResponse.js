function sendSuccess(res, { statusCode = 200, message, data = null, meta } = {}) {
  const payload = { success: true };
  if (message) payload.message = message;
  if (data !== null) payload.data = data;
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

module.exports = { sendSuccess };
