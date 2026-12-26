import apiClient, { API_BASE_URL, getStoredToken, ApiError } from './apiClient';

export const materialApi = {
    getLessonMaterials: (lessonId) =>
        apiClient.get(`/api/lessons/${lessonId}/materials`),
    uploadMaterial: (lessonId, file, title) => {
        const formData = new FormData();
        formData.append('file', file);
        if (title && title.trim()) {
            formData.append('title', title.trim());
        }
        return apiClient.post(`/api/lessons/${lessonId}/materials`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    deleteMaterial: (materialId) =>
        apiClient.delete(`/api/materials/${materialId}`),
    downloadMaterial: async (materialId, fallbackName = 'material') => {
        const token = getStoredToken();
        const response = await fetch(`${API_BASE_URL}/api/materials/${materialId}/download`, {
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
    }
};
