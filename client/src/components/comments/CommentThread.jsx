import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import { commentsApi } from '../../api/comments.api';
import { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../common/Avatar';
import { LoadingState } from '../common/LoadingState';
import { ErrorState } from '../common/ErrorState';

export function CommentThread({ projectId, targetType = 'task', targetId, myRole }) {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const canComment = ['owner', 'maintainer', 'member'].includes(myRole);
  const isLead = ['owner', 'maintainer'].includes(myRole);

  const loadComments = useCallback(async () => {
    if (!projectId || !targetId) return;
    setLoading(true);
    setError('');
    try {
      const res =
        targetType === 'issue'
          ? await commentsApi.listIssueComments(projectId, targetId)
          : await commentsApi.listTaskComments(projectId, targetId);
      setComments(res.data.comments || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load comments'));
    } finally {
      setLoading(false);
    }
  }, [projectId, targetType, targetId]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const res =
        targetType === 'issue'
          ? await commentsApi.createIssueComment(projectId, targetId, trimmed)
          : await commentsApi.createTaskComment(projectId, targetId, trimmed);
      setComments((prev) => [...prev, res.comment]);
      setBody('');
      showSuccess('Comment posted');
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to post comment'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId) => {
    const trimmed = editBody.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    try {
      const res = await commentsApi.update(projectId, commentId, trimmed);
      setComments((prev) => prev.map((c) => (c._id === commentId ? res.comment : c)));
      setEditingId(null);
      setEditBody('');
      showSuccess('Comment updated');
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to update comment'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId) => {
    try {
      await commentsApi.remove(projectId, commentId);
      setComments((prev) => prev.filter((c) => c._id !== commentId));
      showSuccess('Comment deleted');
    } catch (err) {
      showError(getApiErrorMessage(err, 'Failed to delete comment'));
    }
  };

  return (
    <div className="comment-section">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
        <MessageSquare size={15} color="#4f46e5" />
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
          Comments ({comments.length})
        </h3>
      </div>

      {loading ? (
        <LoadingState message="Loading comments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadComments} />
      ) : (
        <>
          {comments.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>
              No comments yet. Start the discussion below.
            </p>
          ) : (
            <div className="comment-list">
              {comments.map((comment) => {
                const isAuthor = comment.author?._id === user?._id;
                const canDelete = isAuthor || isLead;
                const isEditing = editingId === comment._id;

                return (
                  <div className="comment-item" key={comment._id}>
                    <div className="comment-header">
                      <div className="comment-author">
                        <Avatar
                          name={comment.author?.name}
                          color={comment.author?.avatarColor}
                          size={22}
                        />
                        <span>{comment.author?.name || 'Unknown'}</span>
                        <span className="comment-time">
                          {new Date(comment.createdAt).toLocaleString()}
                          {comment.isEdited && ' (edited)'}
                        </span>
                      </div>

                      {(isAuthor || canDelete) && !isEditing && (
                        <div style={{ display: 'flex', gap: 2 }}>
                          {isAuthor && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setEditingId(comment._id);
                                setEditBody(comment.body);
                              }}
                              aria-label="Edit comment"
                              style={{ padding: 3 }}
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDelete(comment._id)}
                              aria-label="Delete comment"
                              style={{ padding: 3 }}
                            >
                              <Trash2 size={12} color="#dc2626" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="form-stack" style={{ gap: 8 }}>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 60 }}
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                          aria-label="Edit comment body"
                        />
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={savingEdit || !editBody.trim()}
                            onClick={() => handleSaveEdit(comment._id)}
                          >
                            {savingEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="comment-body">{comment.body}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canComment ? (
            <form onSubmit={handleCreate} className="form-stack" style={{ gap: 8 }}>
              <label className="form-label" htmlFor={`new-comment-${targetId}`}>
                Add a comment
              </label>
              <textarea
                id={`new-comment-${targetId}`}
                className="textarea"
                style={{ minHeight: 68 }}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write an update, question, or review note..."
                maxLength={2000}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submitting || !body.trim()}
                >
                  <Send size={13} /> {submitting ? 'Posting...' : 'Post Comment'}
                </button>
              </div>
            </form>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
              Viewers have read-only access and cannot post comments.
            </p>
          )}
        </>
      )}
    </div>
  );
}
