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

describe('Module 3: Projects & Membership RBAC API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('creates project ignoring tampered owner/members and lists only accessible projects', async () => {
    const alice = await registerUser('Alice', 'alice@taskflow.dev');
    const bob = await registerUser('Bob', 'bob@taskflow.dev');

    const created = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        name: 'Payments',
        key: 'PAY',
        owner: bob.user._id,
        members: [{ user: bob.user._id, role: 'owner' }],
      });

    expect(created.status).toBe(201);
    expect(created.body.data.project.owner._id).toBe(alice.user._id);
    expect(created.body.data.project.members).toHaveLength(1);
    expect(created.body.data.project.members[0].role).toBe('owner');

    const bobProjects = await request(app)
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobProjects.status).toBe(200);
    expect(bobProjects.body.data.projects).toHaveLength(0);
  });

  it('enforces update, member management, and owner-only delete authorization', async () => {
    const owner = await registerUser('Owner', 'owner@taskflow.dev');
    const member = await registerUser('Member', 'member@taskflow.dev');
    const outsider = await registerUser('Outsider', 'outsider@taskflow.dev');

    const proj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Gateway', key: 'GW' });
    const projectId = proj.body.data.project._id;

    // Add member
    const addRes = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'member@taskflow.dev', role: 'member' });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.project.members).toHaveLength(2);

    // Member cannot update project settings
    const memberUpdate = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Hacked' });
    expect(memberUpdate.status).toBe(403);

    // Outsider cannot read project
    const outsiderRead = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderRead.status).toBe(403);

    // Owner updates project
    const ownerUpdate = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Gateway v2' });
    expect(ownerUpdate.status).toBe(200);
    expect(ownerUpdate.body.data.project.name).toBe('Gateway v2');

    // Member cannot delete project
    const memberDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberDelete.status).toBe(403);

    // Remove member
    const removeRes = await request(app)
      .delete(`/api/v1/projects/${projectId}/members/${member.user._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.project.members).toHaveLength(1);

    // Owner deletes project
    const ownerDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerDelete.status).toBe(200);
  });
});
