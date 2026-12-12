import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { projectsApi } from '../api/projects.api';
import { tasksApi } from '../api/tasks.api';
import { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { TaskDetailModal } from '../components/kanban/TaskDetailModal';
import { toInputDate } from '../utils/formatters';
import { validateTask } from '../utils/validation';

export function TasksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const { showSuccess, showError } = useToast();

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState('position');
  const [order, setOrder] = useState('asc');

  const [selectedTask, setSelectedTask] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('todo');
  const [priority, setPriority] = useState('medium');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await projectsApi.list({ status: 'active', limit: 100 });
      const list = res.data.projects || [];
      setProjects(list);
      if (list.length > 0 && (!selectedProjectId || !list.some((p) => p._id === selectedProjectId))) {
        setSearchParams({ projectId: list[0]._id }, { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load projects'));
    } finally {
      setProjectsLoading(false);
    }
  }, [selectedProjectId, setSearchParams]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const activeProject = useMemo(
    () => projects.find((p) => p._id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const canEdit = activeProject ? ['owner', 'maintainer', 'member'].includes(activeProject.myRole) : false;
  const canDelete = activeProject ? ['owner', 'maintainer'].includes(activeProject.myRole) : false;

  const loadTasks = useCallback(async () => {
    if (!selectedProjectId) return;
    setLoading(true);
    setError('');
    try {
      const res = await tasksApi.listByProject(selectedProjectId, {
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        assignee: assigneeFilter || undefined,
        overdue: overdueOnly ? 'true' : undefined,
        sortBy,
        order,
        limit: 100,
      });
      setTasks(res.data.tasks || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load tasks'));
    } finally {
      setLoading(false);
    }
  }, [
    selectedProjectId,
    debouncedSearch,
    statusFilter,
    priorityFilter,
    assigneeFilter,
    overdueOnly,
    sortBy,
    order,
  ]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setStatus('todo');
    setPriority('medium');
    setAssignee('');
    setDueDate('');
    setTagsInput('');
    setFieldErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setStatus(task.status);
    setPriority(task.priority);
    setAssignee(task.assignee?._id || '');
    setDueDate(toInputDate(task.dueDate));
    setTagsInput((task.tags || []).join(', '));
    setFieldErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    setFormError('');
    const errors = validateTask({ title });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      assignee: assignee || null,
      dueDate: dueDate || null,
      tags: parsedTags,
    };

    try {
      if (editingTask) {
        await tasksApi.update(selectedProjectId, editingTask._id, payload);
        showSuccess('Task updated');
      } else {
        await tasksApi.create(selectedProjectId, payload);
        showSuccess('Task created');
      }
      setModalOpen(false);
      await loadTasks();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to save task'));
    } finally {
      setSaving(false);
    }
  };

  const handleMoveTask = async (task, nextStatus, nextPosition) => {
    const previousTasks = tasks;
    setTasks((prev) =>
      prev.map((item) =>
        item._id === task._id
          ? { ...item, status: nextStatus, position: nextPosition }
          : item
      )
    );

    try {
      await tasksApi.move(selectedProjectId, task._id, {
        status: nextStatus,
        position: nextPosition,
      });
      showSuccess(`Moved ${task.key} to ${nextStatus.replace('_', ' ')}`);
      await loadTasks();
    } catch (err) {
      setTasks(previousTasks);
      showError(getApiErrorMessage(err, 'Failed to move task'));
    }
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task ${task.key} "${task.title}"?`)) return;
    try {
      await tasksApi.remove(selectedProjectId, task._id);
      showSuccess(`Deleted ${task.key}`);
      await loadTasks();
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete task'));
    }
  };

  if (projectsLoading) return <LoadingState message="Loading project boards..." />;

  if (projects.length === 0) {
    return (
      <EmptyState
        title="No active projects available"
        description="Create a project first before adding tasks to a Kanban board."
        action={
          <Link to="/projects" className="btn btn-primary btn-sm">
            Go to Projects
          </Link>
        }
      />
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-heading">Tasks &amp; Kanban Board</h2>
          <p className="page-subtitle">
            Click a task title to view details and comments, or drag cards across workflow stages.
          </p>
        </div>

        {canEdit && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={15} /> New Task
          </button>
        )}
      </div>

      <div className="toolbar">
        <select
          className="select"
          value={selectedProjectId}
          onChange={(e) => setSearchParams({ projectId: e.target.value })}
          aria-label="Select project"
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.key} – {p.name}
            </option>
          ))}
        </select>

        <input
          type="search"
          className="input search-input"
          placeholder="Search tasks by key or title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search tasks"
        />

        <select
          className="select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          <option value="todo">Todo</option>
          <option value="in_progress">In Progress</option>
          <option value="review">Review</option>
          <option value="completed">Completed</option>
        </select>

        <select
          className="select"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          aria-label="Filter by priority"
        >
          <option value="">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          className="select"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          aria-label="Filter by assignee"
        >
          <option value="">All Assignees</option>
          <option value="me">Assigned to Me</option>
          <option value="unassigned">Unassigned</option>
          {(activeProject?.members || []).map((m) => (
            <option key={m.user._id} value={m.user._id}>
              {m.user.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort tasks by"
        >
          <option value="position">Sort: Board Order</option>
          <option value="dueDate">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="updatedAt">Sort: Recently Updated</option>
          <option value="createdAt">Sort: Created Date</option>
        </select>

        <select
          className="select"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          aria-label="Sort direction"
          style={{ minWidth: 110 }}
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
          />
          Overdue only
        </label>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }} role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading Kanban board..." />
      ) : (
        <KanbanBoard
          tasks={tasks}
          canEdit={canEdit}
          canDelete={canDelete}
          onMoveTask={handleMoveTask}
          onEditTask={openEditModal}
          onDeleteTask={handleDeleteTask}
          onSelectTask={setSelectedTask}
        />
      )}

      <TaskDetailModal
        projectId={selectedProjectId}
        task={selectedTask}
        myRole={activeProject?.myRole}
        onClose={() => setSelectedTask(null)}
        onEdit={openEditModal}
      />

      <Modal
        isOpen={modalOpen}
        title={editingTask ? `Edit ${editingTask.key}` : 'Create New Task'}
        onClose={() => setModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleSaveTask} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="task-title">
              Title
            </label>
            <input
              id="task-title"
              type="text"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Implement auth refresh middleware"
              maxLength={160}
            />
            {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="task-description">
              Description
            </label>
            <textarea
              id="task-description"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria and implementation notes..."
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="task-status">
                Status
              </label>
              <select
                id="task-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="todo">Todo</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="task-priority">
                Priority
              </label>
              <select
                id="task-priority"
                className="select"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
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
              <label className="form-label" htmlFor="task-assignee">
                Assignee
              </label>
              <select
                id="task-assignee"
                className="select"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {(activeProject?.members || []).map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="task-due-date">
                Due Date
              </label>
              <input
                id="task-due-date"
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="task-tags">
              Tags (comma separated)
            </label>
            <input
              id="task-tags"
              type="text"
              className="input"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="backend, security"
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
