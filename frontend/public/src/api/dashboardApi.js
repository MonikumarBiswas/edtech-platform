import apiClient, { cleanParams } from './apiClient';

export const dashboardApi = {
    getDashboard: (params = {}) =>
        apiClient.get('/api/dashboard', { params: cleanParams(params) })
};
