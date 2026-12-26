const TOKEN_STORAGE_KEY = 'edtech_auth_token';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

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
        // Ignore storage errors (e.g., private browsing quota)
    }
};

const buildQueryString = (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            query.set(key, String(value).trim());
        }
    });
    const str = query.toString();
    return str ? `?${str}` : '';
};

export class ApiError extends Error {
    constructor(message, status, data = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

const request = async (path, { method = 'GET', body = null, auth = true, isFormData = false } = {}) => {
    const headers = {};
    if (auth) {
        const token = getStoredToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
    }

    if (body !== null && !isFormData) {
        headers['Content-Type'] = 'application/json';
    }

    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, {
            method,
            headers,
            body: body === null ? undefined : isFormData ? body : JSON.stringify(body)
        });
    } catch {
        throw new ApiError('Unable to reach the server. Please check that the backend is running.', 0);
    }

    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
    }

    if (!response.ok) {
        const message = data?.message || `Request failed with status ${response.status}.`;
        throw new ApiError(message, response.status, data);
    }

    return data;
};

/* ---------- Auth API ---------- */
export const authApi = {
    register: (payload) =>
        request('/api/auth/register', { method: 'POST', body: payload, auth: false }),
    login: (payload) =>
        request('/api/auth/login', { method: 'POST', body: payload, auth: false }),
    verifyEmail: (payload) =>
        request('/api/auth/verify-email', { method: 'POST', body: payload, auth: false }),
    resendVerification: (email) =>
        request('/api/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),
    forgotPassword: (email) =>
        request('/api/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
    resetPassword: (payload) =>
        request('/api/auth/reset-password', { method: 'POST', body: payload, auth: false }),
    checkEmail: (email) =>
        request(`/api/users/check-email${buildQueryString({ email })}`, { auth: false })
};

/* ---------- User Profile API ---------- */
export const userApi = {
    getProfile: () => request('/api/users/profile'),
    updateProfile: (payload) =>
        request('/api/users/profile', { method: 'PUT', body: payload }),
    changePassword: (payload) =>
        request('/api/users/change-password', { method: 'PUT', body: payload })
};

/* ---------- Unified Dashboard API ---------- */
export const dashboardApi = {
    getDashboard: (params = {}) =>
        request(`/api/dashboard${buildQueryString(params)}`)
};

/* ---------- Admin API ---------- */
export const adminApi = {
    getCourses: (params = {}) =>
        request(`/api/admin/courses${buildQueryString(params)}`),
    updateCourseStatus: (courseId, status) =>
        request(`/api/admin/courses/${courseId}/status`, {
            method: 'PATCH',
            body: { status }
        }),
    getStudents: (params = {}) =>
        request(`/api/admin/students${buildQueryString(params)}`),
    getTeachers: (params = {}) =>
        request(`/api/admin/teachers${buildQueryString(params)}`),
    createTeacher: (payload) =>
        request('/api/admin/teachers', { method: 'POST', body: payload }),
    createAdmin: (payload) =>
        request('/api/admin/admins', { method: 'POST', body: payload }),
    updateUserAccess: (userId, status) =>
        request(`/api/admin/users/${userId}/access`, {
            method: 'PATCH',
            body: { status }
        })
};

/* ---------- Course API ---------- */
export const courseApi = {
    updateCourse: (courseId, payload) =>
        request(`/api/courses/${courseId}`, { method: 'PUT', body: payload })
};

/* ---------- Materials API ---------- */
export const materialApi = {
    getLessonMaterials: (lessonId) =>
        request(`/api/lessons/${lessonId}/materials`),
    uploadMaterial: (lessonId, file, title) => {
        const formData = new FormData();
        formData.append('file', file);
        if (title && title.trim()) {
            formData.append('title', title.trim());
        }
        return request(`/api/lessons/${lessonId}/materials`, {
            method: 'POST',
            body: formData,
            isFormData: true
        });
    },
    deleteMaterial: (materialId) =>
        request(`/api/materials/${materialId}`, { method: 'DELETE' }),
    downloadMaterial: async (materialId, fallbackName = 'material') => {
        const token = getStoredToken();
        const response = await fetch(`${API_BASE}/api/materials/${materialId}/download`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => null);
            throw new ApiError(errData?.message || 'Failed to download file.', response.status);
        }

        const disposition = response.headers.get('content-disposition') || '';
        let filename = fallbackName;
        const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        const asciiMatch = disposition.match(/filename="([^"]+)"/i);
        if (utf8Match) {
            filename = decodeURIComponent(utf8Match[1]);
        } else if (asciiMatch) {
            filename = asciiMatch[1];
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
    }
};
