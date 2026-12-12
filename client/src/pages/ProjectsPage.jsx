import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderPlus, Pencil, Trash2, Users } from 'lucide-react';
import { projectsApi } from '../api/projects.api';
import { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { ProjectMembersModal } from '../components/projects/ProjectMembersModal';
import { validateProject } from '../utils/validation';

export function ProjectsPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [projects, setProjects] = useState([]);
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [membersProject, setMembersProject] = useState(null);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await projectsApi.list({
        status: statusFilter,
        search: debouncedSearch || undefined,
      });
      setProjects(res.data.projects || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load projects'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const openCreateModal = () => {
    setEditingProject(null);
    setName('');
    setKey('');
    setDescription('');
    setStatus('active');
    setFieldErrors({});
    setFormError('');
    setFormModalOpen(true);
  };

  const openEditModal = (project) => {
    setEditingProject(project);
    setName(project.name);
    setKey(project.key);
    setDescription(project.description || '');
    setStatus(project.status);
    setFieldErrors({});
    setFormError('');
    setFormModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const errors = validateProject({ name, key, isEditing: Boolean(editingProject) });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (editingProject) {
        await projectsApi.update(editingProject._id, {
          name: name.trim(),
          description: description.trim(),
          status,
        });
        showSuccess('Project updated');
      } else {
        await projectsApi.create({
          name: name.trim(),
          key: key.trim().toUpperCase(),
          description: description.trim(),
        });
        showSuccess('Project created');
      }
      setFormModalOpen(false);
      await fetchProjects();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to save project'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project) => {
    if (!window.confirm(`Delete project "${project.name}" and all its tasks and issues?`)) {
      return;
    }
    try {
      await projectsApi.remove(project._id);
      showSuccess(`Deleted project "${project.name}"`);
      await fetchProjects();
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete project'));
    }
  };

  const handleMembersUpdated = (updatedProject) => {
    setMembersProject((prev) =>
      prev
        ? {
            ...updatedProject,
            myRole: prev.myRole,
            memberCount: updatedProject.members?.length || 0,
          }
        : null
    );
    showSuccess('Team members updated');
    fetchProjects();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-heading">Projects</h2>
          <p className="page-subtitle">
            Organize initiatives, manage team permissions, and jump directly to project workspaces.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <FolderPlus size={15} /> New Project
        </button>
      </div>

      <div className="toolbar">
        <input
          type="search"
          className="input search-input"
          placeholder="Search projects by name or key..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search projects"
        />
        <select
          className="select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter projects by status"
        >
          <option value="active">Active Projects</option>
          <option value="archived">Archived Projects</option>
          <option value="all">All Projects</option>
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading projects..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchProjects} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects match your filter"
          description="Create a new project to start organizing tasks and tracking issues."
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              <FolderPlus size={14} /> Create Project
            </button>
          }
        />
      ) : (
        <div className="projects-grid">
          {projects.map((project) => {
            const canEdit = ['owner', 'maintainer'].includes(project.myRole);
            const isOwner = project.myRole === 'owner';

            return (
              <article
                className="card"
                key={project._id}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <span className="task-key">{project.key}</span>
                    <h3 style={{ margin: '2px 0 0', fontSize: 16 }}>
                      <Link to={`/projects/${project._id}`} className="clickable-title">
                        {project.name}
                      </Link>
                    </h3>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Badge variant={project.status === 'active' ? 'success' : 'neutral'}>
                      {project.status}
                    </Badge>
                    <Badge variant="primary">{project.myRole}</Badge>
                  </div>
                </div>

                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13, flex: 1 }}>
                  {project.description || 'No description provided.'}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 10,
                    borderTop: '1px solid var(--border)',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Link to={`/projects/${project._id}`} className="btn btn-primary btn-sm">
                      Open
                    </Link>
                    <Link to={`/tasks?projectId=${project._id}`} className="btn btn-secondary btn-sm">
                      Board
                    </Link>
                    <Link to={`/issues?projectId=${project._id}`} className="btn btn-secondary btn-sm">
                      Issues
                    </Link>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setMembersProject(project)}
                      title="Manage members"
                    >
                      <Users size={14} /> {project.memberCount}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openEditModal(project)}
                        aria-label={`Edit ${project.name}`}
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDelete(project)}
                        aria-label={`Delete ${project.name}`}
                      >
                        <Trash2 size={14} color="#dc2626" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={formModalOpen}
        title={editingProject ? 'Edit Project' : 'Create New Project'}
        onClose={() => setFormModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="project-name">
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Core Platform"
              maxLength={100}
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </div>

          {!editingProject && (
            <div className="form-group">
              <label className="form-label" htmlFor="project-key">
                Project Key (2–8 uppercase chars)
              </label>
              <input
                id="project-key"
                type="text"
                className="input"
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                placeholder="CORE"
                maxLength={8}
              />
              {fieldErrors.key && <span className="field-error">{fieldErrors.key}</span>}
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="project-description">
              Description
            </label>
            <textarea
              id="project-description"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Goals, scope, and repository context..."
              maxLength={1000}
            />
          </div>

          {editingProject && (
            <div className="form-group">
              <label className="form-label" htmlFor="project-status">
                Status
              </label>
              <select
                id="project-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setFormModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      <ProjectMembersModal
        project={membersProject}
        currentUserId={user?._id}
        myRole={membersProject?.myRole}
        onClose={() => setMembersProject(null)}
        onUpdated={handleMembersUpdated}
      />
    </div>
  );
}
