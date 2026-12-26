import apiClient, { cleanParams } from './apiClient';

export const authApi = {
    register: (payload) =>
        apiClient.post('/api/auth/register', payload, { skipAuth: true }),
    login: (payload) =>
        apiClient.post('/api/auth/login', payload, { skipAuth: true }),
    teacherLogin: (payload) =>
        apiClient.post('/api/auth/teacher-login', payload, { skipAuth: true }),
    verifyEmail: (payload) =>
        apiClient.post('/api/auth/verify-email', payload, { skipAuth: true }),
    resendVerification: (email) =>
        apiClient.post('/api/auth/resend-verification', { email }, { skipAuth: true }),
    forgotPassword: (email) =>
        apiClient.post('/api/auth/forgot-password', { email }, { skipAuth: true }),
    resetPassword: (payload) =>
        apiClient.post('/api/auth/reset-password', payload, { skipAuth: true }),
    checkEmail: (email) =>
        apiClient.get('/api/users/check-email', {
            params: cleanParams({ email }),
            skipAuth: true
        })
};
