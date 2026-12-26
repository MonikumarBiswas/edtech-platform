import apiClient from './apiClient';

export const courseApi = {
    createCourse: (formData) =>
        apiClient.post('/api/courses', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 120000
        }),
    updateCourse: (courseId, payload) =>
        apiClient.put(`/api/courses/${courseId}`, payload)
};
