require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { installInMemoryModels, clearInMemoryModels } = require('./helpers/inMemoryModels');

describe('Complete User Journey (Backend API)', () => {
  beforeAll(() => {
    installInMemoryModels();
  });

  afterEach(() => {
    clearInMemoryModels();
  });

  it('executes registration -> project creation -> member invite -> task assignment -> Kanban move -> comment -> issue report & resolution', async () => {
    // 1. Register lead & teammate
    const leadReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Lead User',
      email: 'lead@taskflow.dev',
      password: 'Password123',
    });
    expect(leadReg.status).toBe(201);
    const leadToken = leadReg.body.data.accessToken;

    const devReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dev User',
      email: 'dev@taskflow.dev',
      password: 'Password123',
    });
    expect(devReg.status).toBe(201);
    const devToken = devReg.body.data.accessToken;
    const devId = devReg.body.data.user._id;

    // 2. Create project & add teammate
    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${leadToken}`)
      .send({ name: 'TaskFlow E2E', key: 'E2E', description: 'End-to-end validation' });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.project._id;

    const memberRes = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${leadToken}`)
      .send({ email: 'dev@taskflow.dev', role: 'member' });
    expect(memberRes.status).toBe(201);

    // 3. Create and assign task
    const taskRes = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${leadToken}`)
      .send({
        title: 'Wire frontend comments',
        priority: 'high',
        assignee: devId,
        dueDate: '2026-12-30',
      });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.data.task._id;

    // 4. Developer updates Kanban status & adds comment
    const moveRes = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskId}/move`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'in_progress', position: 0 });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.task.status).toBe('in_progress');

    const commentRes = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ body: 'Started working on comment thread UI' });
    expect(commentRes.status).toBe(201);

    // 5. Developer reports linked issue & resolves it
    const issueRes = await request(app)
      .post(`/api/v1/projects/${projectId}/issues`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({
        title: 'Comment modal overflow',
        description: 'Scroll inside modal body on small screens',
        type: 'bug',
        severity: 'medium',
        linkedTask: taskId,
        assignee: devId,
      });
    expect(issueRes.status).toBe(201);
    const issueId = issueRes.body.data.issue._id;

    const resolveRes = await request(app)
      .patch(`/api/v1/projects/${projectId}/issues/${issueId}`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({
        status: 'resolved',
        resolutionNotes: 'Set max-height 90vh with overflow-y auto on modal-panel',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.issue.status).toBe('resolved');

    // 6. Complete the task
    const completeRes = await request(app)
      .patch(`/api/v1/projects/${projectId}/tasks/${taskId}/move`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ status: 'completed', position: 0 });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.task.completedAt).toBeTruthy();
  });
});
