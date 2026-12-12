import { apiClient } from './client';

export const usersApi = {
  getProfile: async () => {
    const res = await apiClient.get('/users/me');
    return res.data.data;
  },
  updateProfile: async (payload) => {
    const res = await apiClient.patch('/users/me', payload);
    return res.data.data;
  },
  list: async (params = {}) => {
    const res = await apiClient.get('/users', { params });
    return res.data;
  },
};
