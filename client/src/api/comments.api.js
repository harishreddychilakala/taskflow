import { apiClient } from './client';

export const commentsApi = {
  listTaskComments: async (projectId, taskId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/tasks/${taskId}/comments`, { params });
    return res.data;
  },
  createTaskComment: async (projectId, taskId, body) => {
    const res = await apiClient.post(`/projects/${projectId}/tasks/${taskId}/comments`, { body });
    return res.data.data;
  },
  listIssueComments: async (projectId, issueId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/issues/${issueId}/comments`, { params });
    return res.data;
  },
  createIssueComment: async (projectId, issueId, body) => {
    const res = await apiClient.post(`/projects/${projectId}/issues/${issueId}/comments`, { body });
    return res.data.data;
  },
  update: async (projectId, commentId, body) => {
    const res = await apiClient.patch(`/projects/${projectId}/comments/${commentId}`, { body });
    return res.data.data;
  },
  remove: async (projectId, commentId) => {
    await apiClient.delete(`/projects/${projectId}/comments/${commentId}`);
  },
};
