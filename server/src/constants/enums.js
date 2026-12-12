const PROJECT_ROLES = ['owner', 'maintainer', 'member', 'viewer'];

const PROJECT_STATUSES = ['active', 'archived'];

const TASK_STATUSES = ['todo', 'in_progress', 'review', 'completed'];

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const PRIORITY_WEIGHT = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};

const ISSUE_TYPES = ['bug', 'blocker', 'enhancement', 'security'];

const ISSUE_SEVERITIES = ['low', 'medium', 'high', 'critical'];

const ISSUE_STATUSES = ['open', 'investigating', 'resolved', 'closed'];

module.exports = {
  PROJECT_ROLES,
  PROJECT_STATUSES,
  TASK_STATUSES,
  TASK_PRIORITIES,
  PRIORITY_WEIGHT,
  ISSUE_TYPES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
};
