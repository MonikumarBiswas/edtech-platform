import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, Clock, ExternalLink, RefreshCw, User } from 'lucide-react';
import { courseApi } from '../../api/courseApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import SettingsPage from './SettingsPage';
import { getCourseThumbnail } from '../../data/botanicalData';
import { Avatar, EmptyState, StatusBadge, formatDate } from '../../components/common/BotanicalUI';

const StudentDashboard = () => {
    const { profile, roles, refreshDashboard } = useAuth();
    const toast = useToast();
    const [searchParams] = useSearchParams();
    const [activeNav, setActiveNav] = useState(searchParams.get('tab') === 'settings' ? 'settings' : 'profile');
    const [refreshing, setRefreshing] = useState(false);
    const [accessedCourses, setAccessedCourses] = useState([]);
    const [loadingCourses, setLoadingCourses] = useState(true);

    const loadAccessedCourses = useCallback(async () => {
        setLoadingCourses(true);
        try {
            const res = await courseApi.getStudentAccessedCourses();
            setAccessedCourses(res?.data || []);
        } catch {
            setAccessedCourses([]);
        } finally {
            setLoadingCourses(false);
        }
    }, []);

    useEffect(() => {
        loadAccessedCourses();
    }, [loadAccessedCourses]);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await Promise.all([refreshDashboard(), loadAccessedCourses()]);
            toast.success('Profile refreshed.');
        } catch (err) {
            toast.error(err.message);
        } finally {
            setRefreshing(false);
        }
    };

    const navItems = [
        { key: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
        { key: 'courses', label: 'My Courses', icon: <BookOpen className="w-4 h-4" />, badge: accessedCourses.length }
    ];

    const infoItems = [
        { label: 'Student ID', value: `#${profile?.user_id ?? '—'}` },
        { label: 'Full Name', value: profile?.name || '—' },
        { label: 'Email Address', value: profile?.email || '—' },
        { label: 'Phone Number', value: profile?.phone || 'Not provided', muted: !profile?.phone },
        { label: 'Account Status', value: <StatusBadge status={profile?.status} /> },
        { label: 'Assigned Roles', value: (roles || []).join(', ') || 'STUDENT' },
        {
            label: 'Email Verification',
            value: profile?.email_verified_at ? (
                <span className="inline-flex items-center gap-1.5 text-botanical font-medium">
                    <CheckCircle2 className="w-4 h-4 text-leaf" />
                    Verified on {formatDate(profile.email_verified_at)}
                </span>
            ) : 'Pending verification'
        },
        {
            label: 'Phone Verification',
            value: profile?.phone_verified_at
                ? `Verified on ${formatDate(profile.phone_verified_at)}`
                : 'Not verified',
            muted: !profile?.phone_verified_at
        },
        { label: 'Member Since', value: formatDate(profile?.created_at) }
    ];

    return (
        <DashboardLayout
            title={activeNav === 'settings' ? 'Account Settings' : 'Student Profile'}
            navItems={navItems}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            headerActions={
                <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="h-9 px-3.5 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            }
        >
            {activeNav === 'settings' ? (
                <SettingsPage />
            ) : activeNav === 'courses' ? (
                <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex items-center justify-between">
                        <div>
                            <h3 className="font-display text-lg font-semibold text-forest">My Courses</h3>
                            <p className="text-xs text-charcoal/65 mt-0.5">
                                Courses you have accessed appear here for quick continuation.
                            </p>
                        </div>
                        <Link
                            to="/courses"
                            className="h-8 px-3 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                            Browse Courses
                        </Link>
                    </div>
                    <div className="p-6">
                        {loadingCourses ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {[1, 2, 3].map((n) => (
                                    <div key={n} className="skeleton h-52 rounded-xl" />
                                ))}
                            </div>
                        ) : accessedCourses.length === 0 ? (
                            <EmptyState
                                icon={<BookOpen className="w-6 h-6" />}
                                title="No courses accessed yet"
                                description="Explore available courses and enter an access token if required to start learning."
                                action={
                                    <Link
                                        to="/courses"
                                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                    >
                                        Browse Courses
                                    </Link>
                                }
                            />
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                                {accessedCourses.map((course) => (
                                    <article
                                        key={course.course_id}
                                        className="bg-white border border-sage/50 hover:border-leaf rounded-2xl overflow-hidden shadow-sm hover:shadow-organic transition flex flex-col"
                                    >
                                        <div className="h-36 bg-mint/40 relative">
                                            <img
                                                src={getCourseThumbnail(course)}
                                                alt={course.course_name}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="p-4 flex-1 flex flex-col gap-2">
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-botanical">
                                                {course.category || 'Course'}{course.level ? ` · ${course.level}` : ''}
                                            </span>
                                            <h4 className="font-display text-base font-semibold text-forest line-clamp-2">
                                                {course.course_name}
                                            </h4>
                                            {course.teacher_name && (
                                                <p className="text-xs text-charcoal/65">
                                                    Instructor: <span className="font-medium text-forest">{course.teacher_name}</span>
                                                </p>
                                            )}
                                            <div className="pt-2 mt-auto border-t border-sage/30 flex items-center justify-between text-[11px] text-charcoal/60">
                                                <span className="inline-flex items-center gap-1">
                                                    <Clock className="w-3 h-3" />
                                                    {formatDate(course.last_accessed_at)}
                                                </span>
                                                <Link
                                                    to={`/courses/${course.course_id}`}
                                                    className="text-botanical hover:text-forest font-semibold inline-flex items-center gap-1"
                                                >
                                                    Open Course <ExternalLink className="w-3 h-3" />
                                                </Link>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            ) : (
                <div className="space-y-6">
                    <section className="relative overflow-hidden bg-forest text-cream rounded-2xl p-6 sm:p-8 shadow-organic">
                        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-leaf/25 blur-2xl pointer-events-none" />
                        <div className="relative flex flex-wrap items-center justify-between gap-5">
                            <div className="flex items-center gap-5 min-w-0">
                                <Avatar name={profile?.name} src={profile?.profile_picture} size="xl" />
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage">
                                        FloraBio Student
                                    </p>
                                    <h2 className="font-display text-2xl sm:text-3xl font-semibold truncate mt-0.5">
                                        {profile?.name}
                                    </h2>
                                    <p className="text-sm text-mint/80 truncate mt-0.5">{profile?.email}</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-3">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-mint/15 border border-sage/35 text-mint">
                                            STUDENT
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-leaf/35 border border-sage/35 text-white capitalize">
                                            {profile?.status}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveNav('settings')}
                                className="h-9 px-4 rounded-xl bg-cream hover:bg-mint text-forest text-xs font-semibold transition"
                            >
                                Edit Profile
                            </button>
                        </div>
                    </section>

                    <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-sage/35 bg-cream/40">
                            <h3 className="font-display text-lg font-semibold text-forest">Basic Information</h3>
                            <p className="text-xs text-charcoal/65 mt-0.5">
                                Verified personal details from your FloraBio student account.
                            </p>
                        </div>
                        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {infoItems.map((item) => (
                                <div
                                    key={item.label}
                                    className="rounded-xl bg-cream/55 border border-sage/40 p-4 flex flex-col gap-1.5"
                                >
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-earth">
                                        {item.label}
                                    </span>
                                    <span className={`text-sm break-words ${item.muted ? 'text-charcoal/45' : 'text-forest font-medium'}`}>
                                        {item.value}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            )}
        </DashboardLayout>
    );
};

export default StudentDashboard;
