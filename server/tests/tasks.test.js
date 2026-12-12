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

  it('keeps positions contiguous across edits, same-column and cross-column moves, and deletion', async () => {
    const owner = await registerUser('Board Owner', 'board-owner@taskflow.dev');
    const projectRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Board Ordering', key: 'BOARD' });
    const projectId = projectRes.body.data.project._id;

    async function createTask(title) {
      return request(app)
        .post(`/api/v1/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title });
    }

    async function getPositions(status) {
      const response = await request(app)
        .get(`/api/v1/projects/${projectId}/tasks?sortBy=position&order=asc`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(response.status).toBe(200);
      return response.body.data.tasks
        .filter((task) => task.status === status)
        .map((task) => task.position);
    }

    const first = await createTask('First ordered task');
    const second = await createTask('Second ordered task');
    const third = await createTask('Third ordered task');
    const firstId = first.body.data.task._id;
    const secondId = second.body.data.task._id;
    const thirdId = third.body.data.task._id;

    expect(await getPositions('todo')).toEqual([0, 1, 2]);

    const editSecond = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${secondId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress' });
    expect(editSecond.status).toBe(200);
    expect(await getPositions('todo')).toEqual([0, 1]);
    expect(await getPositions('in_progress')).toEqual([0]);

    const editThird = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${thirdId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress' });
    expect(editThird.status).toBe(200);
    expect(await getPositions('in_progress')).toEqual([0, 1]);

    const reorder = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${secondId}/move`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress', position: 1 });
    expect(reorder.status).toBe(200);
    const orderedProgressTasks = await request(app)
      .get(`/api/v1/projects/${projectId}/tasks?status=in_progress&sortBy=position&order=asc`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(orderedProgressTasks.body.data.tasks.map((task) => task._id)).toEqual([
      thirdId,
      secondId,
    ]);

    const crossColumnMove = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${secondId}/move`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'todo', position: 1 });
    expect(crossColumnMove.status).toBe(200);
    expect(await getPositions('in_progress')).toEqual([0]);
    expect(crossColumnMove.body.data.task.position).toBe(1);
    expect(await getPositions('todo')).toEqual([0, 1]);

    const removeFirst = await request(app)
      .delete(`/api/v1/projects/${projectId}/tasks/${firstId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(removeFirst.status).toBe(200);
    expect(await getPositions('todo')).toEqual([0]);

    const fourth = await createTask('Fourth ordered task');
    expect(fourth.status).toBe(201);
    expect(fourth.body.data.task.position).toBe(1);
    expect(await getPositions('todo')).toEqual([0, 1]);
  });

  it('serializes concurrent moves in a shared column and rejects invalid statuses', async () => {
    const owner = await registerUser('Concurrent Owner', 'concurrent-owner@taskflow.dev');
    const projectRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Concurrent Board', key: 'CONC' });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.data.project._id;

    async function createTask(title) {
      return request(app)
        .post(`/api/v1/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title });
    }

    async function positions(status) {
      const response = await request(app)
        .get(`/api/v1/projects/${projectId}/tasks?status=${status}&sortBy=position&order=asc`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(response.status).toBe(200);
      return response.body.data.tasks.map((task) => task.position);
    }

    const tasks = await Promise.all([
      createTask('Concurrent task one'),
      createTask('Concurrent task two'),
      createTask('Concurrent task three'),
    ]);
    const taskIds = tasks.map((response) => response.body.data.task._id);

    const transitions = await Promise.all(
      taskIds.slice(0, 2).map((taskId) =>
        request(app)
          .patch(`/api/v1/projects/${projectId}/tasks/${taskId}`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ status: 'in_progress' })
      )
    );
    expect(transitions.map((response) => response.status)).toEqual([200, 200]);
    expect(await positions('todo')).toEqual([0]);
    expect(await positions('in_progress')).toEqual([0, 1]);

    const invalidTransition = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskIds[2]}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'not-a-status' });
    expect(invalidTransition.status).toBe(400);

    const thirdTransition = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskIds[2]}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress' });
    expect(thirdTransition.status).toBe(200);
    expect(await positions('in_progress')).toEqual([0, 1, 2]);

    const reorders = await Promise.all(
      taskIds.slice(0, 2).map((taskId, index) =>
        request(app)
          .patch(`/api/v1/projects/${projectId}/tasks/${taskId}/move`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ status: 'in_progress', position: index })
      )
    );
    expect(reorders.map((response) => response.status)).toEqual([200, 200]);
    expect(await positions('in_progress')).toEqual([0, 1, 2]);

    const deletions = await Promise.all(
      taskIds.slice(0, 2).map((taskId) =>
        request(app)
          .delete(`/api/v1/projects/${projectId}/tasks/${taskId}`)
          .set('Authorization', `Bearer ${owner.token}`)
      )
    );
    expect(deletions.map((response) => response.status)).toEqual([200, 200]);
    expect(await positions('in_progress')).toEqual([0]);
  });
});
