import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Clock, Download, FileText, Layers, Lock, PlayCircle } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { materialApi } from '../../api/materialApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';
import { Avatar, StatusBadge, formatBytes, formatDate, formatPrice } from '../../components/common/BotanicalUI';
import { getCourseImage } from '../../data/botanicalData';

const formatDurationSeconds = (seconds) => {
    const s = Number(seconds || 0);
    if (s <= 0) return null;
    const mins = Math.round(s / 60);
    return `${mins} min`;
};

const CourseDetailsPage = () => {
    const { courseId } = useParams();
    const { isAuthenticated, role } = useAuth();
    const toast = useToast();

    const [course, setCourse] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [downloadingId, setDownloadingId] = useState(null);

    const handleDownload = async (material) => {
        if (!isAuthenticated) {
            toast.info('Please sign in to download course materials.');
            return;
        }
        setDownloadingId(material.material_id);
        try {
            await materialApi.downloadMaterial(material.material_id, material.title);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDownloadingId(null);
        }
    };

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');

        publicApi.getCourseDetails(courseId)
            .then((res) => { if (active) setCourse(res?.data || null); })
            .catch((err) => { if (active) setError(err.message); })
            .finally(() => { if (active) setLoading(false); });

        return () => { active = false; };
    }, [courseId]);

    const dashboardPath = role === 'ADMIN' ? '/admin' : role === 'TEACHER' ? '/teacher' : '/student';

    return (
        <div className="min-h-screen flex flex-col bg-cream">
            <PublicHeader />

            <main className="flex-1">
                {loading ? (
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
                        <div className="skeleton h-10 w-2/3 rounded-xl" />
                        <div className="skeleton h-64 w-full rounded-2xl" />
                        <div className="skeleton h-40 w-full rounded-2xl" />
                    </div>
                ) : error || !course ? (
                    <div className="max-w-xl mx-auto px-4 py-20 text-center">
                        <div className="bg-white rounded-2xl border border-sage/50 p-10 shadow-sm space-y-4">
                            <BookOpen className="w-10 h-10 text-leaf mx-auto" />
                            <h1 className="font-display text-2xl font-semibold text-forest">Course Not Found</h1>
                            <p className="text-sm text-charcoal/70">{error || 'This course may be unpublished or unavailable.'}</p>
                            <Link
                                to="/courses"
                                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-forest text-cream text-sm font-semibold"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back to Browse Courses
                            </Link>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Hero Banner */}
                        <section className="relative bg-forest text-cream overflow-hidden">
                            <img
                                src={course.thumbnail_url || getCourseImage(course.course_id)}
                                alt={course.course_name}
                                className="absolute inset-0 w-full h-full object-cover opacity-30"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-forest via-forest/90 to-forest/65" />

                            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
                                <Link
                                    to="/courses"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage hover:text-white mb-6 transition"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Back to Course Catalog
                                </Link>

                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                                    <div className="lg:col-span-8 space-y-4">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <StatusBadge status={course.status} />
                                            {course.category && (
                                                <span className="px-2.5 py-0.5 rounded-full bg-leaf/35 border border-sage/40 text-xs font-semibold text-cream">
                                                    {course.category}
                                                </span>
                                            )}
                                            {course.level && (
                                                <span className="px-2.5 py-0.5 rounded-full bg-mint/20 border border-sage/40 text-xs font-semibold text-cream">
                                                    {course.level}
                                                </span>
                                            )}
                                            <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-sage/30 text-xs font-medium text-mint">
                                                Course #{course.course_id}
                                            </span>
                                        </div>

                                        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight">
                                            {course.course_name}
                                        </h1>

                                        <p className="text-base text-mint/85 leading-relaxed max-w-2xl">
                                            {course.description || 'Comprehensive biology instruction structured for conceptual mastery.'}
                                        </p>

                                        <div className="flex flex-wrap items-center gap-5 pt-2 text-sm text-mint/80">
                                            <span className="inline-flex items-center gap-1.5">
                                                <Clock className="w-4 h-4 text-sage" />
                                                {course.duration || 'Self-paced'}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5">
                                                <Layers className="w-4 h-4 text-sage" />
                                                {course.modules?.length || 0} Module(s)
                                            </span>
                                            <span>Updated {formatDate(course.updated_at)}</span>
                                        </div>
                                    </div>

                                    {/* Side Action Card */}
                                    <div className="lg:col-span-4 bg-cream text-charcoal rounded-2xl p-6 shadow-organic-lg border border-sage/40 space-y-4">
                                        <div className="flex items-baseline justify-between">
                                            <span className="text-xs font-semibold uppercase tracking-wider text-earth">Tuition</span>
                                            <span className="font-display text-3xl font-bold text-forest tabular">
                                                {formatPrice(course.price)}
                                            </span>
                                        </div>

                                        <div className="p-3.5 rounded-xl bg-mint/70 border border-sage/60 text-xs text-forest leading-relaxed flex items-start gap-2">
                                            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-botanical" />
                                            <span>
                                                Private lesson materials are protected and accessible only to authorized instructors, admins, and enrolled students. Course enrollment API is not enabled yet.
                                            </span>
                                        </div>

                                        {isAuthenticated ? (
                                            <Link
                                                to={dashboardPath}
                                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold flex items-center justify-center transition"
                                            >
                                                Go to {role} Dashboard
                                            </Link>
                                        ) : (
                                            <div className="space-y-2">
                                                <Link
                                                    to="/register"
                                                    className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold flex items-center justify-center transition"
                                                >
                                                    Register as a Student
                                                </Link>
                                                <Link
                                                    to="/login"
                                                    className="w-full h-10 rounded-xl border border-sage bg-white hover:bg-mint/60 text-forest text-sm font-semibold flex items-center justify-center transition"
                                                >
                                                    Sign in to Your Account
                                                </Link>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Body Content */}
                        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
                            <div className="lg:col-span-8 space-y-8">
                                {/* Uploaded Intro Video */}
                                {course.video_url && (
                                    <div className="bg-white rounded-2xl border border-sage/50 p-5 sm:p-6 shadow-sm">
                                        <h2 className="font-display text-xl font-semibold text-forest mb-3">
                                            Course Preview Video
                                        </h2>
                                        <video
                                            src={course.video_url}
                                            poster={course.thumbnail_url || undefined}
                                            controls
                                            preload="metadata"
                                            className="w-full max-h-[420px] rounded-xl bg-forest"
                                        />
                                    </div>
                                )}

                                {/* Syllabus */}
                                {course.syllabus && (
                                    <div className="bg-white rounded-2xl border border-sage/50 p-6 sm:p-7 shadow-sm">
                                        <h2 className="font-display text-2xl font-semibold text-forest mb-3">
                                            Course Syllabus
                                        </h2>
                                        <p className="text-sm text-charcoal/80 whitespace-pre-line leading-relaxed">
                                            {course.syllabus}
                                        </p>
                                    </div>
                                )}

                                {/* Modules & Lessons Outline */}
                                <div className="bg-white rounded-2xl border border-sage/50 p-6 sm:p-7 shadow-sm">
                                    <h2 className="font-display text-2xl font-semibold text-forest mb-4">
                                        Curriculum Outline
                                    </h2>
                                    {!course.modules?.length ? (
                                        <p className="text-sm text-charcoal/65">
                                            Course modules and lessons have not been published yet.
                                        </p>
                                    ) : (
                                        <div className="space-y-4">
                                            {course.modules.map((mod, mIdx) => (
                                                <div
                                                    key={mod.module_id}
                                                    className="rounded-xl border border-sage/45 overflow-hidden"
                                                >
                                                    <div className="px-4 py-3 bg-mint/60 border-b border-sage/35 flex items-center justify-between">
                                                        <h3 className="text-sm font-semibold text-forest">
                                                            Module {mIdx + 1}: {mod.title}
                                                        </h3>
                                                        <span className="text-xs text-charcoal/60 tabular">
                                                            {mod.lessons.length} lesson(s)
                                                        </span>
                                                    </div>
                                                    {mod.lessons.length > 0 && (
                                                        <ul className="divide-y divide-sage/25">
                                                            {mod.lessons.map((lesson) => (
                                                                <li key={lesson.lesson_id} className="px-4 py-3 space-y-2.5">
                                                                    <div className="flex items-center justify-between gap-3 text-sm">
                                                                        <span className="flex items-center gap-2.5 text-charcoal font-medium">
                                                                            <PlayCircle className="w-4 h-4 text-leaf shrink-0" />
                                                                            <span>{lesson.title}</span>
                                                                        </span>
                                                                        {formatDurationSeconds(lesson.duration_seconds) && (
                                                                            <span className="text-xs text-charcoal/55 tabular shrink-0">
                                                                                {formatDurationSeconds(lesson.duration_seconds)}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {Array.isArray(lesson.materials) && lesson.materials.length > 0 && (
                                                                        <div className="ml-6 space-y-2">
                                                                            {lesson.materials.map((mat) => (
                                                                                <div
                                                                                    key={mat.material_id}
                                                                                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-cream/65 border border-sage/40 text-xs"
                                                                                >
                                                                                    <span className="flex items-center gap-2 min-w-0">
                                                                                        <FileText className="w-3.5 h-3.5 text-botanical shrink-0" />
                                                                                        <span className="font-semibold text-forest truncate">{mat.title}</span>
                                                                                        <span className="text-charcoal/55 tabular shrink-0">
                                                                                            ({formatBytes(mat.file_size)})
                                                                                        </span>
                                                                                    </span>
                                                                                    {isAuthenticated ? (
                                                                                        <button
                                                                                            type="button"
                                                                                            disabled={downloadingId === mat.material_id}
                                                                                            onClick={() => handleDownload(mat)}
                                                                                            className="h-7 px-3 rounded-lg bg-forest hover:bg-botanical text-cream font-semibold inline-flex items-center gap-1 transition disabled:opacity-50"
                                                                                        >
                                                                                            <Download className="w-3 h-3" />
                                                                                            {downloadingId === mat.material_id ? 'Downloading...' : 'Download'}
                                                                                        </button>
                                                                                    ) : (
                                                                                        <Link
                                                                                            to="/login"
                                                                                            className="h-7 px-3 rounded-lg border border-sage bg-white hover:bg-mint text-forest font-semibold inline-flex items-center gap-1 transition"
                                                                                        >
                                                                                            <Lock className="w-3 h-3" />
                                                                                            Sign in to download
                                                                                        </Link>
                                                                                    )}
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Instructors */}
                            <aside className="lg:col-span-4 space-y-5">
                                <div className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm">
                                    <h2 className="font-display text-xl font-semibold text-forest mb-4">
                                        Instructor(s)
                                    </h2>
                                    {!course.instructors?.length ? (
                                        <p className="text-sm text-charcoal/65">Instructor assignment pending.</p>
                                    ) : (
                                        <div className="space-y-4">
                                            {course.instructors.map((inst) => (
                                                <div key={inst.user_id} className="space-y-2 pb-4 border-b last:border-b-0 last:pb-0 border-sage/30">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar name={inst.name} src={inst.profile_picture} size="md" />
                                                        <div className="min-w-0">
                                                            <div className="text-sm font-semibold text-forest truncate">{inst.name}</div>
                                                            <div className="text-xs text-earth truncate">
                                                                {inst.qualification || 'Biology Educator'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {inst.biography && (
                                                        <p className="text-xs text-charcoal/70 leading-relaxed">{inst.biography}</p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </aside>
                        </section>
                    </>
                )}
            </main>

            <PublicFooter />
        </div>
    );
};

export default CourseDetailsPage;
