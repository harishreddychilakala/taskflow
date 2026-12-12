export function formatDate(dateString) {
  if (!dateString) return 'No due date';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function toInputDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function isTaskOverdue(task) {
  if (!task?.dueDate || task.status === 'completed') return false;
  return new Date(task.dueDate) < new Date();
}

export function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';
}

export const TASK_STATUS_LABELS = {
  todo: 'Todo',
  in_progress: 'In Progress',
  review: 'Review',
  completed: 'Completed',
};

export const PRIORITY_VARIANT = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

export const SEVERITY_VARIANT = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};

export const ISSUE_STATUS_VARIANT = {
  open: 'danger',
  investigating: 'warning',
  resolved: 'success',
  closed: 'neutral',
};
