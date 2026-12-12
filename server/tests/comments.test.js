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

describe('Module 6: Task Comments & Access Control API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('adds, lists, edits, and deletes comments while verifying task access', async () => {
    const owner = await registerUser('Owner', 'owner@taskflow.dev');
    const dev = await registerUser('Dev', 'dev@taskflow.dev');
    const viewer = await registerUser('Viewer', 'viewer@taskflow.dev');
    const outsider = await registerUser('Outsider', 'outsider@taskflow.dev');

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Frontend', key: 'FE' });
    const projectId = projRes.body.data.project._id;

    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'dev@taskflow.dev', role: 'member' });

    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'viewer@taskflow.dev', role: 'viewer' });

    const taskRes = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Build comment thread' });
    const taskId = taskRes.body.data.task._id;

    // Outsider cannot read or post comments on task
    const outsiderRead = await request(app)
      .get(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderRead.status).toBe(403);

    const outsiderPost = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ body: 'Sneaky comment' });
    expect(outsiderPost.status).toBe(403);

    // Viewer can read comments, cannot post comments
    const viewerPost = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ body: 'Viewer comment' });
    expect(viewerPost.status).toBe(403);

    // Member posts comment via direct /tasks/:taskId/comments route
    const createRes = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({ body: 'Initial implementation ready for review' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.comment.author._id).toBe(dev.user._id);
    const commentId = createRes.body.data.comment._id;

    // Viewer can list comments
    const listRes = await request(app)
      .get(`/api/v1/projects/${projectId}/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.comments).toHaveLength(1);

    // Non-author cannot edit someone else's comment
    const ownerEdit = await request(app)
      .patch(`/api/v1/projects/${projectId}/comments/${commentId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ body: 'Tampered' });
    expect(ownerEdit.status).toBe(403);

    // Author can edit own comment
    const devEdit = await request(app)
      .patch(`/api/v1/projects/${projectId}/comments/${commentId}`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({ body: 'Updated with test coverage' });
    expect(devEdit.status).toBe(200);
    expect(devEdit.body.data.comment.isEdited).toBe(true);

    // Owner (lead) can delete comment
    const ownerDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}/comments/${commentId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerDelete.status).toBe(200);
  });
});
