import apiClient from './apiClient';

export const userApi = {
    getProfile: () => apiClient.get('/api/users/profile'),
    updateProfile: (payload) => apiClient.put('/api/users/profile', payload),
    changePassword: (payload) => apiClient.put('/api/users/change-password', payload)
};
