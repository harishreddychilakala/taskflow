import { apiClient } from './client';

export const analyticsApi = {
  getOverview: async () => {
    const res = await apiClient.get('/analytics/overview');
    return res.data.data;
  },
  getProjectAnalytics: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}/analytics`);
    return res.data.data;
  },
};
