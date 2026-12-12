require('dotenv').config();
const Project = require('../models/project.model');
const { connectDB, disconnectDB } = require('../config/db');
const { reconcileKanbanProject } = require('../services/kanbanReconciliation.service');

async function main() {
  const apply = process.argv.includes('--apply');
  const processesStopped = process.argv.includes('--processes-stopped');
  const projectArgument = process.argv.find((arg) => arg.startsWith('--project='));

  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required to run Kanban reconciliation');
  }
  if (processesStopped && !apply) {
    throw new Error('--processes-stopped can only be used together with --apply');
  }

  await connectDB(process.env.MONGO_URI);
  try {
    const projectId = projectArgument?.slice('--project='.length);
    if (projectId) {
      const report = await reconcileKanbanProject(projectId, { apply, processesStopped });
      console.log(JSON.stringify(report));
      return;
    }

    const cursor = Project.find({})
      .select('_id')
      .sort({ _id: 1 })
      .cursor({ batchSize: 100 });
    for await (const project of cursor) {
      const report = await reconcileKanbanProject(project._id, { apply, processesStopped });
      console.log(JSON.stringify(report));
    }
  } finally {
    await disconnectDB();
  }
}

main().catch((error) => {
  console.error(`[Kanban reconciliation] ${error.message}`);
  process.exitCode = 1;
});
