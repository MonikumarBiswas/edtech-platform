import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    BookOpen,
    Edit3,
    FileText,
    GraduationCap,
    LayoutDashboard,
    Plus,
    RefreshCw,
    Search,
    ShieldCheck,
    Trash2,
    Users
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { courseApi } from '../../api/courseApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import CourseEditModal from '../../components/course/CourseEditModal';
import SettingsPage from './SettingsPage';
import { COURSE_LEVELS } from '../../data/botanicalData';
import {
    Avatar,
    ConfirmModal,
    EmptyState,
    Field,
    Modal,
    Pagination,
    PasswordInput,
    SkeletonRows,
    StatusBadge,
    formatDate,
    formatPrice,
    inputClass,
    selectClass,
    textareaClass
} from '../../components/common/BotanicalUI';

const EMPTY_PAGE = { items: [], pagination: { total: 0, page: 1, limit: 10, total_pages: 0 } };

const ProvisionUserModal = ({ open, roleType, onClose, onCreated }) => {
    const toast = useToast();
    const isTeacher = roleType === 'TEACHER';

    const [form, setForm] = useState({
        name: '',
        email: '',
        password: '',
        phone: '',
        profile_picture: '',
        status: 'active',
        qualification: '',
        biography: ''
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (open) {
            setForm({
                name: '',
                email: '',
                password: '',
                phone: '',
                profile_picture: '',
                status: 'active',
                qualification: '',
                biography: ''
            });
            setError('');
        }
    }, [open, roleType]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (form.password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        const payload = {
            name: form.name.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password,
            phone: form.phone.trim() || null,
            profile_picture: form.profile_picture.trim() || null,
            status: form.status
        };
        if (isTeacher) {
            payload.qualification = form.qualification.trim() || null;
            payload.biography = form.biography.trim() || null;
        }
        setSaving(true);
        try {
            const res = isTeacher
                ? await adminApi.createTeacher(payload)
                : await adminApi.createAdmin(payload);
            toast.success(isTeacher ? 'Teacher account created!' : 'Admin account created!');
            onCreated?.(res.data);
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={saving ? undefined : onClose}
            title={isTeacher ? 'Sign Up New Teacher' : 'Add New Admin'}
            subtitle={
                isTeacher
                    ? 'Creates a verified teacher account with optional qualification and bio.'
                    : 'Grants full administrator access to this account.'
            }
            footer={(
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="h-9 px-4 rounded-xl border border-sage/80 bg-white text-sm font-medium text-charcoal hover:bg-cream transition disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="botanical-provision-form"
                        disabled={saving}
                        className="h-9 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                    >
                        {saving && <span className="spinner spinner-sm" />}
                        {isTeacher ? 'Create Teacher' : 'Create Admin'}
                    </button>
                </>
            )}
        >
            <form id="botanical-provision-form" className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={handleSubmit}>
                {error && (
                    <div className="sm:col-span-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                        {error}
                    </div>
                )}
                <Field label="Full name" className="sm:col-span-2">
                    <input
                        className={inputClass}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder={isTeacher ? 'e.g. Dr. Alice Rahman' : 'e.g. Second Admin'}
                        required
                    />
                </Field>
                <Field label="Email address">
                    <input
                        type="email"
                        className={inputClass}
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="name@florabio.academy"
                        required
                    />
                </Field>
                <Field label="Phone" optional>
                    <input
                        className={inputClass}
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="01711112222"
                    />
                </Field>
                <Field label="Temporary password" hint="Min 8 characters">
                    <PasswordInput value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
                </Field>
                <Field label="Initial status">
                    <select
                        className={`${selectClass} w-full`}
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="suspended">Suspended</option>
                    </select>
                </Field>
                <Field label="Profile picture URL" optional className="sm:col-span-2">
                    <input
                        className={inputClass}
                        value={form.profile_picture}
                        onChange={(e) => setForm((f) => ({ ...f, profile_picture: e.target.value }))}
                        placeholder="https://example.com/photo.jpg"
                    />
                </Field>
                {isTeacher && (
                    <>
                        <Field label="Qualification" optional className="sm:col-span-2">
                            <input
                                className={inputClass}
                                value={form.qualification}
                                onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))}
                                placeholder="e.g. PhD in Botany"
                            />
                        </Field>
                        <Field label="Biography" optional className="sm:col-span-2">
                            <textarea
                                className={textareaClass}
                                value={form.biography}
                                onChange={(e) => setForm((f) => ({ ...f, biography: e.target.value }))}
                                placeholder="Short instructor bio..."
                            />
                        </Field>
                    </>
                )}
            </form>
        </Modal>
    );
};

const AdminDashboard = () => {
    const { dashboard, refreshDashboard } = useAuth();
    const toast = useToast();
    const [searchParams] = useSearchParams();

    const [activeNav, setActiveNav] = useState(searchParams.get('tab') === 'settings' ? 'settings' : 'overview');
    const [stats, setStats] = useState(dashboard?.stats || {});

    const [coursesData, setCoursesData] = useState(dashboard?.courses || EMPTY_PAGE);
    const [courseSearch, setCourseSearch] = useState('');
    const [courseStatus, setCourseStatus] = useState('');
    const [courseLevel, setCourseLevel] = useState('');
    const [courseSort, setCourseSort] = useState('newest');
    const [coursePage, setCoursePage] = useState(1);
    const [loadingCourses, setLoadingCourses] = useState(false);

    const [studentsData, setStudentsData] = useState(dashboard?.students || EMPTY_PAGE);
    const [studentSearch, setStudentSearch] = useState('');
    const [studentStatus, setStudentStatus] = useState('');
    const [studentPage, setStudentPage] = useState(1);
    const [loadingStudents, setLoadingStudents] = useState(false);

    const [teachersData, setTeachersData] = useState(dashboard?.teachers || EMPTY_PAGE);
    const [teacherSearch, setTeacherSearch] = useState('');
    const [teacherStatus, setTeacherStatus] = useState('');
    const [teacherPage, setTeacherPage] = useState(1);
    const [loadingTeachers, setLoadingTeachers] = useState(false);

    const [provisionModal, setProvisionModal] = useState(null);
    const [editingCourse, setEditingCourse] = useState(null);
    const [accessTarget, setAccessTarget] = useState(null);
    const [updatingAccess, setUpdatingAccess] = useState(false);
    const [deleteTeacherTarget, setDeleteTeacherTarget] = useState(null);
    const [deletingTeacher, setDeletingTeacher] = useState(false);
    const [deleteCourseTarget, setDeleteCourseTarget] = useState(null);
    const [deletingCourse, setDeletingCourse] = useState(false);
    const [updatingCourseId, setUpdatingCourseId] = useState(null);
    const [updatingRoleId, setUpdatingRoleId] = useState(null);

    useEffect(() => {
        if (dashboard?.stats) setStats(dashboard.stats);
        if (dashboard?.courses && !courseSearch && !courseStatus && !courseLevel && courseSort === 'newest' && coursePage === 1) setCoursesData(dashboard.courses);
        if (dashboard?.students && !studentSearch && !studentStatus && studentPage === 1) setStudentsData(dashboard.students);
        if (dashboard?.teachers && !teacherSearch && !teacherStatus && teacherPage === 1) setTeachersData(dashboard.teachers);
    }, [dashboard]);

    const fetchCourses = useCallback(async ({ page = coursePage, search = courseSearch, status = courseStatus, level = courseLevel, sort = courseSort } = {}) => {
        setLoadingCourses(true);
        try {
            const res = await adminApi.getCourses({ page, limit: 10, search, status, level, sort });
            setCoursesData(res.data);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingCourses(false);
        }
    }, [coursePage, courseSearch, courseStatus, courseLevel, courseSort, toast]);

    const handleRoleChange = async (user, nextRole) => {
        setUpdatingRoleId(user.user_id);
        try {
            await adminApi.updateUserRole(user.user_id, { role: nextRole });
            toast.success(`${user.name}'s role changed to ${nextRole}.`);
            await Promise.all([fetchStudents(), fetchTeachers(), refreshDashboard()]);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUpdatingRoleId(null);
        }
    };

    const fetchStudents = useCallback(async ({ page = studentPage, search = studentSearch, status = studentStatus } = {}) => {
        setLoadingStudents(true);
        try {
            const res = await adminApi.getStudents({ page, limit: 10, search, status });
            setStudentsData(res.data);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingStudents(false);
        }
    }, [studentPage, studentSearch, studentStatus, toast]);

    const fetchTeachers = useCallback(async ({ page = teacherPage, search = teacherSearch, status = teacherStatus } = {}) => {
        setLoadingTeachers(true);
        try {
            const res = await adminApi.getTeachers({ page, limit: 10, search, status });
            setTeachersData(res.data);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingTeachers(false);
        }
    }, [teacherPage, teacherSearch, teacherStatus, toast]);

    const handleRefreshAll = async () => {
        try {
            const data = await refreshDashboard();
            if (data?.stats) setStats(data.stats);
            if (activeNav === 'courses') await fetchCourses();
            if (activeNav === 'students') await fetchStudents();
            if (activeNav === 'teachers') await fetchTeachers();
            toast.success('Admin dashboard refreshed.');
        } catch (err) {
            toast.error(err.message);
        }
    };

    const handleCourseStatusChange = async (course, nextStatus) => {
        if (String(course.status).toUpperCase() === nextStatus) return;
        setUpdatingCourseId(course.course_id);
        try {
            await adminApi.updateCourseStatus(course.course_id, nextStatus);
            toast.success(`"${course.course_name}" updated to ${nextStatus}.`);
            await fetchCourses();
            const dash = await refreshDashboard();
            if (dash?.stats) setStats(dash.stats);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUpdatingCourseId(null);
        }
    };

    const handleConfirmAccessChange = async () => {
        if (!accessTarget) return;
        setUpdatingAccess(true);
        try {
            const res = await adminApi.updateUserAccess(accessTarget.user.user_id, accessTarget.nextStatus);
            toast.success(
                res.data?.tokens_revoked
                    ? `${accessTarget.user.name} set to ${accessTarget.nextStatus}. Active session revoked.`
                    : `${accessTarget.user.name} updated to ${accessTarget.nextStatus}.`
            );
            setAccessTarget(null);
            if (accessTarget.roleLabel === 'STUDENT') await fetchStudents();
            if (accessTarget.roleLabel === 'TEACHER') await fetchTeachers();
            const dash = await refreshDashboard();
            if (dash?.stats) setStats(dash.stats);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUpdatingAccess(false);
        }
    };

    const navItems = [
        { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'courses', label: 'All Courses', icon: <BookOpen className="w-4 h-4" />, badge: stats?.courses?.total ?? 0 },
        { key: 'students', label: 'Students', icon: <Users className="w-4 h-4" />, badge: stats?.students?.total ?? 0 },
        { key: 'teachers', label: 'Teachers', icon: <GraduationCap className="w-4 h-4" />, badge: stats?.teachers?.total ?? 0 }
    ];

    const titles = {
        overview: 'Admin Control Center',
        courses: 'All Courses',
        students: 'All Students',
        teachers: 'All Teachers',
        settings: 'Account Settings'
    };

    const handleDeleteCourse = async () => {
        if (!deleteCourseTarget) return;
        setDeletingCourse(true);
        try {
            await courseApi.deleteCourse(deleteCourseTarget.course_id);
            toast.success(`Course "${deleteCourseTarget.course_name}" and all associated content deleted.`);
            setDeleteCourseTarget(null);
            await fetchCourses();
            const dash = await refreshDashboard();
            if (dash?.stats) setStats(dash.stats);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDeletingCourse(false);
        }
    };

    const handleDeleteTeacher = async () => {
        if (!deleteTeacherTarget) return;
        setDeletingTeacher(true);
        try {
            await adminApi.deleteTeacher(deleteTeacherTarget.user_id);
            toast.success(`Teacher "${deleteTeacherTarget.name}" deleted.`);
            setDeleteTeacherTarget(null);
            await Promise.all([fetchTeachers(), refreshDashboard()]);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDeletingTeacher(false);
        }
    };

    const renderAccessButtons = (user, roleLabel) => {
        const current = String(user.status).toLowerCase();
        return (
            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                {current !== 'active' && (
                    <button
                        type="button"
                        onClick={() => setAccessTarget({ user, nextStatus: 'active', roleLabel })}
                        className="h-8 px-2.5 rounded-lg bg-mint border border-sage text-forest text-xs font-semibold hover:bg-leaf hover:text-white transition"
                    >
                        Grant Access
                    </button>
                )}
                {current !== 'inactive' && (
                    <button
                        type="button"
                        onClick={() => setAccessTarget({ user, nextStatus: 'inactive', roleLabel })}
                        className="h-8 px-2.5 rounded-lg border border-sage/75 bg-white text-charcoal text-xs font-semibold hover:bg-cream transition"
                    >
                        Disable
                    </button>
                )}
                {current !== 'suspended' && (
                    <button
                        type="button"
                        onClick={() => setAccessTarget({ user, nextStatus: 'suspended', roleLabel })}
                        className="h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs font-semibold hover:bg-red-100 transition"
                    >
                        Deny / Suspend
                    </button>
                )}
                {roleLabel === 'Teacher' && (
                    <button
                        type="button"
                        onClick={() => setDeleteTeacherTarget(user)}
                        className="h-8 px-2.5 rounded-lg border border-red-300 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 transition"
                    >
                        Delete
                    </button>
                )}
            </div>
        );
    };

    const renderCoursesTable = () => (
        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-display text-lg font-semibold text-forest">All Courses</h3>
                    <p className="text-xs text-charcoal/65 mt-0.5">Inspect courses and control Draft / Published / Archived status.</p>
                </div>
                <form
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setCoursePage(1);
                        fetchCourses({ page: 1, search: courseSearch, status: courseStatus });
                    }}
                >
                    <div className="relative flex items-center">
                        <Search className="w-4 h-4 text-botanical/70 absolute left-3 pointer-events-none" />
                        <input
                            className="h-9 pl-9 pr-3 w-48 rounded-xl border border-sage/80 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical"
                            placeholder="Search courses..."
                            value={courseSearch}
                            onChange={(e) => setCourseSearch(e.target.value)}
                        />
                    </div>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={courseLevel}
                        onChange={(e) => {
                            setCourseLevel(e.target.value);
                            setCoursePage(1);
                            fetchCourses({ page: 1, level: e.target.value });
                        }}
                    >
                        <option value="">All Levels</option>
                        {COURSE_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                    </select>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={courseStatus}
                        onChange={(e) => {
                            setCourseStatus(e.target.value);
                            setCoursePage(1);
                            fetchCourses({ page: 1, status: e.target.value });
                        }}
                    >
                        <option value="">All statuses</option>
                        <option value="PUBLISHED">Published</option>
                        <option value="DRAFT">Draft</option>
                        <option value="ARCHIVED">Archived</option>
                    </select>
                    <select
                        className={`${selectClass} h-9 text-xs sm:text-sm`}
                        value={courseSort}
                        onChange={(e) => {
                            setCourseSort(e.target.value);
                            setCoursePage(1);
                            fetchCourses({ page: 1, sort: e.target.value });
                        }}
                    >
                        <option value="newest">Newest</option>
                        <option value="name_asc">Name (A–Z)</option>
                        <option value="name_desc">Name (Z–A)</option>
                    </select>
                    <button type="submit" className="h-9 px-4 rounded-xl bg-forest text-cream text-xs font-semibold hover:bg-botanical transition">
                        Search
                    </button>
                </form>
            </div>

            {loadingCourses ? (
                <SkeletonRows rows={4} cols={5} />
            ) : !coursesData.items?.length ? (
                <EmptyState icon={<BookOpen className="w-6 h-6" />} title="No courses found" description="Try changing your search or status filter." />
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-cream/60 border-b border-sage/35 text-[11px] uppercase tracking-wider text-earth">
                            <tr>
                                <th className="text-left px-6 py-3 font-semibold">Course</th>
                                <th className="text-left px-4 py-3 font-semibold">Instructor(s)</th>
                                <th className="text-left px-4 py-3 font-semibold">Price</th>
                                <th className="text-left px-4 py-3 font-semibold">Status Control</th>
                                <th className="text-right px-6 py-3 font-semibold">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-sage/25">
                            {coursesData.items.map((course) => (
                                <tr key={course.course_id} className="hover:bg-cream/35 transition">
                                    <td className="px-6 py-4">
                                        <div className="font-semibold text-forest">{course.course_name}</div>
                                        <div className="text-xs text-charcoal/55 tabular">
                                            #{course.course_id}
                                            {course.category ? <> · <span className="font-medium text-botanical">{course.category}</span></> : null}
                                            {' '}· <span className="font-medium text-earth">{course.level || 'No level'}</span> · {course.duration || 'Self-paced'} · {formatDate(course.created_at)}
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 text-charcoal/75">
                                        {course.instructors?.length ? course.instructors.join(', ') : <span className="text-charcoal/40 text-xs">Unassigned</span>}
                                    </td>
                                    <td className="px-4 py-4 font-semibold text-forest tabular whitespace-nowrap">{formatPrice(course.price)}</td>
                                    <td className="px-4 py-4">
                                        <div className="flex items-center gap-2">
                                            <StatusBadge status={course.status} />
                                            <select
                                                className="h-8 px-2 rounded-lg border border-sage/80 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-leaf/30"
                                                value={String(course.status).toUpperCase()}
                                                disabled={updatingCourseId === course.course_id}
                                                onChange={(e) => handleCourseStatusChange(course, e.target.value)}
                                            >
                                                <option value="DRAFT">DRAFT</option>
                                                <option value="PUBLISHED">PUBLISHED</option>
                                                <option value="ARCHIVED">ARCHIVED</option>
                                            </select>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="inline-flex items-center justify-end gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setEditingCourse(course)}
                                                className="h-8 px-3 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1 transition"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteCourseTarget(course)}
                                                className="h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                Delete
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pagination
                pagination={coursesData.pagination}
                onPageChange={(nextPage) => {
                    setCoursePage(nextPage);
                    fetchCourses({ page: nextPage });
                }}
            />
        </section>
    );

    const renderUsersTable = ({ roleLabel, data, search, setSearch, status, setStatus, setPage, loading, onFetch, onAddClick }) => (
        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-display text-lg font-semibold text-forest">
                        {roleLabel === 'TEACHER' ? 'All Teachers' : 'All Students'}
                    </h3>
                    <p className="text-xs text-charcoal/65 mt-0.5">
                        {roleLabel === 'TEACHER'
                            ? 'Sign up teachers and grant or deny their platform access.'
                            : 'View all registered students and grant or deny access anytime.'}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <form
                        className="flex flex-wrap items-center gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            setPage(1);
                            onFetch({ page: 1, search, status });
                        }}
                    >
                        <div className="relative flex items-center">
                            <Search className="w-4 h-4 text-botanical/70 absolute left-3 pointer-events-none" />
                            <input
                                className="h-9 pl-9 pr-3 w-48 rounded-xl border border-sage/80 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-leaf/30"
                                placeholder="Search name or email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <select
                            className={`${selectClass} h-9 text-xs sm:text-sm`}
                            value={status}
                            onChange={(e) => {
                                setStatus(e.target.value);
                                setPage(1);
                                onFetch({ page: 1, search, status: e.target.value });
                            }}
                        >
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                            <option value="suspended">Suspended</option>
                        </select>
                        <button type="submit" className="h-9 px-3.5 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold transition">
                            Search
                        </button>
                    </form>
                    {onAddClick && (
                        <button
                            type="button"
                            onClick={onAddClick}
                            className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Sign Up Teacher
                        </button>
                    )}
                </div>
            </div>

            {loading ? (
                <SkeletonRows rows={4} cols={5} />
            ) : !data.items?.length ? (
                <EmptyState
                    icon={roleLabel === 'TEACHER' ? <GraduationCap className="w-6 h-6" /> : <Users className="w-6 h-6" />}
                    title={`No ${roleLabel === 'TEACHER' ? 'teachers' : 'students'} found`}
                    description="Try changing your search or status filter."
                />
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-cream/60 border-b border-sage/35 text-[11px] uppercase tracking-wider text-earth">
                            <tr>
                                <th className="text-left px-6 py-3 font-semibold">User</th>
                                <th className="text-left px-4 py-3 font-semibold">{roleLabel === 'TEACHER' ? 'Qualification & Courses' : 'Phone'}</th>
                                <th className="text-left px-4 py-3 font-semibold">Joined</th>
                                <th className="text-left px-4 py-3 font-semibold">Status</th>
                                <th className="text-right px-6 py-3 font-semibold">Access Control</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-sage/25">
                            {data.items.map((user) => (
                                <tr key={user.user_id} className="hover:bg-cream/35 transition">
                                    <td className="px-6 py-3.5">
                                        <div className="flex items-center gap-3 min-w-[200px]">
                                            <Avatar name={user.name} src={user.profile_picture} size="sm" />
                                            <div>
                                                <div className="font-semibold text-forest">{user.name}</div>
                                                <div className="text-xs text-charcoal/55">{user.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3.5">
                                        {roleLabel === 'TEACHER' ? (
                                            <div>
                                                <div className="text-charcoal">{user.qualification || '—'}</div>
                                                <div className="text-xs text-charcoal/55 tabular">{user.course_count ?? 0} active course(s)</div>
                                            </div>
                                        ) : (
                                            <span className="text-charcoal/70">{user.phone || '—'}</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3.5 text-xs text-charcoal/65 whitespace-nowrap">{formatDate(user.created_at)}</td>
                                    <td className="px-4 py-3.5">
                                        <div className="flex items-center gap-2">
                                            <StatusBadge status={user.status} />
                                            <select
                                                className="h-7 px-2 rounded-lg border border-sage/75 bg-white text-[11px] font-semibold text-forest focus:outline-none focus:ring-2 focus:ring-leaf/30"
                                                value={roleLabel}
                                                disabled={updatingRoleId === user.user_id}
                                                onChange={(e) => handleRoleChange(user, e.target.value)}
                                                title="Change user role"
                                            >
                                                <option value="STUDENT">STUDENT</option>
                                                <option value="TEACHER">TEACHER</option>
                                                <option value="ADMIN">ADMIN</option>
                                            </select>
                                        </div>
                                    </td>
                                    <td className="px-6 py-3.5 text-right">{renderAccessButtons(user, roleLabel)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pagination
                pagination={data.pagination}
                onPageChange={(nextPage) => {
                    setPage(nextPage);
                    onFetch({ page: nextPage });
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
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setProvisionModal('TEACHER')}
                        className="h-9 px-3.5 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold hidden sm:inline-flex items-center gap-1.5 transition"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        New Teacher
                    </button>
                    <button
                        type="button"
                        onClick={() => setProvisionModal('ADMIN')}
                        className="h-9 px-3.5 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold hidden md:inline-flex items-center gap-1.5 transition"
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Add Admin
                    </button>
                    <button
                        type="button"
                        onClick={handleRefreshAll}
                        className="h-9 w-9 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest inline-flex items-center justify-center transition"
                        aria-label="Refresh"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                </div>
            }
        >
            {activeNav === 'settings' && <SettingsPage />}
            {activeNav === 'courses' && renderCoursesTable()}

            {activeNav === 'students' && renderUsersTable({
                roleLabel: 'STUDENT',
                data: studentsData,
                search: studentSearch,
                setSearch: setStudentSearch,
                status: studentStatus,
                setStatus: setStudentStatus,
                setPage: setStudentPage,
                loading: loadingStudents,
                onFetch: fetchStudents
            })}

            {activeNav === 'teachers' && renderUsersTable({
                roleLabel: 'TEACHER',
                data: teachersData,
                search: teacherSearch,
                setSearch: setTeacherSearch,
                status: teacherStatus,
                setStatus: setTeacherStatus,
                setPage: setTeacherPage,
                loading: loadingTeachers,
                onFetch: fetchTeachers,
                onAddClick: () => setProvisionModal('TEACHER')
            })}

            {activeNav === 'overview' && (
                <div className="space-y-6">
                    <section className="relative overflow-hidden rounded-2xl bg-forest text-cream p-6 sm:p-8 shadow-organic flex flex-wrap items-center justify-between gap-4">
                        <div className="absolute -right-14 -top-14 w-64 h-64 rounded-full bg-leaf/25 blur-2xl pointer-events-none" />
                        <div className="relative space-y-1">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage">FloraBio Administration</p>
                            <h2 className="font-display text-2xl sm:text-3xl font-semibold">Platform Overview</h2>
                            <p className="text-sm text-mint/80">
                                Real counts from your MySQL database — manage courses, sign up teachers, add admins, and control access.
                            </p>
                        </div>
                        <div className="relative flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setProvisionModal('TEACHER')}
                                className="h-9 px-4 rounded-xl bg-cream hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                            >
                                <Plus className="w-4 h-4" />
                                Sign Up Teacher
                            </button>
                            <button
                                type="button"
                                onClick={() => setProvisionModal('ADMIN')}
                                className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-sage/35 text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                Add Admin
                            </button>
                        </div>
                    </section>

                    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <button type="button" onClick={() => setActiveNav('courses')} className="text-left bg-white border border-sage/50 hover:border-leaf rounded-2xl p-5 shadow-sm transition">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-charcoal/65">Total Courses</span>
                                <span className="w-8 h-8 rounded-lg bg-mint text-forest flex items-center justify-center"><BookOpen className="w-4 h-4" /></span>
                            </div>
                            <div className="font-display text-3xl font-semibold text-forest mt-3 tabular">{stats?.courses?.total ?? 0}</div>
                            <p className="text-xs text-charcoal/60 mt-1.5 tabular">
                                {stats?.courses?.published ?? 0} pub · {stats?.courses?.draft ?? 0} draft · {stats?.courses?.archived ?? 0} arch
                            </p>
                        </button>

                        <button type="button" onClick={() => setActiveNav('students')} className="text-left bg-white border border-sage/50 hover:border-leaf rounded-2xl p-5 shadow-sm transition">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-charcoal/65">Registered Students</span>
                                <span className="w-8 h-8 rounded-lg bg-leaf/15 text-botanical flex items-center justify-center"><Users className="w-4 h-4" /></span>
                            </div>
                            <div className="font-display text-3xl font-semibold text-forest mt-3 tabular">{stats?.students?.total ?? 0}</div>
                            <p className="text-xs text-charcoal/60 mt-1.5 tabular">
                                {stats?.students?.active ?? 0} active · {stats?.students?.suspended ?? 0} suspended
                            </p>
                        </button>

                        <button type="button" onClick={() => setActiveNav('teachers')} className="text-left bg-white border border-sage/50 hover:border-leaf rounded-2xl p-5 shadow-sm transition">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-charcoal/65">Teachers</span>
                                <span className="w-8 h-8 rounded-lg bg-[#f4eee3] text-earth flex items-center justify-center"><GraduationCap className="w-4 h-4" /></span>
                            </div>
                            <div className="font-display text-3xl font-semibold text-forest mt-3 tabular">{stats?.teachers?.total ?? 0}</div>
                            <p className="text-xs text-charcoal/60 mt-1.5 tabular">
                                {stats?.teachers?.active ?? 0} active · {stats?.teachers?.inactive ?? 0} inactive
                            </p>
                        </button>

                        <div className="bg-white border border-sage/50 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-charcoal/65">Admins</span>
                                <span className="w-8 h-8 rounded-lg bg-forest/10 text-forest flex items-center justify-center"><ShieldCheck className="w-4 h-4" /></span>
                            </div>
                            <div className="font-display text-3xl font-semibold text-forest mt-3 tabular">{stats?.admins?.total ?? 0}</div>
                            <p className="text-xs text-charcoal/60 mt-1.5 tabular">
                                {stats?.admins?.active ?? 0} active administrator(s)
                            </p>
                        </div>
                    </section>

                    {renderCoursesTable()}
                </div>
            )}

            <ProvisionUserModal
                open={Boolean(provisionModal)}
                roleType={provisionModal || 'TEACHER'}
                onClose={() => setProvisionModal(null)}
                onCreated={async () => {
                    await refreshDashboard();
                    await fetchTeachers();
                }}
            />

            <CourseEditModal
                open={Boolean(editingCourse)}
                course={editingCourse}
                onClose={() => setEditingCourse(null)}
                onSaved={() => fetchCourses()}
            />

            <ConfirmModal
                open={Boolean(accessTarget)}
                onClose={() => setAccessTarget(null)}
                onConfirm={handleConfirmAccessChange}
                busy={updatingAccess}
                danger={accessTarget?.nextStatus !== 'active'}
                title={
                    accessTarget?.nextStatus === 'active'
                        ? 'Grant account access?'
                        : accessTarget?.nextStatus === 'suspended'
                            ? 'Suspend account access?'
                            : 'Disable account access?'
                }
                description={
                    accessTarget?.nextStatus === 'active'
                        ? `Restore active access for ${accessTarget?.user?.name} (${accessTarget?.user?.email}).`
                        : `Set ${accessTarget?.user?.name} (${accessTarget?.user?.email}) to "${accessTarget?.nextStatus}". Their current session token will be revoked immediately.`
                }
                confirmLabel={
                    accessTarget?.nextStatus === 'active'
                        ? 'Grant Access'
                        : accessTarget?.nextStatus === 'suspended'
                            ? 'Suspend Account'
                            : 'Disable Account'
                }
            />
            <ConfirmModal
                open={Boolean(deleteCourseTarget)}
                onClose={() => !deletingCourse && setDeleteCourseTarget(null)}
                onConfirm={handleDeleteCourse}
                busy={deletingCourse}
                title="Delete Course?"
                description={`Are you sure you want to delete "${deleteCourseTarget?.course_name}"? This will permanently delete the course along with all its associated modules, lessons, materials, videos, and enrollments.`}
                confirmLabel="Delete Course"
                danger
            />
            <ConfirmModal
                open={Boolean(deleteTeacherTarget)}
                onClose={() => !deletingTeacher && setDeleteTeacherTarget(null)}
                onConfirm={handleDeleteTeacher}
                loading={deletingTeacher}
                title="Delete Teacher Account?"
                message={`Are you sure you want to permanently delete teacher "${deleteTeacherTarget?.name}" (${deleteTeacherTarget?.email})? This action cannot be undone.`}
                confirmLabel="Delete Teacher"
                danger
            />
        </DashboardLayout>
    );
};

export default AdminDashboard;
