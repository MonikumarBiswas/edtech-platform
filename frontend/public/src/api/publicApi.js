import apiClient, { cleanParams } from './apiClient';

export const publicApi = {
    getCourses: (params = {}) =>
        apiClient.get('/api/public/courses', { params: cleanParams(params), skipAuth: true }),
    getCourseDetails: (courseId) =>
        apiClient.get(`/api/public/courses/${courseId}`, { skipAuth: true }),
    getTeachers: (params = {}) =>
        apiClient.get('/api/public/teachers', { params: cleanParams(params), skipAuth: true }),
    getCategories: () =>
        apiClient.get('/api/public/categories', { skipAuth: true }),
    getStats: () =>
        apiClient.get('/api/public/stats', { skipAuth: true })
};
