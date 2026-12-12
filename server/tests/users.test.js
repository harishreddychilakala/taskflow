require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { installInMemoryModels, clearInMemoryModels } = require('./helpers/inMemoryModels');

async function registerUser(name, email) {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return { token: res.body.data.accessToken, user: res.body.data.user };
}

describe('Module 2: Users & RBAC Listing API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('retrieves and updates own profile while ignoring tampered globalRole', async () => {
    const { token } = await registerUser('Neha', 'neha@taskflow.dev');

    const profile = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(profile.status).toBe(200);
    expect(profile.body.data.user.email).toBe('neha@taskflow.dev');

    const updated = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Neha Updated', avatarColor: '#0D9488', globalRole: 'admin' });

    expect(updated.status).toBe(200);
    expect(updated.body.data.user.name).toBe('Neha Updated');
    expect(updated.body.data.user.avatarColor).toBe('#0D9488');
    expect(updated.body.data.user.globalRole).toBe('user');
  });

  it('lists authorized project members and blocks non-members with 403', async () => {
    const owner = await registerUser('Owner', 'owner@taskflow.dev');
    const teammate = await registerUser('Teammate', 'team@taskflow.dev');
    const outsider = await registerUser('Outsider', 'outsider@taskflow.dev');

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Alpha', key: 'ALP' });
    const projectId = projRes.body.data.project._id;

    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'team@taskflow.dev', role: 'member' });

    // Teammate can list members of Alpha
    const authorizedList = await request(app)
      .get(`/api/v1/users?projectId=${projectId}`)
      .set('Authorization', `Bearer ${teammate.token}`);
    expect(authorizedList.status).toBe(200);
    expect(authorizedList.body.data.users).toHaveLength(2);

    // Outsider cannot list Alpha's members
    const forbiddenList = await request(app)
      .get(`/api/v1/users?projectId=${projectId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(forbiddenList.status).toBe(403);

    // Without projectId, non-admin only sees teammates from shared projects
    const scopedList = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(scopedList.status).toBe(200);
    const emails = scopedList.body.data.users.map((u) => u.email);
    expect(emails).toContain('team@taskflow.dev');
    expect(emails).not.toContain('outsider@taskflow.dev');
  });
});
