jest.mock('../src/config/db', () => ({
  ...jest.requireActual('../src/config/db'),
  supportsTransactions: jest.fn(() => false),
}));

const mongoose = require('mongoose');
const Project = require('../src/models/project.model');
const {
  acquireKanbanLock,
  assertKanbanLock,
  releaseKanbanLock,
  renewKanbanLock,
  runWithKanbanLock,
} = require('../src/services/kanbanLock.service');
const { isTransactionSupported, supportsTransactions } = require('../src/config/db');

describe('Kanban lock and topology primitives', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    supportsTransactions.mockReturnValue(false);
  });

  it('detects standalone, replica-set, and sharded MongoDB topologies', () => {
    expect(isTransactionSupported({ maxWireVersion: 21 })).toBe(false);
    expect(isTransactionSupported({ setName: 'rs0' })).toBe(true);
    expect(isTransactionSupported({ msg: 'isdbgrid' })).toBe(true);
    expect(isTransactionSupported(null)).toBe(false);
  });

  it('increments the fencing token atomically on lock acquisition', async () => {
    const instant = new Date('2026-01-01T00:00:00.000Z');
    const project = {
      kanbanFence: 8,
      kanbanLock: { owner: 'worker-a', expiresAt: new Date(instant.getTime() + 5000) },
    };
    const findOneAndUpdate = jest.spyOn(Project, 'findOneAndUpdate').mockImplementation(
      async (_filter, update) => {
        expect(update.$inc.kanbanFence).toBe(1);
        project.kanbanFence += update.$inc.kanbanFence;
        Object.assign(project.kanbanLock, {
          owner: update.$set['kanbanLock.owner'],
          expiresAt: update.$set['kanbanLock.expiresAt'],
        });
        return project;
      }
    );

    const lock = await acquireKanbanLock('project-1', {
      owner: 'worker-a',
      transactionsSupported: false,
      now: () => instant,
    });

    expect(lock.fence).toBe(9);
    expect(lock.owner).toBe('worker-a');
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not steal an expired standalone lock', async () => {
    const instant = new Date('2026-01-01T00:00:00.000Z');
    jest.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(null);
    jest.spyOn(Project, 'findById').mockReturnValue({
      select: async () => ({
        kanbanFence: 4,
        kanbanLock: { owner: 'paused-worker', expiresAt: new Date(instant.getTime() - 1) },
      }),
    });

    await expect(
      acquireKanbanLock('project-1', {
        owner: 'new-worker',
        transactionsSupported: false,
        now: () => instant,
      })
    ).rejects.toMatchObject({ code: 'KANBAN_LOCK_RECOVERY_REQUIRED', statusCode: 409 });
  });

  it('returns a conflict after bounded lock acquisition retries', async () => {
    const instant = new Date('2026-01-01T00:00:00.000Z');
    const findOneAndUpdate = jest.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(null);
    jest.spyOn(Project, 'findById').mockReturnValue({
      select: async () => ({
        kanbanFence: 4,
        kanbanLock: { owner: 'busy-worker', expiresAt: new Date(instant.getTime() + 5000) },
      }),
    });
    const wait = jest.fn().mockResolvedValue();

    await expect(
      acquireKanbanLock('project-1', {
        owner: 'new-worker',
        transactionsSupported: false,
        maxAttempts: 2,
        now: () => instant,
        wait,
      })
    ).rejects.toMatchObject({ code: 'KANBAN_LOCK_BUSY', statusCode: 409 });

    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(wait).toHaveBeenCalledWith(10);
  });

  it('renews and releases only the matching owner and fencing token', async () => {
    const lock = { projectId: 'project-1', owner: 'worker-a', fence: 9 };
    const updateOne = jest.spyOn(Project, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    const findOne = jest.spyOn(Project, 'findOne').mockReturnValue({
      session() {
        return this;
      },
      select: async () => ({ _id: 'project-1' }),
    });

    await renewKanbanLock(lock);
    await assertKanbanLock(lock);
    expect(await releaseKanbanLock(lock)).toBe(true);

    expect(updateOne).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ kanbanFence: 9, 'kanbanLock.owner': 'worker-a' }),
      expect.objectContaining({ $set: expect.objectContaining({ 'kanbanLock.expiresAt': expect.any(Date) }) })
    );
    expect(updateOne).toHaveBeenNthCalledWith(
      2,
      { _id: 'project-1', kanbanFence: 9, 'kanbanLock.owner': 'worker-a' },
      expect.objectContaining({
        $set: { 'kanbanLock.owner': null, 'kanbanLock.expiresAt': null },
      })
    );
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'project-1', kanbanFence: 9, 'kanbanLock.owner': 'worker-a' })
    );
  });

  it('prevents an expired holder from asserting or releasing after a fenced takeover', async () => {
    const instant = new Date('2026-01-01T00:00:00.000Z');
    const project = {
      _id: 'project-1',
      kanbanFence: 4,
      kanbanLock: { owner: 'expired-worker', expiresAt: new Date(instant.getTime() - 1) },
    };
    const oldLock = { projectId: project._id, owner: 'expired-worker', fence: 4 };

    jest.spyOn(Project, 'findOneAndUpdate').mockImplementation(async (_filter, update) => {
      project.kanbanFence += update.$inc.kanbanFence;
      project.kanbanLock = {
        owner: update.$set['kanbanLock.owner'],
        expiresAt: update.$set['kanbanLock.expiresAt'],
      };
      return project;
    });
    const findOne = jest.spyOn(Project, 'findOne').mockReturnValue({
      session() {
        return this;
      },
      select: async () => null,
    });
    const updateOne = jest.spyOn(Project, 'updateOne').mockResolvedValue({ modifiedCount: 0 });

    const newLock = await acquireKanbanLock(project._id, {
      owner: 'new-worker',
      transactionsSupported: true,
      now: () => instant,
    });

    await expect(assertKanbanLock(oldLock, { now: () => instant })).rejects.toMatchObject({
      code: 'KANBAN_LOCK_LOST',
      statusCode: 409,
    });
    expect(await releaseKanbanLock(oldLock)).toBe(false);
    expect(newLock.fence).toBe(5);
    expect(project.kanbanLock.owner).toBe('new-worker');
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({ kanbanFence: oldLock.fence, 'kanbanLock.owner': oldLock.owner })
    );
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ kanbanFence: oldLock.fence, 'kanbanLock.owner': oldLock.owner }),
      expect.any(Object)
    );
  });

  it('uses a MongoDB session when topology detection enables transactions', async () => {
    supportsTransactions.mockReturnValue(true);
    const instant = new Date();
    const session = {
      withTransaction: jest.fn(async (operation) => operation()),
      endSession: jest.fn(),
    };
    const project = {
      kanbanFence: 10,
      kanbanLock: { owner: 'transaction-worker', expiresAt: new Date(instant.getTime() + 30_000) },
    };
    const startSession = jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
    const acquire = jest.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(project);
    const updateOne = jest.spyOn(Project, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    const findOneQuery = {
      session: jest.fn().mockReturnThis(),
      select: jest.fn().mockResolvedValue({ _id: 'project-1' }),
    };
    const findOne = jest.spyOn(Project, 'findOne').mockReturnValue(findOneQuery);

    await expect(
      runWithKanbanLock('project-1', async ({ session: operationSession, verifyLock }) => {
        expect(operationSession).toBe(session);
        await verifyLock();
        return 'committed';
      })
    ).resolves.toBe('committed');

    expect(startSession).toHaveBeenCalledTimes(1);
    expect(session.withTransaction).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ 'kanbanLock.owner': expect.any(String), kanbanFence: 10 }),
      { $inc: { kanbanRevision: 1 } },
      { session }
    );
    expect(findOneQuery.session).toHaveBeenCalledWith(session);
    expect(session.endSession).toHaveBeenCalledTimes(1);
    expect(acquire).toHaveBeenCalledTimes(1);
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('propagates a failed transaction and still ends the session and releases its lock', async () => {
    supportsTransactions.mockReturnValue(true);
    const session = {
      withTransaction: jest.fn(async (operation) => {
        try {
          await operation();
        } catch (error) {
          throw error;
        }
      }),
      endSession: jest.fn(),
    };
    const project = {
      kanbanFence: 2,
      kanbanLock: { owner: 'transaction-worker', expiresAt: new Date(Date.now() + 30_000) },
    };
    const updateOne = jest.spyOn(Project, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    jest.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(project);
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
    const failure = new Error('simulated interrupted write');

    await expect(
      runWithKanbanLock('project-1', async () => {
        throw failure;
      })
    ).rejects.toBe(failure);

    expect(session.withTransaction).toHaveBeenCalledTimes(1);
    expect(session.endSession).toHaveBeenCalledTimes(1);
    const owner = updateOne.mock.calls[0][0]['kanbanLock.owner'];
    expect(updateOne).toHaveBeenLastCalledWith(
      { _id: 'project-1', kanbanFence: 2, 'kanbanLock.owner': owner },
      { $set: { 'kanbanLock.owner': null, 'kanbanLock.expiresAt': null } }
    );
  });
});
