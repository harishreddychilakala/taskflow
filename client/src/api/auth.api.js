import { apiClient } from './client';

export const authApi = {
  register: async (payload) => {
    const res = await apiClient.post('/auth/register', payload);
    return res.data.data;
  },
  login: async (payload) => {
    const res = await apiClient.post('/auth/login', payload);
    return res.data.data;
  },
  refresh: async () => {
    const res = await apiClient.post('/auth/refresh');
    return res.data.data;
  },
  logout: async () => {
    await apiClient.post('/auth/logout');
  },
  me: async () => {
    const res = await apiClient.get('/auth/me');
    return res.data.data;
  },
};
