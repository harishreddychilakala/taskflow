import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderKanban,
  ArrowRight,
} from 'lucide-react';
import { analyticsApi } from '../api/analytics.api';
import { projectsApi } from '../api/projects.api';
import { tasksApi } from '../api/tasks.api';
import { getApiErrorMessage } from '../api/client';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { Badge } from '../components/common/Badge';
import {
  formatDate,
  isTaskOverdue,
  PRIORITY_VARIANT,
  TASK_STATUS_LABELS,
} from '../utils/formatters';

export function DashboardPage() {
  const [overview, setOverview] = useState(null);
  const [projects, setProjects] = useState([]);
  const [recentTasks, setRecentTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewData, projectsRes, tasksRes] = await Promise.all([
        analyticsApi.getOverview(),
        projectsApi.list({ status: 'active', limit: 5 }),
        tasksApi.listAll({ sortBy: 'updatedAt', order: 'desc', limit: 6 }),
      ]);
      setOverview(overviewData);
      setProjects(projectsRes.data.projects || []);
      setRecentTasks(tasksRes.data.tasks || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard overview'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <LoadingState message="Loading workspace metrics..." />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  const myTasks = overview?.myAssignedTasks || { total: 0, overdueCount: 0, dueSoonCount: 0, byStatus: {} };
  const byStatus = myTasks.byStatus || {};
  const totalStatusCount = Math.max(1, myTasks.total);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-heading">Workspace Overview</h2>
          <p className="page-subtitle">
            Real-time snapshot across your projects, assigned tasks, and open issues.
          </p>
        </div>
        <Link to="/projects" className="btn btn-primary">
          Manage Projects <ArrowRight size={15} />
        </Link>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-header">
            <span>Active Projects</span>
            <FolderKanban size={16} color="#4f46e5" />
          </div>
          <div className="kpi-value">{overview?.activeProjectsCount ?? 0}</div>
          <div className="kpi-foot">{overview?.totalAccessibleTasks ?? 0} total tasks tracked</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <span>My Assigned Tasks</span>
            <CheckCircle2 size={16} color="#059669" />
          </div>
          <div className="kpi-value">{myTasks.total}</div>
          <div className="kpi-foot">{byStatus.completed || 0} completed</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <span>Overdue Tasks</span>
            <Clock size={16} color="#d97706" />
          </div>
          <div className="kpi-value">{myTasks.overdueCount}</div>
          <div className="kpi-foot">{myTasks.dueSoonCount} due within 3 days</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <span>Open Issues</span>
            <AlertCircle size={16} color="#dc2626" />
          </div>
          <div className="kpi-value">{overview?.totalAccessibleOpenIssues ?? 0}</div>
          <div className="kpi-foot">{overview?.myAssignedIssuesOpen ?? 0} assigned to you</div>
        </div>
      </div>

      <div className="two-col-grid">
        <section className="card">
          <div className="page-header" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>My Tasks by Kanban Stage</h3>
            <Link to="/tasks" className="btn btn-ghost btn-sm">
              Open Board
            </Link>
          </div>
          {myTasks.total === 0 ? (
            <EmptyState
              title="No assigned tasks yet"
              description="Assign tasks to yourself inside any project board to track stage progress here."
            />
          ) : (
            <div>
              {['todo', 'in_progress', 'review', 'completed'].map((statusKey) => {
                const count = byStatus[statusKey] || 0;
                const pct = Math.round((count / totalStatusCount) * 100);
                return (
                  <div className="progress-row" key={statusKey}>
                    <div className="progress-label">
                      <span>{TASK_STATUS_LABELS[statusKey]}</span>
                      <span>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card">
          <div className="page-header" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Active Projects</h3>
            <Link to="/projects" className="btn btn-ghost btn-sm">
              View All
            </Link>
          </div>
          {projects.length === 0 ? (
            <EmptyState
              title="No active projects"
              description="Create your first project to organize tasks and team members."
              action={
                <Link to="/projects" className="btn btn-primary btn-sm">
                  Create Project
                </Link>
              }
            />
          ) : (
            <div className="form-stack">
              {projects.map((project) => (
                <Link
                  key={project._id}
                  to={`/projects/${project._id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      <span className="task-key" style={{ marginRight: 8 }}>
                        {project.key}
                      </span>
                      {project.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {project.memberCount} member{project.memberCount === 1 ? '' : 's'}
                    </div>
                  </div>
                  <Badge variant="primary">{project.myRole}</Badge>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="page-header" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Recently Updated Tasks</h3>
          <Link to="/tasks" className="btn btn-ghost btn-sm">
            Go to Tasks
          </Link>
        </div>

        {recentTasks.length === 0 ? (
          <EmptyState
            title="No tasks yet"
            description="Create a project and add your first Kanban task."
          />
        ) : (
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {recentTasks.map((task) => (
                  <tr key={task._id}>
                    <td className="task-key">{task.key}</td>
                    <td style={{ fontWeight: 500 }}>
                      <Link to={`/tasks?projectId=${task.project?._id || task.project}`}>
                        {task.title}
                      </Link>
                    </td>
                    <td>
                      <Badge variant={task.status === 'completed' ? 'success' : 'neutral'}>
                        {TASK_STATUS_LABELS[task.status] || task.status}
                      </Badge>
                    </td>
                    <td>
                      <Badge variant={PRIORITY_VARIANT[task.priority] || 'neutral'}>
                        {task.priority}
                      </Badge>
                    </td>
                    <td style={{ color: isTaskOverdue(task) ? 'var(--danger)' : 'var(--text-secondary)' }}>
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
