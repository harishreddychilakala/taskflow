const crypto = require('crypto');
const mongoose = require('mongoose');
const Project = require('../models/project.model');
const AppError = require('../utils/AppError');
const { supportsTransactions } = require('../config/db');

const LOCK_LEASE_MS = 30_000;
const MAX_ACQUIRE_ATTEMPTS = 5;

function lockFilter(projectId, owner, fence) {
  return {
    _id: projectId,
    kanbanFence: fence,
    'kanbanLock.owner': owner,
  };
}

async function acquireKanbanLock(projectId, options = {}) {
  const {
    owner = crypto.randomUUID(),
    leaseMs = LOCK_LEASE_MS,
    maxAttempts = MAX_ACQUIRE_ATTEMPTS,
    transactionsSupported = supportsTransactions(),
    now = () => new Date(),
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = options;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const instant = now();
    const availableLock = [
      { 'kanbanLock.owner': null },
      { 'kanbanLock.owner': { $exists: false } },
    ];

    if (transactionsSupported) {
      availableLock.push({ 'kanbanLock.expiresAt': { $lte: instant } });
    }

    const project = await Project.findOneAndUpdate(
      { _id: projectId, $or: availableLock },
      {
        $inc: { kanbanFence: 1 },
        $set: {
          'kanbanLock.owner': owner,
          'kanbanLock.expiresAt': new Date(instant.getTime() + leaseMs),
        },
      },
      { new: true }
    );

    if (project) {
      return {
        projectId,
        owner,
        fence: project.kanbanFence,
        expiresAt: project.kanbanLock.expiresAt,
      };
    }

    const current = await Project.findById(projectId).select(
      'kanbanFence kanbanLock.owner kanbanLock.expiresAt'
    );
    if (!current) {
      throw new AppError('Project not found', 404, 'NOT_FOUND');
    }

    const lockExpired =
      current.kanbanLock?.owner && current.kanbanLock.expiresAt <= instant;
    if (lockExpired && !transactionsSupported) {
      throw new AppError(
        'Kanban lock is stale; stop all application processes and run Kanban reconciliation before clearing it',
        409,
        'KANBAN_LOCK_RECOVERY_REQUIRED'
      );
    }

    if (attempt + 1 < maxAttempts) {
      await wait(10 * (attempt + 1));
    }
  }

  throw new AppError(
    'Kanban operations are busy; retry the request',
    409,
    'KANBAN_LOCK_BUSY'
  );
}

async function renewKanbanLock(lock, options = {}) {
  const leaseMs = options.leaseMs || LOCK_LEASE_MS;
  const now = options.now || (() => new Date());
  const result = await Project.updateOne(
    {
      ...lockFilter(lock.projectId, lock.owner, lock.fence),
      'kanbanLock.expiresAt': { $gt: now() },
    },
    {
      $set: {
        'kanbanLock.expiresAt': new Date(now().getTime() + leaseMs),
      },
    }
  );

  if (!result.modifiedCount) {
    throw new AppError('Kanban lock ownership was lost', 409, 'KANBAN_LOCK_LOST');
  }
}

async function assertKanbanLock(lock, options = {}) {
  const now = options.now || (() => new Date());
  const project = await Project.findOne({
    ...lockFilter(lock.projectId, lock.owner, lock.fence),
    'kanbanLock.expiresAt': { $gt: now() },
  })
    .session(options.session || null)
    .select('_id');

  if (!project) {
    throw new AppError('Kanban lock ownership was lost', 409, 'KANBAN_LOCK_LOST');
  }
}

async function fenceKanbanOperation(lock, options = {}) {
  const now = options.now || (() => new Date());
  const result = await Project.updateOne(
    {
      ...lockFilter(lock.projectId, lock.owner, lock.fence),
      'kanbanLock.expiresAt': { $gt: now() },
    },
    { $inc: { kanbanRevision: 1 } },
    { session: options.session }
  );

  if (!result.modifiedCount) {
    throw new AppError('Kanban lock ownership was lost', 409, 'KANBAN_LOCK_LOST');
  }
}

async function releaseKanbanLock(lock) {
  const result = await Project.updateOne(lockFilter(lock.projectId, lock.owner, lock.fence), {
    $set: {
      'kanbanLock.owner': null,
      'kanbanLock.expiresAt': null,
    },
  });

  return result.modifiedCount === 1;
}

async function runWithKanbanLock(projectId, operation) {
  const lock = await acquireKanbanLock(projectId);
  let session;

  try {
    if (supportsTransactions()) {
      session = await mongoose.startSession();
      let result;
      await session.withTransaction(async () => {
        await fenceKanbanOperation(lock, { session });
        result = await operation({
          lock,
          session,
          verifyLock: () => assertKanbanLock(lock, { session }),
        });
      });
      return result;
    }

    const verifyLock = async () => {
      await renewKanbanLock(lock);
      await assertKanbanLock(lock);
    };
    await verifyLock();
    return await operation({ lock, session: null, verifyLock });
  } finally {
    try {
      if (session) await session.endSession();
    } finally {
      await releaseKanbanLock(lock);
    }
  }
}

module.exports = {
  LOCK_LEASE_MS,
  acquireKanbanLock,
  assertKanbanLock,
  fenceKanbanOperation,
  renewKanbanLock,
  releaseKanbanLock,
  runWithKanbanLock,
};
