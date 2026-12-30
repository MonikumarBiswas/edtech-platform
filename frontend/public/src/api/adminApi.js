import apiClient, { cleanParams } from './apiClient';

export const adminApi = {
    getCourses: (params = {}) =>
        apiClient.get('/api/admin/courses', { params: cleanParams(params) }),
    updateCourseStatus: (courseId, status) =>
        apiClient.patch(`/api/admin/courses/${courseId}/status`, { status }),
    getStudents: (params = {}) =>
        apiClient.get('/api/admin/students', { params: cleanParams(params) }),
    getTeachers: (params = {}) =>
        apiClient.get('/api/admin/teachers', { params: cleanParams(params) }),
    createTeacher: (payload) =>
        apiClient.post('/api/admin/teachers', payload),
    deleteTeacher: (teacherId) =>
        apiClient.delete(`/api/admin/teachers/${teacherId}`),
    createAdmin: (payload) =>
        apiClient.post('/api/admin/admins', payload),
    updateUserAccess: (userId, status) =>
        apiClient.patch(`/api/admin/users/${userId}/access`, { status }),
    updateUserRole: (userId, payload) =>
        apiClient.patch(`/api/admin/users/${userId}/role`, payload)
};
