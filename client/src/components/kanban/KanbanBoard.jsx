import { useState } from 'react';
import { Calendar, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '../common/Badge';
import { Avatar } from '../common/Avatar';
import {
  formatDate,
  isTaskOverdue,
  PRIORITY_VARIANT,
  TASK_STATUS_LABELS,
} from '../../utils/formatters';

const COLUMNS = [
  { key: 'todo', label: 'Todo' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'review', label: 'Review' },
  { key: 'completed', label: 'Completed' },
];

export function KanbanBoard({
  tasks,
  canEdit,
  canDelete,
  onMoveTask,
  onEditTask,
  onDeleteTask,
  onSelectTask,
}) {
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const grouped = {
    todo: [],
    in_progress: [],
    review: [],
    completed: [],
  };

  for (const task of tasks) {
    if (grouped[task.status]) {
      grouped[task.status].push(task);
    }
  }

  for (const colKey of Object.keys(grouped)) {
    grouped[colKey].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }

  const handleDrop = (targetStatus) => {
    setDragOverCol(null);
    if (!canEdit || !draggedTaskId) return;
    const task = tasks.find((t) => t._id === draggedTaskId);
    setDraggedTaskId(null);
    if (!task || task.status === targetStatus) return;

    const targetIndex = grouped[targetStatus]?.length || 0;
    onMoveTask(task, targetStatus, targetIndex);
  };

  return (
    <div className="kanban-board">
      {COLUMNS.map((col) => {
        const colTasks = grouped[col.key] || [];
        return (
          <section
            key={col.key}
            className={`kanban-column ${dragOverCol === col.key ? 'drag-over' : ''}`}
            aria-label={`${col.label} column`}
            onDragOver={(e) => {
              if (!canEdit) return;
              e.preventDefault();
              setDragOverCol(col.key);
            }}
            onDragLeave={() => {
              if (dragOverCol === col.key) setDragOverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleDrop(col.key);
            }}
          >
            <div className="kanban-col-header">
              <div className="kanban-col-title">
                <span>{col.label}</span>
                <span className="kanban-count">{colTasks.length}</span>
              </div>
            </div>

            {colTasks.length === 0 ? (
              <div
                style={{
                  border: '1px dashed var(--border-strong)',
                  borderRadius: 6,
                  padding: '20px 12px',
                  textAlign: 'center',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                }}
              >
                No tasks in {col.label}
              </div>
            ) : (
              colTasks.map((task) => {
                const overdue = isTaskOverdue(task);
                return (
                  <article
                    key={task._id}
                    className="task-card"
                    draggable={canEdit}
                    onDragStart={() => setDraggedTaskId(task._id)}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDragOverCol(null);
                    }}
                  >
                    <div className="task-card-top">
                      <span className="task-key">{task.key}</span>
                      <Badge variant={PRIORITY_VARIANT[task.priority] || 'neutral'}>
                        {task.priority}
                      </Badge>
                    </div>

                    {onSelectTask ? (
                      <button
                        type="button"
                        className="task-title clickable-title"
                        onClick={() => onSelectTask(task)}
                      >
                        {task.title}
                      </button>
                    ) : (
                      <h4 className="task-title">{task.title}</h4>
                    )}

                    {task.tags?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {task.tags.map((tag) => (
                          <Badge key={tag} variant="neutral">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="task-meta">
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11,
                          color: overdue ? 'var(--danger)' : 'var(--text-muted)',
                          fontWeight: overdue ? 600 : 400,
                        }}
                      >
                        <Calendar size={12} />
                        {formatDate(task.dueDate)}
                      </span>

                      {task.assignee ? (
                        <Avatar
                          name={task.assignee.name}
                          color={task.assignee.avatarColor}
                          size={24}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Unassigned</span>
                      )}
                    </div>

                    {(canEdit || canDelete) && (
                      <div className="task-actions">
                        {canEdit ? (
                          <select
                            className="task-status-select"
                            aria-label={`Move ${task.key} status`}
                            value={task.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value;
                              const nextPos = grouped[nextStatus]?.length || 0;
                              onMoveTask(task, nextStatus, nextPos);
                            }}
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.key} value={c.key}>
                                {TASK_STATUS_LABELS[c.key]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span />
                        )}

                        <div style={{ display: 'flex', gap: 2 }}>
                          {canEdit && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => onEditTask(task)}
                              aria-label={`Edit ${task.key}`}
                              style={{ padding: 4 }}
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => onDeleteTask(task)}
                              aria-label={`Delete ${task.key}`}
                              style={{ padding: 4 }}
                            >
                              <Trash2 size={13} color="#dc2626" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        );
      })}
    </div>
  );
}
