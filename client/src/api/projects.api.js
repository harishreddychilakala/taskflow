import { apiClient } from './client';

export const projectsApi = {
  list: async (params = {}) => {
    const res = await apiClient.get('/projects', { params });
    return res.data;
  },
  getById: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}`);
    return res.data.data;
  },
  create: async (payload) => {
    const res = await apiClient.post('/projects', payload);
    return res.data.data;
  },
  update: async (projectId, payload) => {
    const res = await apiClient.patch(`/projects/${projectId}`, payload);
    return res.data.data;
  },
  remove: async (projectId) => {
    await apiClient.delete(`/projects/${projectId}`);
  },
  addMember: async (projectId, payload) => {
    const res = await apiClient.post(`/projects/${projectId}/members`, payload);
    return res.data.data;
  },
  updateMemberRole: async (projectId, userId, role) => {
    const res = await apiClient.patch(`/projects/${projectId}/members/${userId}`, { role });
    return res.data.data;
  },
  removeMember: async (projectId, userId) => {
    const res = await apiClient.delete(`/projects/${projectId}/members/${userId}`);
    return res.data.data;
  },
};
