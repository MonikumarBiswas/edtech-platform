import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    BookOpen,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    Download,
    ExternalLink,
    FileText,
    Film,
    Layers,
    Lock,
    Menu,
    PlayCircle,
    User,
    X
} from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { courseApi } from '../../api/courseApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getCourseThumbnail } from '../../data/botanicalData';
import { Avatar, EmptyState, formatBytes, formatDate, formatPrice } from '../../components/common/BotanicalUI';

const formatDuration = (seconds) => {
    const s = Number(seconds) || 0;
    if (s <= 0) return null;
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    return `${secs}s`;
};

const CourseDetailsPage = () => {
    const { courseId } = useParams();
    const { isAuthenticated } = useAuth();
    const toast = useToast();

    const [course, setCourse] = useState(null);
    const [hierarchy, setHierarchy] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [accessRestricted, setAccessRestricted] = useState(false);

    // Curriculum accordion state
    const [expandedModules, setExpandedModules] = useState({});

    // Learning mode state: { moduleId, lessonId } | null
    const [activeLessonRef, setActiveLessonRef] = useState(null);
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const [downloadingId, setDownloadingId] = useState(null);
    const [accessTokenInput, setAccessTokenInput] = useState('');
    const [verifyingToken, setVerifyingToken] = useState(false);
    const [tokenError, setTokenError] = useState('');

    const loadCourse = useCallback(async () => {
        setLoading(true);
        setError('');
        setAccessRestricted(false);
        try {
            // Load public overview (includes instructor details, syllabus, pricing)
            const pubRes = await publicApi.getCourseDetails(courseId);
            const pubData = pubRes?.data || null;
            setCourse(pubData);

            // Load authenticated course hierarchy (modules -> lessons -> materials/videos)
            if (isAuthenticated) {
                try {
                    const authRes = await courseApi.getCourseDetails(courseId);
                    setHierarchy(authRes?.data || null);
                } catch (authErr) {
                    if (authErr.status === 403) {
                        setAccessRestricted(true);
                    }
                    setHierarchy(null);
                }
            }
        } catch (err) {
            setError(err.message || 'Failed to load course details.');
        } finally {
            setLoading(false);
        }
    }, [courseId, isAuthenticated]);

    useEffect(() => {
        loadCourse();
    }, [loadCourse]);

    const handleVerifyAccessToken = async (e) => {
        e.preventDefault();
        if (!accessTokenInput.trim()) {
            setTokenError('Please enter the course access token.');
            return;
        }
        setVerifyingToken(true);
        setTokenError('');
        try {
            await courseApi.verifyCourseAccess(courseId, accessTokenInput.trim());
            toast.success('Course unlocked! You now have full access.');
            setAccessTokenInput('');
            await loadCourse();
        } catch (err) {
            setTokenError(err.message || 'Invalid access token.');
        } finally {
            setVerifyingToken(false);
        }
    };

    const modules = hierarchy?.modules || course?.modules || [];
    const totalLessons = modules.reduce((sum, m) => sum + (m.lessons?.length || 0), 0);

    const toggleModule = (moduleId) => {
        setExpandedModules((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
    };

    const openLesson = (moduleId, lessonId) => {
        setActiveLessonRef({ moduleId, lessonId });
        setExpandedModules((prev) => ({ ...prev, [moduleId]: true }));
        setMobileSidebarOpen(false);
    };

    const activeModule = activeLessonRef
        ? modules.find((m) => m.module_id === activeLessonRef.moduleId) || null
        : null;
    const activeLesson = activeModule
        ? (activeModule.lessons || []).find((l) => l.lesson_id === activeLessonRef?.lessonId) || null
        : null;

    const handleDownloadMaterial = async (mat) => {
        if (!activeModule || !activeLesson) return;
        setDownloadingId(mat.material_id);
        try {
            await courseApi.downloadLessonMaterial(
                courseId,
                activeModule.module_id,
                activeLesson.lesson_id,
                mat.material_id,
                mat.title
            );
        } catch (err) {
            toast.error(err.message || 'Failed to download material.');
        } finally {
            setDownloadingId(null);
        }
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
                <div className="skeleton h-56 w-full rounded-2xl" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 skeleton h-96 rounded-2xl" />
                    <div className="skeleton h-80 rounded-2xl" />
                </div>
            </div>
        );
    }

    if (error || !course) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
                <h2 className="font-display text-2xl font-semibold text-forest">Course Unavailable</h2>
                <p className="text-sm text-charcoal/70">{error || 'The requested course could not be found.'}</p>
                <Link
                    to="/courses"
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-forest text-cream text-sm font-semibold"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Browse Courses
                </Link>
            </div>
        );
    }

    // =========================================================================
    // HIERARCHICAL LEARNING VIEW (Sidebar + Lesson Video & Materials)
    // =========================================================================
    if (activeModule && activeLesson) {
        const materials = activeLesson.materials || [];
        const video = activeLesson.video || null;
        const lessonDuration = formatDuration(activeLesson.duration_seconds);

        const SidebarContent = (
            <div className="flex flex-col h-full">
                <div className="p-4 border-b border-sage/35 bg-cream/50 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-botanical">
                            Course Curriculum
                        </p>
                        <h3 className="font-display text-sm font-semibold text-forest truncate">
                            {course.course_name}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(false)}
                        className="lg:hidden p-1.5 rounded-lg hover:bg-mint text-charcoal"
                        aria-label="Close sidebar"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {modules.map((mod) => {
                        const isExpanded = Boolean(expandedModules[mod.module_id]);
                        const isModActive = mod.module_id === activeModule.module_id;
                        const lessons = mod.lessons || [];
                        return (
                            <div
                                key={mod.module_id}
                                className={`rounded-xl border transition ${
                                    isModActive ? 'border-botanical/40 bg-mint/20' : 'border-sage/40 bg-white'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => toggleModule(mod.module_id)}
                                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left"
                                >
                                    <div className="min-w-0">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-botanical block">
                                            Module {mod.position}
                                        </span>
                                        <span className="text-xs font-semibold text-forest line-clamp-1">
                                            {mod.title}
                                        </span>
                                    </div>
                                    {isExpanded ? (
                                        <ChevronDown className="w-4 h-4 text-forest shrink-0" />
                                    ) : (
                                        <ChevronRight className="w-4 h-4 text-charcoal/50 shrink-0" />
                                    )}
                                </button>

                                {isExpanded && (
                                    <ul className="px-2 pb-2 space-y-1 border-t border-sage/25 pt-1.5">
                                        {lessons.map((lesson) => {
                                            const isSelected = lesson.lesson_id === activeLesson.lesson_id;
                                            const dur = formatDuration(lesson.duration_seconds);
                                            return (
                                                <li key={lesson.lesson_id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => openLesson(mod.module_id, lesson.lesson_id)}
                                                        className={`w-full px-2.5 py-2 rounded-lg text-left flex items-start gap-2 transition ${
                                                            isSelected
                                                                ? 'bg-forest text-cream shadow-xs'
                                                                : 'hover:bg-mint/50 text-charcoal'
                                                        }`}
                                                    >
                                                        <PlayCircle
                                                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                                                isSelected ? 'text-mint' : 'text-botanical'
                                                            }`}
                                                        />
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-xs font-medium leading-snug line-clamp-2">
                                                                {lesson.position}. {lesson.title}
                                                            </p>
                                                            {dur && (
                                                                <span
                                                                    className={`text-[10px] mt-0.5 block ${
                                                                        isSelected ? 'text-mint/80' : 'text-charcoal/55'
                                                                    }`}
                                                                >
                                                                    {dur}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        );

        return (
            <div className="min-h-screen bg-cream/40">
                {/* Top Learning Bar */}
                <div className="bg-forest text-cream border-b border-sage/20 sticky top-0 z-30">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setMobileSidebarOpen(true)}
                                className="lg:hidden p-2 rounded-lg bg-white/10 hover:bg-white/20 text-cream"
                                aria-label="Open curriculum sidebar"
                            >
                                <Menu className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveLessonRef(null)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-mint hover:text-white transition shrink-0"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Course Overview
                            </button>
                            <span className="text-mint/40 hidden sm:inline">|</span>
                            <span className="text-sm font-medium truncate hidden sm:inline">
                                {course.course_name}
                            </span>
                        </div>
                        <span className="text-xs text-mint/85 hidden md:inline truncate">
                            Module {activeModule.position} · Lesson {activeLesson.position}
                        </span>
                    </div>
                </div>

                {/* Mobile Drawer */}
                {mobileSidebarOpen && (
                    <div className="fixed inset-0 z-50 lg:hidden flex">
                        <div
                            className="fixed inset-0 bg-black/40"
                            onClick={() => setMobileSidebarOpen(false)}
                        />
                        <aside className="relative w-80 max-w-[85vw] bg-white h-full shadow-xl z-10">
                            {SidebarContent}
                        </aside>
                    </div>
                )}

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Desktop Sticky Sidebar */}
                        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden sticky top-20 max-h-[calc(100vh-6rem)]">
                            {SidebarContent}
                        </aside>

                        {/* Main Lesson Content */}
                        <main className="lg:col-span-8 xl:col-span-9 space-y-6">
                            {/* Lesson Video Player */}
                            {video ? (
                                <section className="bg-black rounded-2xl overflow-hidden shadow-organic border border-sage/40 aspect-video">
                                    <video
                                        key={video.video_asset_id}
                                        src={courseApi.getVideoStreamUrl(video.video_asset_id)}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="w-full h-full"
                                    />
                                </section>
                            ) : (
                                <section className="bg-white border border-sage/50 rounded-2xl p-8 text-center">
                                    <Film className="w-8 h-8 text-charcoal/35 mx-auto mb-2" />
                                    <p className="text-sm font-medium text-charcoal/70">
                                        No video lecture attached to this lesson.
                                    </p>
                                </section>
                            )}

                            {/* Lesson Info */}
                            <section className="bg-white border border-sage/50 rounded-2xl p-6 shadow-sm space-y-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="px-2.5 py-0.5 rounded-full bg-mint text-forest font-semibold">
                                        Module {activeModule.position}: {activeModule.title}
                                    </span>
                                    {lessonDuration && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-cream border border-sage/60 text-charcoal/75 inline-flex items-center gap-1">
                                            <Clock className="w-3 h-3 text-botanical" />
                                            {lessonDuration}
                                        </span>
                                    )}
                                </div>
                                <h1 className="font-display text-2xl font-semibold text-forest">
                                    {activeLesson.position}. {activeLesson.title}
                                </h1>
                                {activeLesson.description && (
                                    <p className="text-sm text-charcoal/75 leading-relaxed">
                                        {activeLesson.description}
                                    </p>
                                )}
                            </section>

                            {/* Lesson Materials (PDF / Documents) */}
                            <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                                <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-8 h-8 rounded-lg bg-mint text-forest flex items-center justify-center">
                                            <FileText className="w-4 h-4" />
                                        </span>
                                        <div>
                                            <h2 className="font-display text-base font-semibold text-forest">
                                                Lesson Materials
                                            </h2>
                                            <p className="text-[11px] text-charcoal/60">
                                                {materials.length} {materials.length === 1 ? 'resource' : 'resources'} for this lesson
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-5">
                                    {materials.length === 0 ? (
                                        <EmptyState
                                            icon={<FileText className="w-5 h-5" />}
                                            title="No materials for this lesson"
                                            description="The instructor has not uploaded any PDFs or documents for this lesson yet."
                                        />
                                    ) : (
                                        <ul className="space-y-2.5">
                                            {materials.map((mat) => (
                                                <li
                                                    key={mat.material_id}
                                                    className="p-3.5 rounded-xl border border-sage/45 bg-cream/25 hover:bg-white transition flex items-center justify-between gap-3"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <span className="w-9 h-9 rounded-lg bg-mint/70 text-forest flex items-center justify-center shrink-0">
                                                            <FileText className="w-4 h-4" />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold text-forest truncate">
                                                                {mat.title}
                                                            </p>
                                                            <p className="text-[11px] text-charcoal/60">
                                                                {mat.file_type || 'Document'}
                                                                {mat.file_size ? ` · ${formatBytes(mat.file_size)}` : ''}
                                                                {mat.uploaded_at ? ` · ${formatDate(mat.uploaded_at)}` : ''}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownloadMaterial(mat)}
                                                        disabled={downloadingId === mat.material_id}
                                                        className="h-8 px-3 rounded-lg bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
                                                    >
                                                        <Download className="w-3.5 h-3.5" />
                                                        {downloadingId === mat.material_id ? 'Downloading...' : 'Download'}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </section>
                        </main>
                    </div>
                </div>
            </div>
        );
    }

    // =========================================================================
    // COURSE DETAILS OVERVIEW (Hero + 2-Column Layout)
    // =========================================================================
    const instructor = course.instructor || (course.instructors && course.instructors[0]) || null;

    return (
        <div className="min-h-screen bg-cream/40 pb-16">
            {/* Dark Green Hero Section */}
            <section className="bg-forest text-cream py-10 sm:py-14 border-b border-sage/20">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Link
                        to="/courses"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-mint hover:text-white mb-6 transition"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to Courses
                    </Link>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                        <div className="lg:col-span-8 space-y-4">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                {course.category && (
                                    <span className="px-3 py-1 rounded-full bg-leaf/30 border border-sage/30 text-mint font-semibold uppercase tracking-wider">
                                        {course.category}
                                    </span>
                                )}
                                {course.level && (
                                    <span className="px-3 py-1 rounded-full bg-white/10 text-cream font-medium">
                                        {course.level}
                                    </span>
                                )}
                                {course.duration && (
                                    <span className="px-3 py-1 rounded-full bg-white/10 text-cream inline-flex items-center gap-1">
                                        <Clock className="w-3.5 h-3.5 text-mint" />
                                        {course.duration}
                                    </span>
                                )}
                            </div>

                            <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">
                                {course.course_name}
                            </h1>

                            <p className="text-sm sm:text-base text-mint/85 max-w-3xl leading-relaxed">
                                {course.description || 'Explore this structured course with modules, lessons, and downloadable resources.'}
                            </p>

                            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-mint/80">
                                <span className="inline-flex items-center gap-1.5">
                                    <Layers className="w-4 h-4 text-mint" />
                                    <strong className="text-white tabular">{modules.length}</strong> Modules
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <PlayCircle className="w-4 h-4 text-mint" />
                                    <strong className="text-white tabular">{totalLessons}</strong> Lessons
                                </span>
                            </div>
                        </div>

                        <div className="lg:col-span-4">
                            <div className="rounded-2xl overflow-hidden border border-sage/30 shadow-organic aspect-video bg-black/20">
                                <img
                                    src={getCourseThumbnail(course)}
                                    alt={course.course_name}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Two-Column Main Content */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left Column: Preview Video + Course Curriculum */}
                    <div className="lg:col-span-8 space-y-8">
                        {course.video_url && (
                            <section className="bg-white border border-sage/50 rounded-2xl overflow-hidden shadow-sm">
                                <div className="px-6 py-4 border-b border-sage/35 bg-cream/40">
                                    <h2 className="font-display text-lg font-semibold text-forest">Course Preview</h2>
                                </div>
                                <div className="aspect-video bg-black">
                                    <video
                                        src={course.video_url}
                                        poster={getCourseThumbnail(course)}
                                        controls
                                        className="w-full h-full"
                                    />
                                </div>
                            </section>
                        )}

                        {/* Course Curriculum (Modules -> Click to expand Lessons) */}
                        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                            <div className="px-6 py-5 border-b border-sage/35 bg-cream/40 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="font-display text-xl font-semibold text-forest">Course Curriculum</h2>
                                    <p className="text-xs text-charcoal/65 mt-0.5">
                                        Click a module to view its lessons, then select any lesson to start learning.
                                    </p>
                                </div>
                                <span className="text-xs font-semibold text-botanical bg-mint px-3 py-1 rounded-full tabular">
                                    {modules.length} Modules · {totalLessons} Lessons
                                </span>
                            </div>

                            <div className="p-6">
                                {accessRestricted ? (
                                    <div className="p-6 rounded-xl border border-sage/50 bg-cream/35 text-center space-y-4">
                                        <Lock className="w-7 h-7 text-botanical mx-auto" />
                                        <div className="space-y-1">
                                            <h3 className="font-display text-base font-semibold text-forest">
                                                Access Token Required
                                            </h3>
                                            <p className="text-xs text-charcoal/70 max-w-md mx-auto">
                                                This course is protected. Enter the access token provided by your instructor to unlock all modules, lessons, videos, and materials.
                                            </p>
                                        </div>
                                        <form onSubmit={handleVerifyAccessToken} className="max-w-sm mx-auto space-y-2.5">
                                            {tokenError && (
                                                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                                                    {tokenError}
                                                </p>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="text"
                                                    value={accessTokenInput}
                                                    onChange={(e) => setAccessTokenInput(e.target.value)}
                                                    placeholder="Enter course access token"
                                                    className="flex-1 h-10 px-3.5 rounded-xl border border-sage/80 bg-white text-sm text-forest focus:outline-none focus:ring-2 focus:ring-botanical/30"
                                                />
                                                <button
                                                    type="submit"
                                                    disabled={verifyingToken}
                                                    className="h-10 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold transition disabled:opacity-50 shrink-0"
                                                >
                                                    {verifyingToken ? 'Verifying...' : 'Unlock Course'}
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                ) : modules.length === 0 ? (
                                    <EmptyState
                                        icon={<BookOpen className="w-6 h-6" />}
                                        title="Curriculum coming soon"
                                        description="The instructor is preparing modules and lessons for this course."
                                    />
                                ) : (
                                    <div className="space-y-3">
                                        {modules.map((mod) => {
                                            const isExpanded = Boolean(expandedModules[mod.module_id]);
                                            const lessons = mod.lessons || [];
                                            return (
                                                <div
                                                    key={mod.module_id}
                                                    className="border border-sage/50 rounded-xl overflow-hidden bg-white"
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleModule(mod.module_id)}
                                                        className="w-full px-5 py-4 bg-cream/40 hover:bg-cream/70 transition flex items-center justify-between gap-3 text-left"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span className="w-7 h-7 rounded-lg bg-white border border-sage/60 flex items-center justify-center text-forest shrink-0">
                                                                {isExpanded ? (
                                                                    <ChevronDown className="w-4 h-4" />
                                                                ) : (
                                                                    <ChevronRight className="w-4 h-4" />
                                                                )}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <span className="text-[11px] font-bold uppercase tracking-wider text-botanical">
                                                                    Module {mod.position}
                                                                </span>
                                                                <h3 className="font-display text-base font-semibold text-forest truncate">
                                                                    {mod.title}
                                                                </h3>
                                                            </div>
                                                        </div>
                                                        <span className="text-xs text-charcoal/60 shrink-0 tabular">
                                                            {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
                                                        </span>
                                                    </button>

                                                    {isExpanded && (
                                                        <div className="border-t border-sage/35 divide-y divide-sage/25">
                                                            {lessons.length === 0 ? (
                                                                <p className="px-5 py-4 text-xs text-charcoal/60">
                                                                    No lessons added to this module yet.
                                                                </p>
                                                            ) : (
                                                                lessons.map((lesson) => {
                                                                    const dur = formatDuration(lesson.duration_seconds);
                                                                    return (
                                                                        <button
                                                                            key={lesson.lesson_id}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openLesson(mod.module_id, lesson.lesson_id)
                                                                            }
                                                                            className="w-full px-5 py-3.5 hover:bg-mint/30 transition flex items-center justify-between gap-3 text-left"
                                                                        >
                                                                            <div className="flex items-center gap-3 min-w-0">
                                                                                <PlayCircle className="w-4 h-4 text-botanical shrink-0" />
                                                                                <span className="text-sm font-medium text-forest truncate">
                                                                                    {lesson.position}. {lesson.title}
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex items-center gap-3 shrink-0 text-xs text-charcoal/60">
                                                                                {dur && <span>{dur}</span>}
                                                                                <span className="text-botanical font-semibold inline-flex items-center gap-1">
                                                                                    Open <ExternalLink className="w-3 h-3" />
                                                                                </span>
                                                                            </div>
                                                                        </button>
                                                                    );
                                                                })
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Enrollment/Pricing Card + Instructor Details Card */}
                    <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-6">
                        {/* Enrollment / Pricing Card */}
                        <section className="bg-white border border-sage/50 rounded-2xl p-6 shadow-sm space-y-5">
                            <div className="flex items-baseline justify-between">
                                <span className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
                                    Course Price
                                </span>
                                <span className="font-display text-3xl font-semibold text-forest tabular">
                                    {formatPrice(course.price)}
                                </span>
                            </div>

                            {modules.length > 0 && modules[0]?.lessons?.length > 0 && !accessRestricted ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        openLesson(modules[0].module_id, modules[0].lessons[0].lesson_id)
                                    }
                                    className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
                                >
                                    <PlayCircle className="w-4 h-4" />
                                    Start Learning
                                </button>
                            ) : (
                                <div className="p-3 rounded-xl bg-mint/45 border border-sage/50 text-xs text-forest flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-botanical shrink-0" />
                                    <span>Full lifetime access to course materials</span>
                                </div>
                            )}

                            <ul className="space-y-2.5 pt-3 border-t border-sage/35 text-xs text-charcoal/75">
                                <li className="flex items-center justify-between">
                                    <span>Modules</span>
                                    <strong className="text-forest tabular">{modules.length}</strong>
                                </li>
                                <li className="flex items-center justify-between">
                                    <span>Lessons</span>
                                    <strong className="text-forest tabular">{totalLessons}</strong>
                                </li>
                                {course.duration && (
                                    <li className="flex items-center justify-between">
                                        <span>Duration</span>
                                        <strong className="text-forest">{course.duration}</strong>
                                    </li>
                                )}
                                {course.level && (
                                    <li className="flex items-center justify-between">
                                        <span>Level</span>
                                        <strong className="text-forest">{course.level}</strong>
                                    </li>
                                )}
                            </ul>
                        </section>

                        {/* Instructor Details Card */}
                        {instructor && (
                            <section className="bg-white border border-sage/50 rounded-2xl p-6 shadow-sm space-y-4">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-botanical">
                                    <User className="w-3.5 h-3.5" />
                                    Instructor
                                </div>
                                <div className="flex items-center gap-3.5">
                                    <Avatar
                                        name={instructor.name}
                                        src={instructor.profile_picture}
                                        size="md"
                                    />
                                    <div className="min-w-0">
                                        <h3 className="font-display text-base font-semibold text-forest truncate">
                                            {instructor.name}
                                        </h3>
                                        {instructor.qualification && (
                                            <p className="text-xs text-charcoal/65 truncate">
                                                {instructor.qualification}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                {instructor.biography && (
                                    <p className="text-xs text-charcoal/75 leading-relaxed">
                                        {instructor.biography}
                                    </p>
                                )}
                            </section>
                        )}
                    </aside>
                </div>
            </div>
        </div>
    );
};

export default CourseDetailsPage;
