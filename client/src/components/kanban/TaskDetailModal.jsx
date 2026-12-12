import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { tasksApi } from '../../api/tasks.api';
import { getApiErrorMessage } from '../../api/client';
import { Modal } from '../common/Modal';
import { Badge } from '../common/Badge';
import { Avatar } from '../common/Avatar';
import { LoadingState } from '../common/LoadingState';
import { ErrorState } from '../common/ErrorState';
import { CommentThread } from '../comments/CommentThread';
import {
  formatDate,
  ISSUE_STATUS_VARIANT,
  PRIORITY_VARIANT,
  TASK_STATUS_LABELS,
} from '../../utils/formatters';

export function TaskDetailModal({ projectId, task, myRole, onClose, onEdit }) {
  const [detail, setDetail] = useState(null);
  const [linkedIssues, setLinkedIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canEdit = ['owner', 'maintainer', 'member'].includes(myRole);

  useEffect(() => {
    if (!task || !projectId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await tasksApi.getById(projectId, task._id);
        if (active) {
          setDetail(res.task);
          setLinkedIssues(res.linkedIssues || []);
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Failed to load task details'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [projectId, task]);

  if (!task) return null;

  const displayTask = detail || task;

  return (
    <Modal isOpen={Boolean(task)} title={`${displayTask.key} – ${displayTask.title}`} onClose={onClose}>
      {loading ? (
        <LoadingState message="Loading task details..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Badge variant={displayTask.status === 'completed' ? 'success' : 'primary'}>
                {TASK_STATUS_LABELS[displayTask.status] || displayTask.status}
              </Badge>
              <Badge variant={PRIORITY_VARIANT[displayTask.priority] || 'neutral'}>
                {displayTask.priority} priority
              </Badge>
            </div>

            {canEdit && onEdit && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onClose();
                  onEdit(displayTask);
                }}
              >
                <Pencil size={13} /> Edit Task
              </button>
            )}
          </div>

          <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 13 }}>
            {displayTask.description || 'No description provided.'}
          </p>

          <div className="detail-meta-grid">
            <div>
              <div className="detail-meta-label">Assignee</div>
              {displayTask.assignee ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <Avatar
                    name={displayTask.assignee.name}
                    color={displayTask.assignee.avatarColor}
                    size={22}
                  />
                  <span>{displayTask.assignee.name}</span>
                </div>
              ) : (
                <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Unassigned</span>
              )}
            </div>

            <div>
              <div className="detail-meta-label">Due Date</div>
              <div style={{ fontSize: 13 }}>{formatDate(displayTask.dueDate)}</div>
            </div>

            <div>
              <div className="detail-meta-label">Reporter</div>
              <div style={{ fontSize: 13 }}>{displayTask.reporter?.name || '—'}</div>
            </div>

            <div>
              <div className="detail-meta-label">Tags</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {displayTask.tags?.length
                  ? displayTask.tags.map((t) => (
                      <Badge key={t} variant="neutral">
                        {t}
                      </Badge>
                    ))
                  : <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>None</span>}
              </div>
            </div>
          </div>

          {linkedIssues.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="detail-meta-label" style={{ marginBottom: 6 }}>
                Linked Issues ({linkedIssues.length})
              </div>
              <div className="form-stack" style={{ gap: 6 }}>
                {linkedIssues.map((iss) => (
                  <div
                    key={iss._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  >
                    <span>
                      <span className="task-key" style={{ marginRight: 6 }}>
                        {iss.key}
                      </span>
                      {iss.title}
                    </span>
                    <Badge variant={ISSUE_STATUS_VARIANT[iss.status] || 'neutral'}>
                      {iss.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          <CommentThread
            projectId={projectId}
            targetType="task"
            targetId={displayTask._id}
            myRole={myRole}
          />
        </div>
      )}
    </Modal>
  );
}
