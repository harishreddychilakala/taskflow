import { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { projectsApi } from '../../api/projects.api';
import { getApiErrorMessage } from '../../api/client';
import { Modal } from '../common/Modal';
import { Avatar } from '../common/Avatar';
import { Badge } from '../common/Badge';

export function ProjectMembersModal({ project, currentUserId, myRole, onClose, onUpdated }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!project) return null;

  const canInvite = ['owner', 'maintainer'].includes(myRole);
  const isOwner = myRole === 'owner';

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await projectsApi.addMember(project._id, {
        email: email.trim(),
        role,
      });
      setEmail('');
      onUpdated(data.project);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to add member'));
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    setError('');
    try {
      const data = await projectsApi.updateMemberRole(project._id, userId, newRole);
      onUpdated(data.project);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update role'));
    }
  };

  const handleRemove = async (userId) => {
    setError('');
    try {
      const data = await projectsApi.removeMember(project._id, userId);
      onUpdated(data.project);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to remove member'));
    }
  };

  return (
    <Modal isOpen={Boolean(project)} title={`${project.name} – Team Members`} onClose={onClose}>
      <div className="form-stack">
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {canInvite && (
          <form onSubmit={handleAddMember} className="form-stack" style={{ paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="invite-email">
                  User Email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="invite-role">
                  Role
                </label>
                <select
                  id="invite-role"
                  className="select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {isOwner && <option value="maintainer">Maintainer</option>}
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              <UserPlus size={14} /> {busy ? 'Adding...' : 'Add Member'}
            </button>
          </form>
        )}

        <div className="form-stack">
          {(project.members || []).map((member) => {
            const memberUser = member.user || {};
            const memberId = memberUser._id || memberUser;
            const isSelf = memberId === currentUserId;
            return (
              <div
                key={memberId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Avatar name={memberUser.name} color={memberUser.avatarColor} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {memberUser.name} {isSelf && <span style={{ color: 'var(--text-muted)' }}>(You)</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{memberUser.email}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isOwner ? (
                    <select
                      className="task-status-select"
                      aria-label={`Role for ${memberUser.name}`}
                      value={member.role}
                      onChange={(e) => handleRoleChange(memberId, e.target.value)}
                    >
                      <option value="owner">owner</option>
                      <option value="maintainer">maintainer</option>
                      <option value="member">member</option>
                      <option value="viewer">viewer</option>
                    </select>
                  ) : (
                    <Badge variant="neutral">{member.role}</Badge>
                  )}

                  {(isOwner || isSelf) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleRemove(memberId)}
                      aria-label={`Remove ${memberUser.name}`}
                      title={isSelf ? 'Leave project' : 'Remove member'}
                    >
                      <Trash2 size={14} color="#dc2626" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
