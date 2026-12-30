import apiClient, { API_BASE_URL, ApiError, getStoredToken } from './apiClient';

const downloadFromAuthenticatedUrl = async (urlPath, fallbackName = 'material') => {
    const token = getStoredToken();
    const response = await fetch(`${API_BASE_URL}${urlPath}`, {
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
    if (utf8Match) filename = decodeURIComponent(utf8Match[1]);
    else if (asciiMatch) filename = asciiMatch[1];

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
};

export const courseApi = {
    // Course CRUD (metadata only)
    createCourse: (payload) => apiClient.post('/api/courses', payload),
    getCourseDetails: (courseId) => apiClient.get(`/api/courses/${courseId}`),
    updateCourse: (courseId, payload) => apiClient.put(`/api/courses/${courseId}`, payload),
    deleteCourse: (courseId) => apiClient.delete(`/api/courses/${courseId}`),

    // Course Access Token (Teacher/Admin & Student)
    getCourseAccess: (courseId) => apiClient.get(`/api/courses/${courseId}/access`),
    updateCourseAccess: (courseId, accessToken) =>
        apiClient.put(`/api/courses/${courseId}/access`, { accessToken }),
    removeCourseAccess: (courseId) => apiClient.delete(`/api/courses/${courseId}/access`),
    getCourseAccessStatus: (courseId) => apiClient.get(`/api/courses/${courseId}/access-status`),
    verifyCourseAccess: (courseId, accessToken) =>
        apiClient.post(`/api/courses/${courseId}/access`, { accessToken }),
    getStudentAccessedCourses: () => apiClient.get('/api/courses/student/accessed'),

    // Module CRUD
    getModules: (courseId) => apiClient.get(`/api/courses/${courseId}/modules`),
    createModule: (courseId, payload) => apiClient.post(`/api/courses/${courseId}/modules`, payload),
    updateModule: (courseId, moduleId, payload) =>
        apiClient.put(`/api/courses/${courseId}/modules/${moduleId}`, payload),
    deleteModule: (courseId, moduleId) =>
        apiClient.delete(`/api/courses/${courseId}/modules/${moduleId}`),

    // Lesson CRUD
    getLessons: (courseId, moduleId) =>
        apiClient.get(`/api/courses/${courseId}/modules/${moduleId}/lessons`),
    createLesson: (courseId, moduleId, payload) =>
        apiClient.post(`/api/courses/${courseId}/modules/${moduleId}/lessons`, payload),
    updateLesson: (courseId, moduleId, lessonId, payload) =>
        apiClient.put(`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, payload),
    deleteLesson: (courseId, moduleId, lessonId) =>
        apiClient.delete(`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`),

    // Hierarchical Lesson Materials
    getLessonMaterials: (courseId, moduleId, lessonId) =>
        apiClient.get(`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/materials`),
    uploadLessonMaterial: (courseId, moduleId, lessonId, file, title) => {
        const formData = new FormData();
        formData.append('file', file);
        if (title && title.trim()) {
            formData.append('title', title.trim());
        }
        return apiClient.post(
            `/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/materials`,
            formData,
            {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 120000
            }
        );
    },
    updateLessonMaterial: (courseId, moduleId, lessonId, materialId, payload) =>
        apiClient.put(
            `/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/materials/${materialId}`,
            payload
        ),
    downloadLessonMaterial: (courseId, moduleId, lessonId, materialId, fallbackName) =>
        downloadFromAuthenticatedUrl(
            `/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/materials/${materialId}/download`,
            fallbackName
        ),
    deleteLessonMaterial: (courseId, moduleId, lessonId, materialId) =>
        apiClient.delete(
            `/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/materials/${materialId}`
        ),

    // Hierarchical Lesson Video + Streaming
    getLessonVideo: (courseId, moduleId, lessonId) =>
        apiClient.get(`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/video`),
    uploadLessonVideo: (courseId, moduleId, lessonId, file, onUploadProgress) => {
        const formData = new FormData();
        formData.append('video', file);
        return apiClient.post(
            `/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/video`,
            formData,
            {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 600000,
                onUploadProgress
            }
        );
    },
    deleteLessonVideo: (courseId, moduleId, lessonId) =>
        apiClient.delete(`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/video`),
    getVideoStreamUrl: (videoAssetId) => {
        const token = getStoredToken();
        const base = `${API_BASE_URL}/api/videos/${videoAssetId}/stream`;
        return token ? `${base}?token=${encodeURIComponent(token)}` : base;
    }
};
