import axios from 'axios';

const TOKEN_STORAGE_KEY = 'edtech_auth_token';

// Uses VITE_API_BASE_URL when provided; otherwise uses relative path (Vite proxies /api in dev)
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export const getStoredToken = () => {
    try {
        return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
};

export const setStoredToken = (token) => {
    try {
        if (token) {
            localStorage.setItem(TOKEN_STORAGE_KEY, token);
        } else {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
    } catch {
        // Ignore storage errors (private browsing / quota)
    }
};

let onUnauthorizedCallback = null;
export const setUnauthorizedHandler = (handler) => {
    onUnauthorizedCallback = handler;
};

export class ApiError extends Error {
    constructor(message, status, data = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 20000,
    headers: {
        Accept: 'application/json'
    }
});

apiClient.interceptors.request.use(
    (config) => {
        if (!config.skipAuth) {
            const token = getStoredToken();
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
        }
        return config;
    },
    (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
    (response) => response.data,
    (error) => {
        if (error.response) {
            const { status, data } = error.response;
            const message =
                data?.message ||
                (status === 404
                    ? 'Requested resource was not found.'
                    : `Request failed with status ${status}.`);

            if ((status === 401 || status === 403) && !error.config?.skipAuth && !error.config?.ignoreAuthRedirect) {
                if (typeof onUnauthorizedCallback === 'function' && status === 401) {
                    onUnauthorizedCallback(message);
                }
            }

            return Promise.reject(new ApiError(message, status, data));
        }

        if (error.code === 'ECONNABORTED') {
            return Promise.reject(new ApiError('Request timed out. Please try again.', 0));
        }

        return Promise.reject(
            new ApiError('Unable to reach the server. Please make sure the backend is running.', 0)
        );
    }
);

export const cleanParams = (params = {}) => {
    const cleaned = {};
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            cleaned[key] = typeof value === 'string' ? value.trim() : value;
        }
    });
    return cleaned;
};

export default apiClient;
