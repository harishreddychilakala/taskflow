import { apiClient } from './client';

export const issuesApi = {
  listAll: async (params = {}) => {
    const res = await apiClient.get('/issues', { params });
    return res.data;
  },
  listByProject: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/issues`, { params });
    return res.data;
  },
  getById: async (projectId, issueId) => {
    const res = await apiClient.get(`/projects/${projectId}/issues/${issueId}`);
    return res.data.data;
  },
  create: async (projectId, payload) => {
    const res = await apiClient.post(`/projects/${projectId}/issues`, payload);
    return res.data.data;
  },
  update: async (projectId, issueId, payload) => {
    const res = await apiClient.patch(`/projects/${projectId}/issues/${issueId}`, payload);
    return res.data.data;
  },
  remove: async (projectId, issueId) => {
    await apiClient.delete(`/projects/${projectId}/issues/${issueId}`);
  },
};
