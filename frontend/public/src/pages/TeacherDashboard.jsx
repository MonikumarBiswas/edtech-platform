import React, { useCallback, useEffect, useState } from 'react';
import { dashboardApi } from '../services/api';
import { useAuth, useToast } from '../context/AuthContext';
import Layout from '../components/Layout';
import CourseEditModal from '../components/CourseEditModal';
import MaterialsPanel from '../components/MaterialsPanel';
import SettingsPage from './SettingsPage';
import {
    IconBook,
    IconCheckCircle,
    IconClock,
    IconDashboard,
    IconEdit,
    IconFile,
    IconRefresh,
    IconSearch,
    IconUser
} from '../components/Icons';
import { Avatar, EmptyState, Pagination, StatusBadge, formatDate, formatPrice } from '../components/UI';

const TeacherDashboard = () => {
    const { dashboard, profile, refreshDashboard } = useAuth();
    const toast = useToast();

    const [activeNav, setActiveNav] = useState('overview');
    const [stats, setStats] = useState(dashboard?.stats || {});
    const [coursesData, setCoursesData] = useState(dashboard?.courses || { items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } });

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [page, setPage] = useState(1);
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [editingCourse, setEditingCourse] = useState(null);

    useEffect(() => {
        if (dashboard?.stats) setStats(dashboard.stats);
        if (dashboard?.courses && !search && !statusFilter && page === 1) {
            setCoursesData(dashboard.courses);
        }
    }, [dashboard, search, statusFilter, page]);

    const loadCourses = useCallback(async ({ nextPage = page, nextSearch = search, nextStatus = statusFilter } = {}) => {
        setLoadingCourses(true);
        try {
            const res = await dashboardApi.getDashboard({
                page: nextPage,
                limit: 12,
                search: nextSearch,
                status: nextStatus
            });
            if (res?.data?.stats) setStats(res.data.stats);
            if (res?.data?.courses) setCoursesData(res.data.courses);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingCourses(false);
        }
    }, [page, search, statusFilter, toast]);

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        loadCourses({ nextPage: 1, nextSearch: search, nextStatus: statusFilter });
    };

    const handleStatusChange = (value) => {
        setStatusFilter(value);
        setPage(1);
        loadCourses({ nextPage: 1, nextSearch: search, nextStatus: value });
    };

    const handlePageChange = (nextPage) => {
        setPage(nextPage);
        loadCourses({ nextPage, nextSearch: search, nextStatus: statusFilter });
    };

    const handleRefresh = async () => {
        await refreshDashboard();
        await loadCourses();
        toast.success('Dashboard refreshed.');
    };

    const navItems = [
        { key: 'overview', label: 'Overview', icon: <IconDashboard size={18} /> },
        {
            key: 'courses',
            label: 'My Courses',
            icon: <IconBook size={18} />,
            badge: stats?.total_courses ?? 0
        },
        { key: 'materials', label: 'Materials', icon: <IconFile size={18} /> }
    ];

    const titles = {
        overview: 'Teacher Dashboard',
        courses: 'My Uploaded Courses',
        materials: 'Course Materials',
        settings: 'Account Settings'
    };

    const renderCoursesSection = () => (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-semibold text-slate-900">Your Assigned Courses</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Only courses uploaded/assigned to you are shown here.</p>
                </div>
                <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2">
                    <div className="relative flex items-center">
                        <span className="absolute left-3 text-slate-400 pointer-events-none"><IconSearch size={14} /></span>
                        <input
                            className="h-9 pl-9 pr-3 w-52 sm:w-60 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
                            placeholder="Search your courses..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <select
                        className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
                        value={statusFilter}
                        onChange={(e) => handleStatusChange(e.target.value)}
                    >
                        <option value="">All statuses</option>
                        <option value="PUBLISHED">Published</option>
                        <option value="DRAFT">Draft</option>
                        <option value="ARCHIVED">Archived</option>
                    </select>
                    <button type="submit" className="btn btn-secondary btn-sm">Search</button>
                </form>
            </div>

            {loadingCourses ? (
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                        <div key={n} className="border border-slate-200 rounded-xl p-5 space-y-3">
                            <div className="skeleton h-5 w-3/4" />
                            <div className="skeleton h-4 w-full" />
                            <div className="skeleton h-4 w-2/3" />
                        </div>
                    ))}
                </div>
            ) : !coursesData.items || coursesData.items.length === 0 ? (
                <EmptyState
                    icon={<IconBook size={24} />}
                    title="No courses found"
                    description={
                        search || statusFilter
                            ? 'Try adjusting your search or status filter.'
                            : 'Courses assigned to your account by an administrator will appear here.'
                    }
                />
            ) : (
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {coursesData.items.map((course) => (
                        <article
                            key={course.course_id}
                            className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-5 flex flex-col gap-3 transition shadow-sm hover:shadow-md"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider tabular">
                                        Course #{course.course_id}
                                    </span>
                                    <h4 className="text-base font-semibold text-slate-900 mt-0.5 leading-snug line-clamp-2">
                                        {course.course_name}
                                    </h4>
                                </div>
                                <StatusBadge status={course.status} />
                            </div>

                            <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 min-h-[2.5rem]">
                                {course.description || 'No description provided yet.'}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 pt-3 border-t border-slate-100">
                                <span className="inline-flex items-center gap-1">
                                    <IconClock size={13} />
                                    {course.duration || 'Self-paced'}
                                </span>
                                <span className="font-semibold text-slate-800 tabular">
                                    {formatPrice(course.price)}
                                </span>
                                <span className="ml-auto">
                                    Assigned {formatDate(course.assigned_at)}
                                </span>
                            </div>

                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setEditingCourse(course)}
                                >
                                    <IconEdit size={14} />
                                    Edit details
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <Pagination pagination={coursesData.pagination} onPageChange={handlePageChange} />
        </section>
    );

    return (
        <Layout
            title={titles[activeNav]}
            navItems={navItems}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            headerActions={
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRefresh}>
                    <IconRefresh size={14} />
                    Refresh
                </button>
            }
        >
            {activeNav === 'settings' && <SettingsPage />}
            {activeNav === 'materials' && <MaterialsPanel />}
            {activeNav === 'courses' && renderCoursesSection()}

            {activeNav === 'overview' && (
                <div className="space-y-6">
                    {/* Profile Hero */}
                    <section className="relative overflow-hidden bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-sm">
                        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-indigo-100/60 blur-2xl pointer-events-none" />
                        <div className="relative flex flex-wrap items-start justify-between gap-5">
                            <div className="flex items-start gap-5 min-w-0">
                                <Avatar name={profile?.name} src={profile?.profile_picture} size="xl" />
                                <div className="min-w-0">
                                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                                        {profile?.name}
                                    </h2>
                                    <p className="text-sm text-slate-500 mt-0.5">{profile?.email}</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                                        <StatusBadge status="TEACHER" />
                                        <StatusBadge status={profile?.status} />
                                        {profile?.qualification && (
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                                {profile.qualification}
                                            </span>
                                        )}
                                    </div>
                                    {profile?.biography && (
                                        <p className="text-sm text-slate-600 mt-3 max-w-2xl leading-relaxed">
                                            {profile.biography}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setActiveNav('settings')}
                            >
                                <IconUser size={14} />
                                Edit Profile
                            </button>
                        </div>
                    </section>

                    {/* Stat Cards */}
                    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Total Courses</span>
                                <span className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                                    <IconBook size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">
                                {stats?.total_courses ?? 0}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Assigned to you</p>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Published</span>
                                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <IconCheckCircle size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">
                                {stats?.published_courses ?? 0}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Live on platform</p>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Draft</span>
                                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                                    <IconEdit size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">
                                {stats?.draft_courses ?? 0}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">In preparation</p>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Archived</span>
                                <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                                    <IconClock size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">
                                {stats?.archived_courses ?? 0}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Hidden from catalog</p>
                        </div>
                    </section>

                    {renderCoursesSection()}
                </div>
            )}

            <CourseEditModal
                open={Boolean(editingCourse)}
                course={editingCourse}
                onClose={() => setEditingCourse(null)}
                onSaved={() => loadCourses()}
            />
        </Layout>
    );
};

export default TeacherDashboard;
