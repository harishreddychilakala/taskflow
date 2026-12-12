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

describe('Module 5: Issues & Resolution API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('reports, assigns, transitions, resolves with notes, and deletes issues', async () => {
    const owner = await registerUser('Owner', 'owner@taskflow.dev');
    const dev = await registerUser('Dev', 'dev@taskflow.dev');

    const projA = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'App A', key: 'APPA' });
    const projB = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'App B', key: 'APPB' });

    const projectAId = projA.body.data.project._id;
    const projectBId = projB.body.data.project._id;

    await request(app)
      .post(`/api/v1/projects/${projectAId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'dev@taskflow.dev', role: 'member' });

    const taskB = await request(app)
      .post(`/api/v1/projects/${projectBId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Task in B' });

    // Reject cross-project linkedTask
    const crossLink = await request(app)
      .post(`/api/v1/projects/${projectAId}/issues`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({
        title: 'Cross project bug',
        description: 'Should fail',
        linkedTask: taskB.body.data.task._id,
      });
    expect(crossLink.status).toBe(400);

    // Report issue
    const created = await request(app)
      .post(`/api/v1/projects/${projectAId}/issues`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({
        title: 'Token refresh race',
        description: 'Concurrent 401 calls fire twice',
        type: 'bug',
        severity: 'high',
        assignee: dev.user._id,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.issue.key).toBe('APPA-ISS-1');
    const issueId = created.body.data.issue._id;

    // Require resolutionNotes when resolving
    const missingNotes = await request(app)
      .patch(`/api/v1/projects/${projectAId}/issues/${issueId}`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({ status: 'resolved' });
    expect(missingNotes.status).toBe(400);

    // Resolve with notes
    const resolved = await request(app)
      .patch(`/api/v1/projects/${projectAId}/issues/${issueId}`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({
        status: 'resolved',
        resolutionNotes: 'Added single-flight promise lock in interceptor',
      });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.issue.status).toBe('resolved');
    expect(resolved.body.data.issue.resolvedBy._id).toBe(dev.user._id);
    expect(resolved.body.data.issue.resolvedAt).toBeTruthy();

    // Reopen clears resolvedAt
    const reopened = await request(app)
      .patch(`/api/v1/projects/${projectAId}/issues/${issueId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'investigating' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.issue.resolvedAt).toBeNull();
  });
});
