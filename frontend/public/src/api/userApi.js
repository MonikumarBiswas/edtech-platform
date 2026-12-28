import apiClient from './apiClient';

export const userApi = {
    getProfile: () => apiClient.get('/api/users/profile'),
    updateProfile: (payload) => apiClient.put('/api/users/profile', payload),
    uploadProfilePicture: (file) => {
        const formData = new FormData();
        formData.append('avatar', file);
        return apiClient.post('/api/users/profile/picture', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    changePassword: (payload) => apiClient.put('/api/users/change-password', payload)
};
