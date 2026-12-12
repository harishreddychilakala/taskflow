require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { stripMongoOperators } = require('../src/utils/sanitize');

describe('TaskFlow Backend Foundation API', () => {
  it('GET /api/v1/health returns ok status envelope', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
  });

  it('returns structured 404 for unknown routes', async () => {
    const res = await request(app).get('/api/v1/unknown-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns structured 400 validation error on invalid register payload', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  it('returns 401 on protected routes without Bearer token', async () => {
    const res = await request(app).get('/api/v1/projects');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('strips MongoDB $ and dotted keys during input sanitization', () => {
    const sanitized = stripMongoOperators({
      email: 'user@taskflow.dev',
      $gt: '',
      nested: { $ne: null, 'a.b': 1, safe: 'ok' },
    });
    expect(sanitized).toEqual({
      email: 'user@taskflow.dev',
      nested: { safe: 'ok' },
    });
  });
});
