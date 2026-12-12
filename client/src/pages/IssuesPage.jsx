import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { projectsApi } from '../api/projects.api';
import { issuesApi } from '../api/issues.api';
import { tasksApi } from '../api/tasks.api';
import { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { CommentThread } from '../components/comments/CommentThread';
import {
  formatDate,
  ISSUE_STATUS_VARIANT,
  SEVERITY_VARIANT,
} from '../utils/formatters';
import { validateIssue } from '../utils/validation';

export function IssuesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const projectFilter = searchParams.get('projectId') || '';
  const { showSuccess, showError } = useToast();

  const [projects, setProjects] = useState([]);
  const [issues, setIssues] = useState([]);
  const [projectTasks, setProjectTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState(null);
  const [formProjectId, setFormProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('bug');
  const [severity, setSeverity] = useState('medium');
  const [status, setStatus] = useState('open');
  const [linkedTask, setLinkedTask] = useState('');
  const [assignee, setAssignee] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      const res = await projectsApi.list({ status: 'active', limit: 100 });
      setProjects(res.data.projects || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load projects'));
    }
  }, []);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
        sortBy,
        order,
        limit: 50,
      };
      const res = projectFilter
        ? await issuesApi.listByProject(projectFilter, params)
        : await issuesApi.listAll(params);
      setIssues(res.data.issues || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load issues'));
    } finally {
      setLoading(false);
    }
  }, [projectFilter, debouncedSearch, statusFilter, severityFilter, sortBy, order]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  useEffect(() => {
    let active = true;
    async function loadFormTasks() {
      if (!formProjectId) {
        setProjectTasks([]);
        return;
      }
      try {
        const res = await tasksApi.listByProject(formProjectId, { limit: 100 });
        if (active) setProjectTasks(res.data.tasks || []);
      } catch {
        if (active) setProjectTasks([]);
      }
    }
    loadFormTasks();
    return () => {
      active = false;
    };
  }, [formProjectId]);

  const editableProjects = useMemo(
    () => projects.filter((p) => ['owner', 'maintainer', 'member'].includes(p.myRole)),
    [projects]
  );

  const formProject = useMemo(
    () => projects.find((p) => p._id === formProjectId) || null,
    [projects, formProjectId]
  );

  const getProjectRole = (projId) => {
    const found = projects.find((p) => p._id === projId);
    return found?.myRole || 'viewer';
  };

  const openCreateModal = () => {
    const defaultProjId =
      (projectFilter && editableProjects.some((p) => p._id === projectFilter) && projectFilter) ||
      editableProjects[0]?._id ||
      '';
    setEditingIssue(null);
    setFormProjectId(defaultProjId);
    setTitle('');
    setDescription('');
    setType('bug');
    setSeverity('medium');
    setStatus('open');
    setLinkedTask('');
    setAssignee('');
    setResolutionNotes('');
    setFieldErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (issue) => {
    const projId = issue.project?._id || issue.project;
    setEditingIssue(issue);
    setFormProjectId(projId);
    setTitle(issue.title);
    setDescription(issue.description || '');
    setType(issue.type);
    setSeverity(issue.severity);
    setStatus(issue.status);
    setLinkedTask(issue.linkedTask?._id || '');
    setAssignee(issue.assignee?._id || '');
    setResolutionNotes(issue.resolutionNotes || '');
    setFieldErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveIssue = async (e) => {
    e.preventDefault();
    if (!formProjectId) return;
    setFormError('');
    const errors = validateIssue({
      title,
      description,
      status,
      resolutionNotes,
      isEditing: Boolean(editingIssue),
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (editingIssue) {
        await issuesApi.update(formProjectId, editingIssue._id, {
          title: title.trim(),
          description: description.trim(),
          type,
          severity,
          status,
          linkedTask: linkedTask || null,
          assignee: assignee || null,
          resolutionNotes: resolutionNotes.trim(),
        });
        showSuccess(`Updated ${editingIssue.key}`);
      } else {
        await issuesApi.create(formProjectId, {
          title: title.trim(),
          description: description.trim(),
          type,
          severity,
          linkedTask: linkedTask || null,
          assignee: assignee || null,
        });
        showSuccess('Issue reported');
      }
      setModalOpen(false);
      await loadIssues();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to save issue'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIssue = async (issue) => {
    const projId = issue.project?._id || issue.project;
    if (!window.confirm(`Delete issue ${issue.key} "${issue.title}"?`)) return;
    try {
      await issuesApi.remove(projId, issue._id);
      showSuccess(`Deleted ${issue.key}`);
      await loadIssues();
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete issue'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-heading">Issue Tracker</h2>
          <p className="page-subtitle">
            Report bugs and blockers, link them to tasks, and document resolution notes.
          </p>
        </div>

        {editableProjects.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={15} /> Report Issue
          </button>
        )}
      </div>

      <div className="toolbar">
        <select
          className="select"
          value={projectFilter}
          onChange={(e) => {
            const val = e.target.value;
            setSearchParams(val ? { projectId: val } : {});
          }}
          aria-label="Filter by project"
        >
          <option value="">All Accessible Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.key} – {p.name}
            </option>
          ))}
        </select>

        <input
          type="search"
          className="input search-input"
          placeholder="Search issues by key or title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search issues"
        />

        <select
          className="select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by issue status"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="investigating">Investigating</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>

        <select
          className="select"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          className="select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort issues by"
        >
          <option value="createdAt">Sort: Reported Date</option>
          <option value="updatedAt">Sort: Last Updated</option>
          <option value="severity">Sort: Severity</option>
        </select>

        <select
          className="select"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          aria-label="Sort direction"
          style={{ minWidth: 110 }}
        >
          <option value="desc">Newest / Desc</option>
          <option value="asc">Oldest / Asc</option>
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading issues..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadIssues} />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No issues found"
          description={
            projects.length === 0
              ? 'Create a project first before reporting issues.'
              : 'No issues match your current filters.'
          }
          action={
            projects.length === 0 ? (
              <Link to="/projects" className="btn btn-primary btn-sm">
                Create Project
              </Link>
            ) : editableProjects.length > 0 ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
                <Plus size={14} /> Report Issue
              </button>
            ) : null
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Issue</th>
                <th>Type</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Linked Task</th>
                <th>Reported</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => {
                const projId = issue.project?._id || issue.project;
                const role = getProjectRole(projId);
                const canEdit = ['owner', 'maintainer', 'member'].includes(role);
                const canDelete = ['owner', 'maintainer'].includes(role);

                return (
                  <tr key={issue._id}>
                    <td className="task-key">{issue.key}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{issue.title}</div>
                      {issue.resolutionNotes && (
                        <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 2 }}>
                          Resolution: {issue.resolutionNotes}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge variant="neutral">{issue.type}</Badge>
                    </td>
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
                    <td>
                      {issue.linkedTask ? (
                        <Link
                          to={`/tasks?projectId=${projId}`}
                          className="task-key"
                          style={{ color: 'var(--primary)' }}
                        >
                          {issue.linkedTask.key}
                        </Link>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{formatDate(issue.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openEditModal(issue)}
                            aria-label={`Update ${issue.key}`}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteIssue(issue)}
                            aria-label={`Delete ${issue.key}`}
                          >
                            <Trash2 size={14} color="#dc2626" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        title={editingIssue ? `Update ${editingIssue.key}` : 'Report New Issue'}
        onClose={() => setModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleSaveIssue} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          {!editingIssue && (
            <div className="form-group">
              <label className="form-label" htmlFor="issue-project">
                Project
              </label>
              <select
                id="issue-project"
                className="select"
                value={formProjectId}
                onChange={(e) => {
                  setFormProjectId(e.target.value);
                  setLinkedTask('');
                  setAssignee('');
                }}
              >
                {editableProjects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.key} – {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="issue-title">
              Title
            </label>
            <input
              id="issue-title"
              type="text"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary of the bug or blocker"
              maxLength={160}
            />
            {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="issue-description">
              Description &amp; Steps to Reproduce
            </label>
            <textarea
              id="issue-description"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Expected behavior vs actual behavior..."
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="issue-type">
                Type
              </label>
              <select
                id="issue-type"
                className="select"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="bug">Bug</option>
                <option value="blocker">Blocker</option>
                <option value="enhancement">Enhancement</option>
                <option value="security">Security</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="issue-severity">
                Severity
              </label>
              <select
                id="issue-severity"
                className="select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="issue-assignee">
                Assignee
              </label>
              <select
                id="issue-assignee"
                className="select"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {(formProject?.members || []).map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="issue-linked-task">
                Linked Task (optional)
              </label>
              <select
                id="issue-linked-task"
                className="select"
                value={linkedTask}
                onChange={(e) => setLinkedTask(e.target.value)}
              >
                <option value="">None</option>
                {projectTasks.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.key} – {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editingIssue && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="issue-status">
                  Status
                </label>
                <select
                  id="issue-status"
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="open">Open</option>
                  <option value="investigating">Investigating</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="issue-resolution">
                  Resolution Notes {['resolved', 'closed'].includes(status) && '(required)'}
                </label>
                <textarea
                  id="issue-resolution"
                  className="textarea"
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Describe root cause and fix..."
                />
                {fieldErrors.resolutionNotes && (
                  <span className="field-error">{fieldErrors.resolutionNotes}</span>
                )}
              </div>
            </>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingIssue ? 'Update Issue' : 'Submit Issue'}
            </button>
          </div>
        </form>

        {editingIssue && (
          <CommentThread
            projectId={formProjectId}
            targetType="issue"
            targetId={editingIssue._id}
            myRole={getProjectRole(formProjectId)}
          />
        )}
      </Modal>
    </div>
  );
}
