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

describe('Module 4: Tasks & Kanban Filtering API', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('creates, filters, searches, assigns, updates, moves, and deletes tasks', async () => {
    const owner = await registerUser('Owner', 'owner@taskflow.dev');
    const dev = await registerUser('Dev', 'dev@taskflow.dev');
    const outsider = await registerUser('Outsider', 'outsider@taskflow.dev');

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Backend', key: 'BE' });
    const projectId = projRes.body.data.project._id;

    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'dev@taskflow.dev', role: 'member' });

    // Reject assigning to non-member
    const badAssign = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Task A', assignee: outsider.user._id });
    expect(badAssign.status).toBe(400);

    // Create two tasks
    const t1 = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Implement OAuth login',
        description: 'Add JWT middleware',
        priority: 'high',
        assignee: dev.user._id,
        dueDate: '2020-01-01',
      });
    expect(t1.status).toBe(201);
    expect(t1.body.data.task.key).toBe('BE-1');
    const taskId = t1.body.data.task._id;

    await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({ title: 'Write README', priority: 'low' });

    // Filter & search
    const filtered = await request(app)
      .get(`/api/v1/projects/${projectId}/tasks?priority=high&search=OAuth&overdue=true`)
      .set('Authorization', `Bearer ${dev.token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.tasks).toHaveLength(1);
    expect(filtered.body.data.tasks[0].key).toBe('BE-1');

    // Update title, description, priority, status, dueDate
    const updated = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({
        title: 'Implement JWT Auth',
        priority: 'urgent',
        status: 'in_progress',
        dueDate: '2027-01-15',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.task.priority).toBe('urgent');
    expect(updated.body.data.task.status).toBe('in_progress');

    // Move Kanban column to completed
    const moved = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskId}/move`)
      .set('Authorization', `Bearer ${dev.token}`)
      .send({ status: 'completed', position: 0 });
    expect(moved.status).toBe(200);
    expect(moved.body.data.task.status).toBe('completed');
    expect(moved.body.data.task.completedAt).toBeTruthy();

    // Member cannot delete task (maintainer/owner only)
    const memberDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${dev.token}`);
    expect(memberDelete.status).toBe(403);

    // Owner deletes task
    const ownerDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerDelete.status).toBe(200);
  });
});
