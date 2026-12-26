import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, Clock, Edit3, LayoutDashboard, RefreshCw, Search, Upload, User } from 'lucide-react';
import { teacherApi } from '../../api/teacherApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import CourseEditModal from '../../components/course/CourseEditModal';
import CourseUploadForm from '../../components/course/CourseUploadForm';
import SettingsPage from './SettingsPage';
import { COURSE_LEVELS } from '../../data/botanicalData';
import { Avatar, EmptyState, Pagination, StatusBadge, formatDate, formatPrice, selectClass } from '../../components/common/BotanicalUI';

const TeacherDashboard = () => {
    const { dashboard, profile, refreshDashboard } = useAuth();
    const toast = useToast();
    const [searchParams] = useSearchParams();

    const [activeNav, setActiveNav] = useState(searchParams.get('tab') === 'settings' ? 'settings' : 'overview');
    const [stats, setStats] = useState(dashboard?.stats || {});
    const [coursesData, setCoursesData] = useState(dashboard?.courses || { items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } });

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [levelFilter, setLevelFilter] = useState('');
    const [sortOrder, setSortOrder] = useState('newest');
    const [page, setPage] = useState(1);
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [editingCourse, setEditingCourse] = useState(null);

    useEffect(() => {
        if (dashboard?.stats) setStats(dashboard.stats);
        if (dashboard?.courses && !search && !statusFilter && !levelFilter && sortOrder === 'newest' && page === 1) {
            setCoursesData(dashboard.courses);
        }
    }, [dashboard, search, statusFilter, levelFilter, sortOrder, page]);

    const loadCourses = useCallback(async ({ nextPage = page, nextSearch = search, nextStatus = statusFilter, nextLevel = levelFilter, nextSort = sortOrder } = {}) => {
        setLoadingCourses(true);
        try {
            const res = await teacherApi.getOverviewAndCourses({
                page: nextPage,
                limit: 12,
                search: nextSearch,
                status: nextStatus,
                level: nextLevel,
                sort: nextSort
            });
            if (res?.data?.stats) setStats(res.data.stats);
            if (res?.data?.courses) setCoursesData(res.data.courses);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingCourses(false);
        }
    }, [page, search, statusFilter, levelFilter, sortOrder, toast]);

    const handleRefresh = async () => {
        await refreshDashboard();
        await loadCourses();
        toast.success('Teacher workspace refreshed.');
    };

    const navItems = [
        { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'courses', label: 'My Courses', icon: <BookOpen className="w-4 h-4" />, badge: stats?.total_courses ?? 0 },
        { key: 'upload', label: 'Upload Course', icon: <Upload className="w-4 h-4" /> }
    ];

    const titles = {
        overview: 'Teacher Workspace',
        courses: 'My Uploaded Courses',
        upload: 'Upload Course & Materials',
        settings: 'Account Settings'
    };

    const renderCoursesSection = () => (
        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-display text-lg font-semibold text-forest">Your Assigned Courses</h3>
                    <p className="text-xs text-charcoal/65 mt-0.5">
                        Strictly scoped by the backend to courses assigned to your instructor account.
                    </p>
                </div>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setPage(1);
                        loadCourses({ nextPage: 1, nextSearch: search, nextStatus: statusFilter });
                    }}
                    className="flex flex-wrap items-center gap-2"
                >
                    <div className="relative flex items-center">
                        <Search className="w-4 h-4 text-botanical/70 absolute left-3 pointer-events-none" />
                        <input
                            className="h-9 pl-9 pr-3 w-52 rounded-xl border border-sage/80 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical"
                            placeholder="Search your courses..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={levelFilter}
                        onChange={(e) => {
                            setLevelFilter(e.target.value);
                            setPage(1);
                            loadCourses({ nextPage: 1, nextLevel: e.target.value });
                        }}
                    >
                        <option value="">All Levels</option>
                        {COURSE_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                    </select>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                            loadCourses({ nextPage: 1, nextStatus: e.target.value });
                        }}
                    >
                        <option value="">All statuses</option>
                        <option value="PUBLISHED">Published</option>
                        <option value="DRAFT">Draft</option>
                        <option value="ARCHIVED">Archived</option>
                    </select>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={sortOrder}
                        onChange={(e) => {
                            setSortOrder(e.target.value);
                            setPage(1);
                            loadCourses({ nextPage: 1, nextSort: e.target.value });
                        }}
                    >
                        <option value="newest">Newest</option>
                        <option value="name_asc">Name (A–Z)</option>
                        <option value="name_desc">Name (Z–A)</option>
                    </select>
                    <button
                        type="submit"
                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold transition"
                    >
                        Search
                    </button>
                </form>
            </div>

            {loadingCourses ? (
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                        <div key={n} className="border border-sage/40 rounded-xl p-5 space-y-3">
                            <div className="skeleton h-5 w-3/4 rounded" />
                            <div className="skeleton h-4 w-full rounded" />
                            <div className="skeleton h-4 w-2/3 rounded" />
                        </div>
                    ))}
                </div>
            ) : !coursesData.items?.length ? (
                <EmptyState
                    icon={<BookOpen className="w-6 h-6" />}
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
                            className="bg-cream/40 hover:bg-white border border-sage/50 hover:border-leaf rounded-2xl p-5 flex flex-col gap-3 shadow-sm hover:shadow-organic transition-all"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <span className="text-[11px] font-semibold text-earth uppercase tracking-wider tabular">
                                        Course #{course.course_id}{course.category ? ` · ${course.category}` : ''}{course.level ? ` · ${course.level}` : ''}
                                    </span>
                                    <h4 className="font-display text-lg font-semibold text-forest mt-0.5 leading-snug line-clamp-2">
                                        {course.course_name}
                                    </h4>
                                </div>
                                <StatusBadge status={course.status} />
                            </div>

                            <p className="text-xs sm:text-sm text-charcoal/70 line-clamp-2 min-h-[2.5rem]">
                                {course.description || 'No description provided yet.'}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-charcoal/60 pt-3 border-t border-sage/35">
                                <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-leaf" />
                                    {course.duration || 'Self-paced'}
                                </span>
                                <span className="font-semibold text-forest tabular">{formatPrice(course.price)}</span>
                                <span className="ml-auto">Assigned {formatDate(course.assigned_at)}</span>
                            </div>

                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    onClick={() => setEditingCourse(course)}
                                    className="h-8 px-3 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Edit Details
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <Pagination
                pagination={coursesData.pagination}
                onPageChange={(nextPage) => {
                    setPage(nextPage);
                    loadCourses({ nextPage });
                }}
            />
        </section>
    );

    return (
        <DashboardLayout
            title={titles[activeNav]}
            navItems={navItems}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            headerActions={
                <button
                    type="button"
                    onClick={handleRefresh}
                    className="h-9 px-3.5 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh
                </button>
            }
        >
            {activeNav === 'settings' && <SettingsPage />}
            {activeNav === 'upload' && (
                <CourseUploadForm
                    onCreated={async () => {
                        await loadCourses({ nextPage: 1 });
                        setActiveNav('courses');
                    }}
                />
            )}
            {activeNav === 'courses' && renderCoursesSection()}

            {activeNav === 'overview' && (
                <div className="space-y-6">
                    <section className="relative overflow-hidden bg-forest text-cream rounded-2xl p-6 sm:p-8 shadow-organic">
                        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-leaf/25 blur-2xl pointer-events-none" />
                        <div className="relative flex flex-wrap items-start justify-between gap-5">
                            <div className="flex items-start gap-5 min-w-0">
                                <Avatar name={profile?.name} src={profile?.profile_picture} size="xl" />
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage">Faculty Educator</p>
                                    <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-0.5">{profile?.name}</h2>
                                    <p className="text-sm text-mint/80">{profile?.email}</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-3">
                                        {profile?.qualification && (
                                            <span className="px-2.5 py-0.5 rounded-full bg-mint/15 border border-sage/35 text-xs font-medium text-mint">
                                                {profile.qualification}
                                            </span>
                                        )}
                                        <span className="px-2.5 py-0.5 rounded-full bg-leaf/35 border border-sage/35 text-xs font-semibold text-white capitalize">
                                            {profile?.status}
                                        </span>
                                    </div>
                                    {profile?.biography && (
                                        <p className="text-sm text-mint/85 mt-3 max-w-2xl leading-relaxed">{profile.biography}</p>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveNav('settings')}
                                className="h-9 px-4 rounded-xl bg-cream hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                            >
                                <User className="w-3.5 h-3.5" />
                                Edit Profile
                            </button>
                        </div>
                    </section>

                    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                            { label: 'Total Courses', value: stats?.total_courses ?? 0, sub: 'Assigned to you', icon: BookOpen, bg: 'bg-mint text-forest' },
                            { label: 'Published', value: stats?.published_courses ?? 0, sub: 'Live on catalog', icon: CheckCircle2, bg: 'bg-leaf/15 text-botanical' },
                            { label: 'Draft', value: stats?.draft_courses ?? 0, sub: 'In preparation', icon: Edit3, bg: 'bg-[#f4eee3] text-earth' },
                            { label: 'Archived', value: stats?.archived_courses ?? 0, sub: 'Hidden from catalog', icon: Clock, bg: 'bg-cream text-charcoal/70' }
                        ].map(({ label, value, sub, icon: Icon, bg }) => (
                            <div key={label} className="bg-white border border-sage/50 rounded-2xl p-5 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-charcoal/65">{label}</span>
                                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${bg}`}>
                                        <Icon className="w-4 h-4" />
                                    </span>
                                </div>
                                <div className="font-display text-3xl font-semibold text-forest mt-3 tabular">{value}</div>
                                <p className="text-xs text-charcoal/55 mt-1">{sub}</p>
                            </div>
                        ))}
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
        </DashboardLayout>
    );
};

export default TeacherDashboard;
