import { apiClient } from './client';

export const tasksApi = {
  listAll: async (params = {}) => {
    const res = await apiClient.get('/tasks', { params });
    return res.data;
  },
  listByProject: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/tasks`, { params });
    return res.data;
  },
  getById: async (projectId, taskId) => {
    const res = await apiClient.get(`/projects/${projectId}/tasks/${taskId}`);
    return res.data.data;
  },
  create: async (projectId, payload) => {
    const res = await apiClient.post(`/projects/${projectId}/tasks`, payload);
    return res.data.data;
  },
  update: async (projectId, taskId, payload) => {
    const res = await apiClient.patch(`/projects/${projectId}/tasks/${taskId}`, payload);
    return res.data.data;
  },
  move: async (projectId, taskId, payload) => {
    const res = await apiClient.patch(`/projects/${projectId}/tasks/${taskId}/move`, payload);
    return res.data.data;
  },
  remove: async (projectId, taskId) => {
    await apiClient.delete(`/projects/${projectId}/tasks/${taskId}`);
  },
};
