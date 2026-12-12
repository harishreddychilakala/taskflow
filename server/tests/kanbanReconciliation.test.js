require('./setup');
const mongoose = require('mongoose');
const Project = require('../src/models/project.model');
const Task = require('../src/models/task.model');
const { STORE, installInMemoryModels, clearInMemoryModels } = require('./helpers/inMemoryModels');
const { reconcileKanbanProject } = require('../src/services/kanbanReconciliation.service');

describe('Kanban position reconciliation', () => {
  beforeAll(() => installInMemoryModels());
  afterEach(() => clearInMemoryModels());

  async function createProject(key) {
    return Project.create({
      name: `Reconcile ${key}`,
      key,
      owner: new mongoose.Types.ObjectId(),
      members: [],
    });
  }

  async function createTask(project, key, status, position) {
    return Task.create({
      project: project._id,
      key,
      title: key,
      status,
      position,
      reporter: new mongoose.Types.ObjectId(),
    });
  }

  it('reports anomalies in dry-run without modifying task positions', async () => {
    const project = await createProject('DRY');
    await createTask(project, 'DRY-1', 'todo', 3);
    await createTask(project, 'DRY-2', 'todo', 3);
    await createTask(project, 'DRY-3', 'todo', -1);
    await createTask(project, 'DRY-4', 'unexpected', 0);

    const before = STORE.Task.map((task) => ({ key: task.key, position: task.position }));
    const report = await reconcileKanbanProject(project._id);

    expect(report.dryRun).toBe(true);
    expect(report.changed).toBe(false);
    expect(report.positionIssues.todo.duplicatePositions).toEqual([3]);
    expect(report.positionIssues.todo.negativePositions).toEqual([-1]);
    expect(report.positionIssues.todo.missingPositions).toEqual([0, 1, 2]);
    expect(report.invalidStatuses).toEqual([
      expect.objectContaining({ key: 'DRY-4', status: 'unexpected' }),
    ]);
    expect(STORE.Task.map((task) => ({ key: task.key, position: task.position }))).toEqual(before);
  });

  it('repairs interrupted position writes idempotently and leaves invalid statuses unchanged', async () => {
    const project = await createProject('FIX');
    await createTask(project, 'FIX-1', 'todo', 10);
    await createTask(project, 'FIX-2', 'todo', 10);
    await createTask(project, 'FIX-3', 'todo', -4);
    await createTask(project, 'FIX-4', 'not-a-status', -10);

    const firstRepair = await reconcileKanbanProject(project._id, { apply: true });

    expect(firstRepair.changed).toBe(true);
    expect(firstRepair.needsRepair).toBe(false);
    expect(firstRepair.invalidStatuses).toHaveLength(1);
    const repairedTasks = STORE.Task.filter(
      (task) => task.project.toString() === project._id.toString()
    );
    expect(
      repairedTasks
        .filter((task) => task.status === 'todo')
        .map((task) => task.position)
        .sort((a, b) => a - b)
    ).toEqual([0, 1, 2]);
    expect(repairedTasks.find((task) => task.key === 'FIX-4').position).toBe(-10);

    const secondRepair = await reconcileKanbanProject(project._id, { apply: true });
    expect(secondRepair.changed).toBe(false);
    expect(secondRepair.needsRepair).toBe(false);
  });

  it('requires stopped standalone processes before clearing a stale lock and fences the old owner', async () => {
    const project = await createProject('STALE');
    await createTask(project, 'STALE-1', 'todo', 2);
    const staleExpiry = new Date(Date.now() - 60_000);
    await Project.updateOne(
      { _id: project._id },
      {
        $set: {
          'kanbanLock.owner': 'paused-owner',
          'kanbanLock.expiresAt': staleExpiry,
        },
      }
    );
    const initialFence = STORE.Project[0].kanbanFence;

    await expect(
      reconcileKanbanProject(project._id, { apply: true })
    ).rejects.toMatchObject({ code: 'KANBAN_LOCK_RECOVERY_REQUIRED' });
    expect(STORE.Project[0].kanbanLock.owner).toBe('paused-owner');

    const repaired = await reconcileKanbanProject(project._id, {
      apply: true,
      processesStopped: true,
    });
    expect(repaired.staleLock).toBeNull();
    expect(STORE.Project[0].kanbanFence).toBeGreaterThan(initialFence);
    expect(STORE.Project[0].kanbanLock.owner).toBeNull();
    expect(repaired.positionIssues.todo.missingPositions).toEqual([]);
  });
});
