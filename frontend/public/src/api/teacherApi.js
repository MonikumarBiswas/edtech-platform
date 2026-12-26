import { dashboardApi } from './dashboardApi';
import { courseApi } from './courseApi';

// Teacher uses the unified backend dashboard endpoint (returns only their assigned courses)
export const teacherApi = {
    getOverviewAndCourses: (params = {}) => dashboardApi.getDashboard(params),
    updateOwnedCourse: (courseId, payload) => courseApi.updateCourse(courseId, payload)
};
