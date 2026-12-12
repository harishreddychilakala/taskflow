require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { STORE, installInMemoryModels, clearInMemoryModels } = require('./helpers/inMemoryModels');

describe('Module 1: Authentication API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('registers a user with hashed password, ignores tampered globalRole, and issues JWT', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Dev',
      email: 'alice@taskflow.dev',
      password: 'Password123',
      globalRole: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe('alice@taskflow.dev');
    expect(res.body.data.user.globalRole).toBe('user');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const storedUser = STORE.User[0];
    expect(storedUser.passwordHash).toBeTruthy();
    expect(storedUser.passwordHash).not.toBe('Password123');
    expect(storedUser.globalRole).toBe('user');
  });

  it('rejects duplicate email registration with 409 CONFLICT', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Alice',
      email: 'alice@taskflow.dev',
      password: 'Password123',
    });

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Two',
      email: 'alice@taskflow.dev',
      password: 'Password123',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  it('logs in with valid credentials and rejects wrong password with 401', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Bob',
      email: 'bob@taskflow.dev',
      password: 'Password123',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'bob@taskflow.dev',
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'bob@taskflow.dev',
      password: 'Password123',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.data.accessToken).toBeTruthy();
    expect(goodLogin.headers['set-cookie']).toBeDefined();
  });

  it('protects /auth/me, refreshes access token, and revokes refresh on logout', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.status).toBe(401);

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Carol',
      email: 'carol@taskflow.dev',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;
    const cookies = reg.headers['set-cookie'];

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('carol@taskflow.dev');

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', cookies);
    expect(logoutRes.status).toBe(200);

    const revokedRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies);
    expect(revokedRefresh.status).toBe(401);
  });
});
