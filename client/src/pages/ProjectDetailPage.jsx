import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { projectsApi } from '../api/projects.api';
import { analyticsApi } from '../api/analytics.api';
import { tasksApi } from '../api/tasks.api';
import { issuesApi } from '../api/issues.api';
import { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { Badge } from '../components/common/Badge';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { TaskDetailModal } from '../components/kanban/TaskDetailModal';
import { ProjectMembersModal } from '../components/projects/ProjectMembersModal';
import { Modal } from '../components/common/Modal';
import {
  formatDate,
  ISSUE_STATUS_VARIANT,
  SEVERITY_VARIANT,
  toInputDate,
} from '../utils/formatters';
import { validateTask } from '../utils/validation';

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [project, setProject] = useState(null);
  const [myRole, setMyRole] = useState('viewer');
  const [analytics, setAnalytics] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [issues, setIssues] = useState([]);
  const [activeTab, setActiveTab] = useState('board');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedTask, setSelectedTask] = useState(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskStatus, setTaskStatus] = useState('todo');
  const [taskPriority, setTaskPriority] = useState('medium');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskErrors, setTaskErrors] = useState({});
  const [savingTask, setSavingTask] = useState(false);

  const loadProjectData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projData, analyticsData, tasksRes, issuesRes] = await Promise.all([
        projectsApi.getById(projectId),
        analyticsApi.getProjectAnalytics(projectId),
        tasksApi.listByProject(projectId, { limit: 100 }),
        issuesApi.listByProject(projectId, { limit: 50 }),
      ]);
      setProject(projData.project);
      setMyRole(projData.myRole || 'viewer');
      setAnalytics(analyticsData);
      setTasks(tasksRes.data.tasks || []);
      setIssues(issuesRes.data.issues || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load project details'));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProjectData();
  }, [loadProjectData]);

  const canEdit = ['owner', 'maintainer', 'member'].includes(myRole);
  const canDeleteTask = ['owner', 'maintainer'].includes(myRole);
  const isOwner = myRole === 'owner';

  const openCreateTask = () => {
    setEditingTask(null);
    setTaskTitle('');
    setTaskDesc('');
    setTaskStatus('todo');
    setTaskPriority('medium');
    setTaskAssignee('');
    setTaskDueDate('');
    setTaskErrors({});
    setTaskModalOpen(true);
  };

  const openEditTask = (task) => {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskDesc(task.description || '');
    setTaskStatus(task.status);
    setTaskPriority(task.priority);
    setTaskAssignee(task.assignee?._id || '');
    setTaskDueDate(toInputDate(task.dueDate));
    setTaskErrors({});
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    const fieldErrors = validateTask({ title: taskTitle });
    if (Object.keys(fieldErrors).length > 0) {
      setTaskErrors(fieldErrors);
      return;
    }

    setSavingTask(true);
    const payload = {
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      status: taskStatus,
      priority: taskPriority,
      assignee: taskAssignee || null,
      dueDate: taskDueDate || null,
    };

    try {
      if (editingTask) {
        await tasksApi.update(projectId, editingTask._id, payload);
        showSuccess('Task updated');
      } else {
        await tasksApi.create(projectId, payload);
        showSuccess('Task created');
      }
      setTaskModalOpen(false);
      await loadProjectData();
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to save task'));
    } finally {
      setSavingTask(false);
    }
  };

  const handleMoveTask = async (task, nextStatus, nextPos) => {
    const prev = tasks;
    setTasks((list) =>
      list.map((t) => (t._id === task._id ? { ...t, status: nextStatus, position: nextPos } : t))
    );
    try {
      await tasksApi.move(projectId, task._id, { status: nextStatus, position: nextPos });
      showSuccess(`Moved ${task.key} to ${nextStatus.replace('_', ' ')}`);
      await loadProjectData();
    } catch (err) {
      setTasks(prev);
      showError(getApiErrorMessage(err, 'Failed to move task'));
    }
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task ${task.key}?`)) return;
    try {
      await tasksApi.remove(projectId, task._id);
      showSuccess(`Deleted ${task.key}`);
      await loadProjectData();
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete task'));
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm(`Delete "${project?.name}" and all its tasks and issues?`)) return;
    try {
      await projectsApi.remove(projectId);
      showSuccess('Project deleted');
      navigate('/projects');
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete project'));
    }
  };

  if (loading) return <LoadingState message="Loading project workspace..." />;
  if (error) return <ErrorState message={error} onRetry={loadProjectData} />;
  if (!project) return <ErrorState title="Project not found" />;

  const taskStats = analytics?.tasks || { total: 0, overdue: 0, completionRate: 0 };
  const issueStats = analytics?.issues || { total: 0, byStatus: {} };
  const openIssues = (issueStats.byStatus?.open || 0) + (issueStats.byStatus?.investigating || 0);

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link to="/projects" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} /> Back to Projects
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="task-key">{project.key}</span>
            <Badge variant={project.status === 'active' ? 'success' : 'neutral'}>
              {project.status}
            </Badge>
            <Badge variant="primary">{myRole}</Badge>
          </div>
          <h2 className="page-heading">{project.name}</h2>
          <p className="page-subtitle">{project.description || 'No description provided.'}</p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setMembersOpen(true)}>
            <Users size={15} /> Members ({project.members?.length || 0})
          </button>
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={openCreateTask}>
              <Plus size={15} /> New Task
            </button>
          )}
          {isOwner && (
            <button type="button" className="btn btn-danger" onClick={handleDeleteProject}>
              <Trash2 size={15} /> Delete
            </button>
          )}
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-header">Total Tasks</div>
          <div className="kpi-value">{taskStats.total}</div>
          <div className="kpi-foot">{taskStats.completionRate}% completed</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-header">Overdue Tasks</div>
          <div className="kpi-value">{taskStats.overdue}</div>
          <div className="kpi-foot">Past deadline</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-header">Open Issues</div>
          <div className="kpi-value">{openIssues}</div>
          <div className="kpi-foot">{issueStats.total} total reported</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-header">Team Size</div>
          <div className="kpi-value">{project.members?.length || 0}</div>
          <div className="kpi-foot">Active collaborators</div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'board'}
          className={`tab-btn ${activeTab === 'board' ? 'active' : ''}`}
          onClick={() => setActiveTab('board')}
        >
          Kanban Board ({tasks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'issues'}
          className={`tab-btn ${activeTab === 'issues' ? 'active' : ''}`}
          onClick={() => setActiveTab('issues')}
        >
          Issues ({issues.length})
        </button>
      </div>

      {activeTab === 'board' ? (
        <KanbanBoard
          tasks={tasks}
          canEdit={canEdit}
          canDelete={canDeleteTask}
          onMoveTask={handleMoveTask}
          onEditTask={openEditTask}
          onDeleteTask={handleDeleteTask}
          onSelectTask={setSelectedTask}
        />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No issues reported for this project"
          description="Track bugs, blockers, and enhancements on the Issues page."
          action={
            <Link to={`/issues?projectId=${projectId}`} className="btn btn-primary btn-sm">
              Go to Issue Tracker
            </Link>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Title</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Reported</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <tr key={issue._id}>
                  <td className="task-key">{issue.key}</td>
                  <td style={{ fontWeight: 600 }}>{issue.title}</td>
                  <td>
                    <Badge variant={SEVERITY_VARIANT[issue.severity] || 'neutral'}>
                      {issue.severity}
                    </Badge>
                  </td>
                  <td>
                    <Badge variant={ISSUE_STATUS_VARIANT[issue.status] || 'neutral'}>
                      {issue.status}
                    </Badge>
                  </td>
                  <td>{formatDate(issue.createdAt)}</td>
                  <td>
                    <Link to={`/issues?projectId=${projectId}`} className="btn btn-ghost btn-sm">
                      <Pencil size={13} /> Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TaskDetailModal
        projectId={projectId}
        task={selectedTask}
        myRole={myRole}
        onClose={() => setSelectedTask(null)}
        onEdit={openEditTask}
      />

      <ProjectMembersModal
        project={membersOpen ? project : null}
        currentUserId={user?._id}
        myRole={myRole}
        onClose={() => setMembersOpen(false)}
        onUpdated={(updated) => {
          setProject(updated);
          showSuccess('Team members updated');
        }}
      />

      <Modal
        isOpen={taskModalOpen}
        title={editingTask ? `Edit ${editingTask.key}` : 'Create New Task'}
        onClose={() => setTaskModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleSaveTask} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="pd-task-title">
              Title
            </label>
            <input
              id="pd-task-title"
              type="text"
              className="input"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Implement password reset flow"
            />
            {taskErrors.title && <span className="field-error">{taskErrors.title}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="pd-task-desc">
              Description
            </label>
            <textarea
              id="pd-task-desc"
              className="textarea"
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pd-task-status">
                Status
              </label>
              <select
                id="pd-task-status"
                className="select"
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value)}
              >
                <option value="todo">Todo</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pd-task-priority">
                Priority
              </label>
              <select
                id="pd-task-priority"
                className="select"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pd-task-assignee">
                Assignee
              </label>
              <select
                id="pd-task-assignee"
                className="select"
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {(project.members || []).map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pd-task-due">
                Due Date
              </label>
              <input
                id="pd-task-due"
                type="date"
                className="input"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setTaskModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingTask}>
              {savingTask ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
