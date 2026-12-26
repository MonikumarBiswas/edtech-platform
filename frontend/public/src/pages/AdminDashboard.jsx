import React, { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../services/api';
import { useAuth, useToast } from '../context/AuthContext';
import Layout from '../components/Layout';
import CourseEditModal from '../components/CourseEditModal';
import MaterialsPanel from '../components/MaterialsPanel';
import SettingsPage from './SettingsPage';
import {
    IconBook,
    IconDashboard,
    IconEdit,
    IconFile,
    IconPlus,
    IconRefresh,
    IconSearch,
    IconShield,
    IconTeacher,
    IconUsers
} from '../components/Icons';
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
    formatPrice
} from '../components/UI';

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

        if (!form.name.trim() || !form.email.trim()) {
            setError('Name and email are required.');
            return;
        }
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
                    ? 'Creates a verified teacher account with optional profile details.'
                    : 'Grants full administrator access to this account.'
            }
            footer={(
                <>
                    <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button type="submit" form="provision-user-form" className="btn btn-primary" disabled={saving}>
                        {saving && <span className="spinner spinner-sm" />}
                        {isTeacher ? 'Create Teacher' : 'Create Admin'}
                    </button>
                </>
            )}
        >
            <form id="provision-user-form" className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={handleSubmit}>
                {error && (
                    <div className="sm:col-span-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                        {error}
                    </div>
                )}

                <Field label="Full name" className="sm:col-span-2">
                    <input
                        className="input"
                        placeholder={isTeacher ? 'e.g. Alice Rahman' : 'e.g. Second Admin'}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        maxLength={100}
                        required
                    />
                </Field>

                <Field label="Email address">
                    <input
                        type="email"
                        className="input"
                        placeholder="name@edtech.com"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        required
                    />
                </Field>

                <Field label="Phone" optional>
                    <input
                        className="input"
                        placeholder="01711112222"
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        maxLength={20}
                    />
                </Field>

                <Field label="Temporary password" hint="Min 8 characters">
                    <PasswordInput
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        autoComplete="new-password"
                        required
                    />
                </Field>

                <Field label="Initial status">
                    <select
                        className="select"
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
                        className="input"
                        placeholder="https://example.com/photo.jpg"
                        value={form.profile_picture}
                        onChange={(e) => setForm((f) => ({ ...f, profile_picture: e.target.value }))}
                        maxLength={500}
                    />
                </Field>

                {isTeacher && (
                    <>
                        <Field label="Qualification" optional className="sm:col-span-2">
                            <input
                                className="input"
                                placeholder="e.g. MSc in Computer Science"
                                value={form.qualification}
                                onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))}
                                maxLength={255}
                            />
                        </Field>
                        <Field label="Biography" optional className="sm:col-span-2">
                            <textarea
                                className="textarea"
                                placeholder="Short instructor bio..."
                                value={form.biography}
                                onChange={(e) => setForm((f) => ({ ...f, biography: e.target.value }))}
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

    const [activeNav, setActiveNav] = useState('overview');
    const [stats, setStats] = useState(dashboard?.stats || {});

    // Courses state
    const [coursesData, setCoursesData] = useState(dashboard?.courses || EMPTY_PAGE);
    const [courseSearch, setCourseSearch] = useState('');
    const [courseStatus, setCourseStatus] = useState('');
    const [coursePage, setCoursePage] = useState(1);
    const [loadingCourses, setLoadingCourses] = useState(false);

    // Students state
    const [studentsData, setStudentsData] = useState(dashboard?.students || EMPTY_PAGE);
    const [studentSearch, setStudentSearch] = useState('');
    const [studentStatus, setStudentStatus] = useState('');
    const [studentPage, setStudentPage] = useState(1);
    const [loadingStudents, setLoadingStudents] = useState(false);

    // Teachers state
    const [teachersData, setTeachersData] = useState(dashboard?.teachers || EMPTY_PAGE);
    const [teacherSearch, setTeacherSearch] = useState('');
    const [teacherStatus, setTeacherStatus] = useState('');
    const [teacherPage, setTeacherPage] = useState(1);
    const [loadingTeachers, setLoadingTeachers] = useState(false);

    // Modals
    const [provisionModal, setProvisionModal] = useState(null); // 'TEACHER' | 'ADMIN' | null
    const [editingCourse, setEditingCourse] = useState(null);
    const [accessTarget, setAccessTarget] = useState(null); // { user, nextStatus, roleLabel }
    const [updatingAccess, setUpdatingAccess] = useState(false);
    const [updatingCourseId, setUpdatingCourseId] = useState(null);

    useEffect(() => {
        if (dashboard?.stats) setStats(dashboard.stats);
        if (dashboard?.courses && !courseSearch && !courseStatus && coursePage === 1) {
            setCoursesData(dashboard.courses);
        }
        if (dashboard?.students && !studentSearch && !studentStatus && studentPage === 1) {
            setStudentsData(dashboard.students);
        }
        if (dashboard?.teachers && !teacherSearch && !teacherStatus && teacherPage === 1) {
            setTeachersData(dashboard.teachers);
        }
    }, [dashboard]);

    const fetchCourses = useCallback(async ({ page = coursePage, search = courseSearch, status = courseStatus } = {}) => {
        setLoadingCourses(true);
        try {
            const res = await adminApi.getCourses({ page, limit: 10, search, status });
            setCoursesData(res.data);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setLoadingCourses(false);
        }
    }, [coursePage, courseSearch, courseStatus, toast]);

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
            toast.success(`Course "${course.course_name}" set to ${nextStatus}.`);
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
                    : `${accessTarget.user.name} access updated to ${accessTarget.nextStatus}.`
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
        { key: 'overview', label: 'Overview', icon: <IconDashboard size={18} /> },
        { key: 'courses', label: 'All Courses', icon: <IconBook size={18} />, badge: stats?.courses?.total ?? 0 },
        { key: 'students', label: 'Students', icon: <IconUsers size={18} />, badge: stats?.students?.total ?? 0 },
        { key: 'teachers', label: 'Teachers', icon: <IconTeacher size={18} />, badge: stats?.teachers?.total ?? 0 },
        { key: 'materials', label: 'Materials', icon: <IconFile size={18} /> }
    ];

    const titles = {
        overview: 'Admin Control Center',
        courses: 'All Courses',
        students: 'All Students',
        teachers: 'All Teachers',
        materials: 'Course Materials',
        settings: 'Account Settings'
    };

    const renderAccessButtons = (user, roleLabel) => {
        const current = String(user.status).toLowerCase();
        return (
            <div className="row-actions">
                {current !== 'active' && (
                    <button
                        type="button"
                        className="btn btn-success-soft btn-sm"
                        onClick={() => setAccessTarget({ user, nextStatus: 'active', roleLabel })}
                    >
                        Grant Access
                    </button>
                )}
                {current !== 'inactive' && (
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setAccessTarget({ user, nextStatus: 'inactive', roleLabel })}
                    >
                        Disable
                    </button>
                )}
                {current !== 'suspended' && (
                    <button
                        type="button"
                        className="btn btn-danger-soft btn-sm"
                        onClick={() => setAccessTarget({ user, nextStatus: 'suspended', roleLabel })}
                    >
                        Deny / Suspend
                    </button>
                )}
            </div>
        );
    };

    const renderCoursesTable = () => (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-semibold text-slate-900">All Courses</h3>
                    <p className="text-xs text-slate-500 mt-0.5">View courses and control Draft / Published / Archived status.</p>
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
                        <span className="absolute left-3 text-slate-400 pointer-events-none"><IconSearch size={14} /></span>
                        <input
                            className="h-9 pl-9 pr-3 w-52 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
                            placeholder="Search courses..."
                            value={courseSearch}
                            onChange={(e) => setCourseSearch(e.target.value)}
                        />
                    </div>
                    <select
                        className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
                        value={courseStatus}
                        onChange={(e) => {
                            setCourseStatus(e.target.value);
                            setCoursePage(1);
                            fetchCourses({ page: 1, search: courseSearch, status: e.target.value });
                        }}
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
                <SkeletonRows rows={4} cols={5} />
            ) : !coursesData.items?.length ? (
                <EmptyState
                    icon={<IconBook size={24} />}
                    title="No courses found"
                    description="No courses match your current search or filter."
                />
            ) : (
                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                <th>Course</th>
                                <th>Instructor(s)</th>
                                <th>Price</th>
                                <th>Status Control</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {coursesData.items.map((course) => (
                                <tr key={course.course_id}>
                                    <td>
                                        <div className="cell-primary">{course.course_name}</div>
                                        <div className="cell-secondary tabular">
                                            #{course.course_id} · {course.duration || 'Self-paced'} · {formatDate(course.created_at)}
                                        </div>
                                    </td>
                                    <td>
                                        {course.instructors?.length > 0 ? (
                                            <span className="text-sm text-slate-700">{course.instructors.join(', ')}</span>
                                        ) : (
                                            <span className="text-xs text-slate-400">Unassigned</span>
                                        )}
                                    </td>
                                    <td className="tabular font-medium">{formatPrice(course.price)}</td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <StatusBadge status={course.status} />
                                            <select
                                                className="h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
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
                                    <td>
                                        <div className="row-actions">
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => setEditingCourse(course)}
                                            >
                                                <IconEdit size={14} />
                                                Edit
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
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-semibold text-slate-900">
                        {roleLabel === 'TEACHER' ? 'All Teachers' : 'All Students'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {roleLabel === 'TEACHER'
                            ? 'Sign up teachers and grant or deny their platform access.'
                            : 'Inspect student accounts and grant or deny access anytime.'}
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
                            <span className="absolute left-3 text-slate-400 pointer-events-none"><IconSearch size={14} /></span>
                            <input
                                className="h-9 pl-9 pr-3 w-48 sm:w-56 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
                                placeholder="Search name or email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <select
                            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600"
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
                        <button type="submit" className="btn btn-secondary btn-sm">Search</button>
                    </form>
                    {onAddClick && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={onAddClick}>
                            <IconPlus size={14} />
                            Sign Up Teacher
                        </button>
                    )}
                </div>
            </div>

            {loading ? (
                <SkeletonRows rows={4} cols={5} />
            ) : !data.items?.length ? (
                <EmptyState
                    icon={roleLabel === 'TEACHER' ? <IconTeacher size={24} /> : <IconUsers size={24} />}
                    title={`No ${roleLabel === 'TEACHER' ? 'teachers' : 'students'} found`}
                    description="Try changing your search or status filter."
                    action={onAddClick && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={onAddClick}>
                            <IconPlus size={14} />
                            Sign Up Teacher
                        </button>
                    )}
                />
            ) : (
                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                <th>User</th>
                                <th>{roleLabel === 'TEACHER' ? 'Qualification & Courses' : 'Phone'}</th>
                                <th>Joined</th>
                                <th>Access Status</th>
                                <th style={{ textAlign: 'right' }}>Access Control</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.items.map((user) => (
                                <tr key={user.user_id}>
                                    <td>
                                        <div className="cell-user">
                                            <Avatar name={user.name} src={user.profile_picture} size="sm" />
                                            <div>
                                                <div className="cell-primary">{user.name}</div>
                                                <div className="cell-secondary">{user.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        {roleLabel === 'TEACHER' ? (
                                            <div>
                                                <div className="text-sm text-slate-800">{user.qualification || '—'}</div>
                                                <div className="cell-secondary tabular">
                                                    {user.course_count ?? 0} active course(s)
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-sm text-slate-600">{user.phone || '—'}</span>
                                        )}
                                    </td>
                                    <td className="text-sm text-slate-600 whitespace-nowrap">{formatDate(user.created_at)}</td>
                                    <td><StatusBadge status={user.status} /></td>
                                    <td>{renderAccessButtons(user, roleLabel)}</td>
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
        <Layout
            title={titles[activeNav]}
            navItems={navItems}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            headerActions={
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        className="btn btn-primary btn-sm hidden sm:inline-flex"
                        onClick={() => setProvisionModal('TEACHER')}
                    >
                        <IconPlus size={14} />
                        New Teacher
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm hidden md:inline-flex"
                        onClick={() => setProvisionModal('ADMIN')}
                    >
                        <IconShield size={14} />
                        Add Admin
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleRefreshAll}>
                        <IconRefresh size={14} />
                    </button>
                </div>
            }
        >
            {activeNav === 'settings' && <SettingsPage />}
            {activeNav === 'materials' && <MaterialsPanel />}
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
                    {/* Quick Action Banner */}
                    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-brand-950 via-brand-900 to-brand-700 text-white p-6 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Platform Overview</h2>
                            <p className="text-sm text-indigo-100/85">
                                Manage courses, sign up teachers, add fellow admins, and control account access.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                className="h-9 px-4 rounded-xl bg-white text-brand-900 hover:bg-indigo-50 text-sm font-semibold inline-flex items-center gap-2 transition"
                                onClick={() => setProvisionModal('TEACHER')}
                            >
                                <IconPlus size={15} />
                                Sign Up Teacher
                            </button>
                            <button
                                type="button"
                                className="h-9 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition"
                                onClick={() => setProvisionModal('ADMIN')}
                            >
                                <IconShield size={15} />
                                Add Admin
                            </button>
                        </div>
                    </section>

                    {/* Stat Cards */}
                    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <button
                            type="button"
                            onClick={() => setActiveNav('courses')}
                            className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 shadow-sm transition"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Total Courses</span>
                                <span className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                                    <IconBook size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">{stats?.courses?.total ?? 0}</div>
                            <div className="text-xs text-slate-500 mt-2 flex gap-2 flex-wrap tabular">
                                <span className="text-emerald-700 font-medium">{stats?.courses?.published ?? 0} pub</span>
                                <span className="text-amber-700 font-medium">{stats?.courses?.draft ?? 0} draft</span>
                                <span>{stats?.courses?.archived ?? 0} arch</span>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveNav('students')}
                            className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 shadow-sm transition"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Students</span>
                                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <IconUsers size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">{stats?.students?.total ?? 0}</div>
                            <div className="text-xs text-slate-500 mt-2 flex gap-2 flex-wrap tabular">
                                <span className="text-emerald-700 font-medium">{stats?.students?.active ?? 0} active</span>
                                <span className="text-rose-700 font-medium">{stats?.students?.suspended ?? 0} susp</span>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveNav('teachers')}
                            className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 shadow-sm transition"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Teachers</span>
                                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                                    <IconTeacher size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">{stats?.teachers?.total ?? 0}</div>
                            <div className="text-xs text-slate-500 mt-2 flex gap-2 flex-wrap tabular">
                                <span className="text-emerald-700 font-medium">{stats?.teachers?.active ?? 0} active</span>
                                <span>{stats?.teachers?.inactive ?? 0} inact</span>
                            </div>
                        </button>

                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500">Admins</span>
                                <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                                    <IconShield size={16} />
                                </span>
                            </div>
                            <div className="text-3xl font-bold text-slate-900 mt-3 tabular">{stats?.admins?.total ?? 0}</div>
                            <div className="text-xs text-slate-500 mt-2 tabular">
                                {stats?.admins?.active ?? 0} active administrator(s)
                            </div>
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
                title={
                    accessTarget?.nextStatus === 'active'
                        ? 'Grant account access?'
                        : accessTarget?.nextStatus === 'suspended'
                            ? 'Suspend account access?'
                            : 'Disable account access?'
                }
                description={
                    accessTarget?.nextStatus === 'active'
                        ? `Restore active access for ${accessTarget?.user?.name} (${accessTarget?.user?.email}). They will be able to sign in again.`
                        : `Set ${accessTarget?.user?.name} (${accessTarget?.user?.email}) to "${accessTarget?.nextStatus}". Their current login token will be revoked immediately.`
                }
                confirmLabel={
                    accessTarget?.nextStatus === 'active'
                        ? 'Grant Access'
                        : accessTarget?.nextStatus === 'suspended'
                            ? 'Suspend Account'
                            : 'Disable Account'
                }
                confirmVariant={accessTarget?.nextStatus === 'active' ? 'btn-primary' : 'btn-danger'}
            />
        </Layout>
    );
};

export default AdminDashboard;
