const mongoose = require('mongoose');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');

function mapCountPairs(rows = [], keys = []) {
  const result = {};
  for (const key of keys) result[key] = 0;
  for (const row of rows) {
    if (row._id) result[row._id] = row.count;
  }
  return result;
}

async function getUserOverview(userId) {
  const activeProjects = await Project.find({
    'members.user': userId,
    status: 'active',
  })
    .select('_id')
    .lean();

  const projectIds = activeProjects.map((p) => p._id);
  const now = new Date();
  const threeDaysOut = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  const [taskAgg, openIssuesCount, totalAccessibleTasks, totalAccessibleOpenIssues] =
    await Promise.all([
      Task.aggregate([
        {
          $match: {
            project: { $in: projectIds },
            assignee: new mongoose.Types.ObjectId(userId),
          },
        },
        {
          $facet: {
            byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            overdue: [
              {
                $match: {
                  status: { $ne: 'completed' },
                  dueDate: { $ne: null, $lt: now },
                },
              },
              { $count: 'count' },
            ],
            dueSoon: [
              {
                $match: {
                  status: { $ne: 'completed' },
                  dueDate: { $gte: now, $lte: threeDaysOut },
                },
              },
              { $count: 'count' },
            ],
            total: [{ $count: 'count' }],
          },
        },
      ]),
      Issue.countDocuments({
        project: { $in: projectIds },
        assignee: userId,
        status: { $in: ['open', 'investigating'] },
      }),
      Task.countDocuments({ project: { $in: projectIds } }),
      Issue.countDocuments({
        project: { $in: projectIds },
        status: { $in: ['open', 'investigating'] },
      }),
    ]);

  const facet = taskAgg[0] || {};
  const byStatus = mapCountPairs(facet.byStatus, [
    'todo',
    'in_progress',
    'review',
    'completed',
  ]);

  return {
    activeProjectsCount: projectIds.length,
    totalAccessibleTasks,
    totalAccessibleOpenIssues,
    myAssignedTasks: {
      total: facet.total?.[0]?.count || 0,
      overdueCount: facet.overdue?.[0]?.count || 0,
      dueSoonCount: facet.dueSoon?.[0]?.count || 0,
      byStatus,
    },
    myAssignedIssuesOpen: openIssuesCount,
  };
}

async function getProjectAnalytics(projectId) {
  const projectObjectId = new mongoose.Types.ObjectId(projectId);
  const now = new Date();

  const [taskAgg, issueAgg] = await Promise.all([
    Task.aggregate([
      { $match: { project: projectObjectId } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          overdue: [
            {
              $match: {
                status: { $ne: 'completed' },
                dueDate: { $ne: null, $lt: now },
              },
            },
            { $count: 'count' },
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
        },
      },
    ]),
    Issue.aggregate([
      { $match: { project: projectObjectId } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          bySeverity: [{ $group: { _id: '$severity', count: { $sum: 1 } } }],
        },
      },
    ]),
  ]);

  const tFacet = taskAgg[0] || {};
  const iFacet = issueAgg[0] || {};

  const totalTasks = tFacet.total?.[0]?.count || 0;
  const byStatus = mapCountPairs(tFacet.byStatus, [
    'todo',
    'in_progress',
    'review',
    'completed',
  ]);

  return {
    tasks: {
      total: totalTasks,
      overdue: tFacet.overdue?.[0]?.count || 0,
      completionRate: totalTasks > 0 ? Number(((byStatus.completed / totalTasks) * 100).toFixed(1)) : 0,
      byStatus,
      byPriority: mapCountPairs(tFacet.byPriority, ['low', 'medium', 'high', 'urgent']),
    },
    issues: {
      total: iFacet.total?.[0]?.count || 0,
      byStatus: mapCountPairs(iFacet.byStatus, ['open', 'investigating', 'resolved', 'closed']),
      bySeverity: mapCountPairs(iFacet.bySeverity, ['low', 'medium', 'high', 'critical']),
    },
  };
}

module.exports = {
  getUserOverview,
  getProjectAnalytics,
};
