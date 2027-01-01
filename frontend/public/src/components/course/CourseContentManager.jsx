import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ArrowLeft,
    BookOpen,
    Check,
    ChevronDown,
    ChevronRight,
    Clock,
    Download,
    Edit3,
    FileText,
    Film,
    Layers,
    PlayCircle,
    Plus,
    Trash2,
    Upload,
    X
} from 'lucide-react';
import { courseApi } from '../../api/courseApi';
import { useToast } from '../../context/ToastContext';
import { getCourseThumbnail } from '../../data/botanicalData';
import {
    ConfirmModal,
    EmptyState,
    Field,
    Modal,
    StatusBadge,
    formatBytes,
    formatDate,
    formatPrice,
    inputClass,
    textareaClass
} from '../common/BotanicalUI';

const ALLOWED_MATERIALS_EXT = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.zip';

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

const CourseContentManager = ({ courseId, onBack, onEditCourse, onCourseDeleted }) => {
    const toast = useToast();
    const materialFileRef = useRef(null);
    const videoFileRef = useRef(null);

    const [course, setCourse] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Accordion & navigation state
    const [expandedModules, setExpandedModules] = useState({});
    const [activeLessonRef, setActiveLessonRef] = useState(null); // { moduleId, lessonId } when viewing Lesson Details

    // Add/Edit Module modal
    const [moduleModal, setModuleModal] = useState({ open: false, mode: 'create', module: null });
    const [moduleForm, setModuleForm] = useState({ title: '', position: '' });
    const [savingModule, setSavingModule] = useState(false);

    // Add/Edit Lesson modal
    const [lessonModal, setLessonModal] = useState({ open: false, mode: 'create', moduleId: null, lesson: null });
    const [lessonForm, setLessonForm] = useState({
        title: '',
        description: '',
        position: '',
        duration_seconds: '0',
        is_published: false
    });
    const [savingLesson, setSavingLesson] = useState(false);

    // Lesson materials state
    const [materialFile, setMaterialFile] = useState(null);
    const [materialTitle, setMaterialTitle] = useState('');
    const [uploadingMaterial, setUploadingMaterial] = useState(false);
    const [editingMaterialId, setEditingMaterialId] = useState(null);
    const [editingMaterialTitle, setEditingMaterialTitle] = useState('');
    const [downloadingId, setDownloadingId] = useState(null);

    // Lesson video state
    const [videoFile, setVideoFile] = useState(null);
    const [uploadingVideo, setUploadingVideo] = useState(false);
    const [videoUploadPct, setVideoUploadPct] = useState(0);

    // Confirm deletion modal
    const [confirmTarget, setConfirmTarget] = useState(null); // { type, label, payload }
    const [deleting, setDeleting] = useState(false);

    const loadHierarchy = useCallback(async () => {
        if (!courseId) return;
        setLoading(true);
        setError('');
        try {
            const res = await courseApi.getCourseDetails(courseId);
            const data = res?.data || null;
            setCourse(data);

            const modules = data?.modules || [];
            setExpandedModules((prev) => {
                const next = { ...prev };
                if (Object.keys(next).length === 0 && modules.length > 0) {
                    next[modules[0].module_id] = true;
                }
                return next;
            });
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [courseId]);

    useEffect(() => {
        loadHierarchy();
    }, [loadHierarchy]);

    const modules = course?.modules || [];
    const totalLessons = modules.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);

    const activeModule = activeLessonRef
        ? modules.find((m) => m.module_id === activeLessonRef.moduleId) || null
        : null;
    const activeLesson = activeModule
        ? (activeModule.lessons || []).find((l) => l.lesson_id === activeLessonRef?.lessonId) || null
        : null;

    const toggleModule = (moduleId) => {
        setExpandedModules((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
    };

    // --- Module Handlers ---
    const openCreateModule = () => {
        setModuleForm({ title: '', position: String(modules.length + 1) });
        setModuleModal({ open: true, mode: 'create', module: null });
    };

    const openEditModule = (mod) => {
        setModuleForm({ title: mod.title || '', position: String(mod.position || 1) });
        setModuleModal({ open: true, mode: 'edit', module: mod });
    };

    const handleSaveModule = async (e) => {
        e.preventDefault();
        if (!moduleForm.title.trim()) return;
        setSavingModule(true);
        try {
            const payload = {
                title: moduleForm.title.trim(),
                position: moduleForm.position ? Number(moduleForm.position) : undefined
            };
            if (moduleModal.mode === 'create') {
                const res = await courseApi.createModule(courseId, payload);
                toast.success('Module created.');
                if (res?.data?.module_id) {
                    setExpandedModules((prev) => ({ ...prev, [res.data.module_id]: true }));
                }
            } else if (moduleModal.module) {
                await courseApi.updateModule(courseId, moduleModal.module.module_id, payload);
                toast.success('Module updated.');
            }
            setModuleModal({ open: false, mode: 'create', module: null });
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setSavingModule(false);
        }
    };

    // --- Lesson Handlers ---
    const openCreateLesson = (mod) => {
        const nextPos = (mod.lessons?.length || 0) + 1;
        setLessonForm({
            title: '',
            description: '',
            position: String(nextPos),
            duration_seconds: '',
            is_published: false
        });
        setLessonModal({ open: true, mode: 'create', moduleId: mod.module_id, lesson: null });
    };

    const openEditLesson = (moduleId, lesson) => {
        setLessonForm({
            title: lesson.title || '',
            description: lesson.description || '',
            position: String(lesson.position || 1),
            duration_seconds: String(lesson.duration_seconds || 0),
            is_published: Boolean(lesson.is_published)
        });
        setLessonModal({ open: true, mode: 'edit', moduleId, lesson });
    };

    const handleSaveLesson = async (e) => {
        e.preventDefault();
        if (!lessonForm.title.trim() || !lessonModal.moduleId) return;
        setSavingLesson(true);
        try {
            const payload = {
                title: lessonForm.title.trim(),
                description: lessonForm.description.trim() || null,
                position: lessonForm.position ? Number(lessonForm.position) : undefined,
                duration_seconds: Number(lessonForm.duration_seconds) || 0,
                is_published: Boolean(lessonForm.is_published)
            };
            if (lessonModal.mode === 'create') {
                await courseApi.createLesson(courseId, lessonModal.moduleId, payload);
                toast.success('Lesson created.');
                setExpandedModules((prev) => ({ ...prev, [lessonModal.moduleId]: true }));
            } else if (lessonModal.lesson) {
                await courseApi.updateLesson(courseId, lessonModal.moduleId, lessonModal.lesson.lesson_id, payload);
                toast.success('Lesson updated.');
            }
            setLessonModal({ open: false, mode: 'create', moduleId: null, lesson: null });
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setSavingLesson(false);
        }
    };

    // --- Material Handlers ---
    const handleUploadMaterial = async (e) => {
        e.preventDefault();
        if (!activeModule || !activeLesson || !materialFile) return;
        setUploadingMaterial(true);
        try {
            await courseApi.uploadLessonMaterial(
                courseId,
                activeModule.module_id,
                activeLesson.lesson_id,
                materialFile,
                materialTitle
            );
            toast.success('Material uploaded successfully.');
            setMaterialFile(null);
            setMaterialTitle('');
            if (materialFileRef.current) materialFileRef.current.value = '';
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUploadingMaterial(false);
        }
    };

    const handleUpdateMaterialTitle = async (materialId) => {
        if (!activeModule || !activeLesson || !editingMaterialTitle.trim()) return;
        try {
            await courseApi.updateLessonMaterial(
                courseId,
                activeModule.module_id,
                activeLesson.lesson_id,
                materialId,
                { title: editingMaterialTitle.trim() }
            );
            toast.success('Material renamed.');
            setEditingMaterialId(null);
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        }
    };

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
            toast.error(err.message);
        } finally {
            setDownloadingId(null);
        }
    };

    // --- Video Handlers ---
    const handleUploadVideo = async (e) => {
        e.preventDefault();
        if (!activeModule || !activeLesson || !videoFile) return;
        setUploadingVideo(true);
        setVideoUploadPct(0);
        try {
            await courseApi.uploadLessonVideo(
                courseId,
                activeModule.module_id,
                activeLesson.lesson_id,
                videoFile,
                (evt) => {
                    if (evt.total) {
                        setVideoUploadPct(Math.round((evt.loaded * 100) / evt.total));
                    }
                }
            );
            toast.success('Video uploaded successfully.');
            setVideoFile(null);
            setVideoUploadPct(0);
            if (videoFileRef.current) videoFileRef.current.value = '';
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUploadingVideo(false);
        }
    };

    // --- Delete Handler ---
    const handleConfirmDelete = async () => {
        if (!confirmTarget) return;
        setDeleting(true);
        try {
            const { type, payload } = confirmTarget;
            if (type === 'module') {
                await courseApi.deleteModule(courseId, payload.moduleId);
                toast.success('Module deleted.');
                if (activeLessonRef?.moduleId === payload.moduleId) setActiveLessonRef(null);
            } else if (type === 'lesson') {
                await courseApi.deleteLesson(courseId, payload.moduleId, payload.lessonId);
                toast.success('Lesson deleted.');
                if (activeLessonRef?.lessonId === payload.lessonId) setActiveLessonRef(null);
            } else if (type === 'material') {
                await courseApi.deleteLessonMaterial(
                    courseId,
                    payload.moduleId,
                    payload.lessonId,
                    payload.materialId
                );
                toast.success('Material deleted.');
            } else if (type === 'video') {
                await courseApi.deleteLessonVideo(courseId, payload.moduleId, payload.lessonId);
                toast.success('Video removed.');
            } else if (type === 'course') {
                await courseApi.deleteCourse(courseId);
                toast.success('Course and all associated content deleted.');
                setConfirmTarget(null);
                if (onCourseDeleted) {
                    onCourseDeleted(courseId);
                } else {
                    onBack?.();
                }
                return;
            }
            setConfirmTarget(null);
            await loadHierarchy();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="bg-white border border-sage/50 rounded-2xl p-8 space-y-4 shadow-sm">
                <div className="skeleton h-8 w-64 rounded" />
                <div className="skeleton h-28 w-full rounded-xl" />
                <div className="skeleton h-40 w-full rounded-xl" />
            </div>
        );
    }

    if (error || !course) {
        return (
            <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4">
                <p className="text-sm text-red-700">{error || 'Course not found.'}</p>
                <button
                    type="button"
                    onClick={onBack}
                    className="h-9 px-4 rounded-xl bg-forest text-cream text-xs font-semibold inline-flex items-center gap-1.5"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to My Courses
                </button>
            </div>
        );
    }

    // =========================================================================
    // DEDICATED LESSON DETAILS & MATERIALS VIEW
    // =========================================================================
    if (activeModule && activeLesson) {
        const materials = activeLesson.materials || [];
        const video = activeLesson.video || null;

        return (
            <div className="space-y-6">
                {/* Breadcrumb + Back */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-charcoal/65">
                        <button
                            type="button"
                            onClick={() => setActiveLessonRef(null)}
                            className="h-8 px-3 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest font-semibold inline-flex items-center gap-1.5 transition"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Back to Course
                        </button>
                        <span className="hidden sm:inline text-charcoal/40">/</span>
                        <span className="hidden sm:inline truncate max-w-[180px] font-medium text-forest">{course.course_name}</span>
                        <span className="hidden sm:inline text-charcoal/40">/</span>
                        <span className="hidden sm:inline truncate max-w-[160px]">{activeModule.title}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => openEditLesson(activeModule.module_id, activeLesson)}
                        className="h-8 px-3 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Lesson
                    </button>
                </div>

                {/* Lesson Header Card */}
                <section className="bg-white border border-sage/50 rounded-2xl p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5 max-w-3xl">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="px-2.5 py-0.5 rounded-full bg-mint text-forest font-semibold">
                                    Module {activeModule.position}: {activeModule.title}
                                </span>
                                {formatDuration(activeLesson.duration_seconds) && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-cream border border-sage/60 text-charcoal/75 font-medium inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-botanical" />
                                        {formatDuration(activeLesson.duration_seconds)}
                                    </span>
                                )}
                                <span
                                    className={`px-2.5 py-0.5 rounded-full font-semibold ${
                                        activeLesson.is_published
                                            ? 'bg-leaf/15 text-botanical'
                                            : 'bg-[#f4eee3] text-earth'
                                    }`}
                                >
                                    {activeLesson.is_published ? 'Published' : 'Draft'}
                                </span>
                            </div>
                            <h2 className="font-display text-2xl font-semibold text-forest pt-1">
                                Lesson {activeLesson.position}: {activeLesson.title}
                            </h2>
                            <p className="text-sm text-charcoal/75 leading-relaxed">
                                {activeLesson.description || 'No description provided for this lesson yet.'}
                            </p>
                        </div>
                    </div>
                </section>

                {/* Lesson Materials & Video Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* PDF / Documents Section */}
                    <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                        <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-mint text-forest flex items-center justify-center">
                                    <FileText className="w-4 h-4" />
                                </span>
                                <div>
                                    <h3 className="font-display text-base font-semibold text-forest">
                                        PDF &amp; Documents
                                    </h3>
                                    <p className="text-[11px] text-charcoal/60">
                                        {materials.length} {materials.length === 1 ? 'file' : 'files'} attached to this lesson
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="p-5 space-y-5 flex-1 flex flex-col">
                            {/* Upload PDF / Document Form */}
                            <form onSubmit={handleUploadMaterial} className="p-4 rounded-xl border border-dashed border-sage/80 bg-cream/30 space-y-3">
                                <div className="text-xs font-semibold text-forest flex items-center gap-1.5">
                                    <Plus className="w-3.5 h-3.5 text-botanical" />
                                    Upload PDF / Document
                                </div>
                                <input
                                    className={inputClass}
                                    placeholder="Document title (optional, defaults to filename)"
                                    value={materialTitle}
                                    onChange={(e) => setMaterialTitle(e.target.value)}
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        ref={materialFileRef}
                                        type="file"
                                        accept={ALLOWED_MATERIALS_EXT}
                                        onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
                                        className="text-xs text-charcoal/75 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-mint file:text-forest hover:file:bg-sage/40 cursor-pointer flex-1 min-w-0"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!materialFile || uploadingMaterial}
                                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                                    >
                                        {uploadingMaterial ? <span className="spinner spinner-sm" /> : <Upload className="w-3.5 h-3.5" />}
                                        {uploadingMaterial ? 'Uploading...' : '+ Upload PDF / Document'}
                                    </button>
                                </div>
                            </form>

                            {/* Materials List */}
                            {materials.length === 0 ? (
                                <EmptyState
                                    icon={<FileText className="w-5 h-5" />}
                                    title="No materials uploaded yet"
                                    description="Upload PDFs, slides, or worksheets for students in this lesson."
                                />
                            ) : (
                                <ul className="space-y-2.5">
                                    {materials.map((mat) => (
                                        <li
                                            key={mat.material_id}
                                            className="p-3.5 rounded-xl border border-sage/45 bg-cream/25 hover:bg-white transition flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0 flex-1">
                                                {editingMaterialId === mat.material_id ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            className={`${inputClass} h-8 text-xs`}
                                                            value={editingMaterialTitle}
                                                            onChange={(e) => setEditingMaterialTitle(e.target.value)}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUpdateMaterialTitle(mat.material_id)}
                                                            className="h-8 w-8 rounded-lg bg-forest text-cream flex items-center justify-center shrink-0"
                                                            title="Save"
                                                        >
                                                            <Check className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingMaterialId(null)}
                                                            className="h-8 w-8 rounded-lg border border-sage/70 bg-white text-charcoal flex items-center justify-center shrink-0"
                                                            title="Cancel"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <p className="text-sm font-semibold text-forest truncate">{mat.title}</p>
                                                        <p className="text-[11px] text-charcoal/60 mt-0.5">
                                                            {mat.file_type || 'Document'}
                                                            {mat.file_size ? ` · ${formatBytes(mat.file_size)}` : ''}
                                                            {mat.uploaded_at ? ` · ${formatDate(mat.uploaded_at)}` : ''}
                                                        </p>
                                                    </>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadMaterial(mat)}
                                                    disabled={downloadingId === mat.material_id}
                                                    className="h-8 px-2.5 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1 transition"
                                                    title="View / Download"
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                    <span className="hidden sm:inline">Download</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingMaterialId(mat.material_id);
                                                        setEditingMaterialTitle(mat.title || '');
                                                    }}
                                                    className="h-8 w-8 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest flex items-center justify-center transition"
                                                    title="Rename"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setConfirmTarget({
                                                            type: 'material',
                                                            label: mat.title,
                                                            payload: {
                                                                moduleId: activeModule.module_id,
                                                                lessonId: activeLesson.lesson_id,
                                                                materialId: mat.material_id
                                                            }
                                                        })
                                                    }
                                                    className="h-8 w-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 flex items-center justify-center transition"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </section>

                    {/* Lesson Video Section */}
                    <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                        <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-mint text-forest flex items-center justify-center">
                                    <Film className="w-4 h-4" />
                                </span>
                                <div>
                                    <h3 className="font-display text-base font-semibold text-forest">
                                        Lesson Video
                                    </h3>
                                    <p className="text-[11px] text-charcoal/60">
                                        {video ? 'MP4 lecture video attached' : 'No video uploaded yet'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="p-5 space-y-5 flex-1 flex flex-col">
                            {/* Upload Video Form */}
                            <form onSubmit={handleUploadVideo} className="p-4 rounded-xl border border-dashed border-sage/80 bg-cream/30 space-y-3">
                                <div className="text-xs font-semibold text-forest flex items-center gap-1.5">
                                    <Plus className="w-3.5 h-3.5 text-botanical" />
                                    {video ? 'Replace Lesson Video' : 'Upload Video'}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        ref={videoFileRef}
                                        type="file"
                                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                                        onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                                        className="text-xs text-charcoal/75 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-mint file:text-forest hover:file:bg-sage/40 cursor-pointer flex-1 min-w-0"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!videoFile || uploadingVideo}
                                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                                    >
                                        {uploadingVideo ? <span className="spinner spinner-sm" /> : <Upload className="w-3.5 h-3.5" />}
                                        {uploadingVideo ? `Uploading ${videoUploadPct}%` : '+ Upload Video'}
                                    </button>
                                </div>
                                {uploadingVideo && (
                                    <div className="w-full h-1.5 bg-sage/30 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-forest transition-all duration-200"
                                            style={{ width: `${videoUploadPct}%` }}
                                        />
                                    </div>
                                )}
                            </form>

                            {/* Video Player / Empty State */}
                            {!video ? (
                                <EmptyState
                                    icon={<PlayCircle className="w-5 h-5" />}
                                    title="No video uploaded yet"
                                    description="Upload an MP4/WebM lecture video for this lesson."
                                />
                            ) : (
                                <div className="space-y-3">
                                    <div className="rounded-xl overflow-hidden border border-sage/50 bg-black aspect-video">
                                        <video
                                            key={video.video_asset_id}
                                            src={courseApi.getVideoStreamUrl(video.video_asset_id)}
                                            controls
                                            className="w-full h-full"
                                        />
                                    </div>
                                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-sage/45 bg-cream/25">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-forest truncate">
                                                {video.original_filename || `Video Asset #${video.video_asset_id}`}
                                            </p>
                                            <p className="text-[11px] text-charcoal/60">
                                                {video.file_size ? formatBytes(video.file_size) : 'Video'}
                                                {video.duration_seconds ? ` · ${formatDuration(video.duration_seconds)}` : ''}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setConfirmTarget({
                                                    type: 'video',
                                                    label: video.original_filename || 'Lesson Video',
                                                    payload: {
                                                        moduleId: activeModule.module_id,
                                                        lessonId: activeLesson.lesson_id
                                                    }
                                                })
                                            }
                                            className="h-8 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            Delete Video
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                </div>

                <ConfirmModal
                    open={Boolean(confirmTarget)}
                    onClose={() => !deleting && setConfirmTarget(null)}
                    onConfirm={handleConfirmDelete}
                    loading={deleting}
                    title={`Delete ${confirmTarget?.type || 'item'}?`}
                    message={`Are you sure you want to delete "${confirmTarget?.label}"? This action cannot be undone.`}
                />
            </div>
        );
    }

    // =========================================================================
    // COURSE MANAGEMENT VIEW (Header + Module Accordion + Lesson List)
    // =========================================================================
    return (
        <div className="space-y-6">
            {/* Top Back Bar */}
            <div className="flex items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={onBack}
                    className="h-9 px-3.5 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to My Courses
                </button>
            </div>

            {/* Course Overview Header Card */}
            <section className="bg-white border border-sage/50 rounded-2xl overflow-hidden shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-12">
                    <div className="md:col-span-4 lg:col-span-3 h-48 md:h-auto bg-mint/40 relative">
                        <img
                            src={getCourseThumbnail(course)}
                            alt={course.course_name}
                            className="w-full h-full object-cover"
                        />
                    </div>
                    <div className="md:col-span-8 lg:col-span-9 p-6 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1.5 max-w-2xl">
                                <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={course.status} />
                                    {course.category && (
                                        <span className="text-xs font-semibold text-earth uppercase tracking-wider">
                                            {course.category}
                                        </span>
                                    )}
                                    {course.level && (
                                        <span className="text-xs text-charcoal/60">· {course.level}</span>
                                    )}
                                </div>
                                <h2 className="font-display text-2xl font-semibold text-forest leading-snug">
                                    {course.course_name}
                                </h2>
                                <p className="text-sm text-charcoal/75 line-clamp-2">
                                    {course.description || 'No description provided yet.'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => onEditCourse?.(course)}
                                    className="h-9 px-4 rounded-xl border border-sage/80 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Edit Course
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setConfirmTarget({
                                            type: 'course',
                                            label: course.course_name,
                                            payload: { courseId }
                                        })
                                    }
                                    className="h-9 px-3.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete Course
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-sage/35 text-xs text-charcoal/70">
                            <span className="inline-flex items-center gap-1.5">
                                <Layers className="w-4 h-4 text-botanical" />
                                <strong className="text-forest tabular">{modules.length}</strong> Modules
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <PlayCircle className="w-4 h-4 text-botanical" />
                                <strong className="text-forest tabular">{totalLessons}</strong> Lessons
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Clock className="w-4 h-4 text-leaf" />
                                {course.duration || 'Self-paced'}
                            </span>
                            <span className="font-semibold text-forest tabular text-sm ml-auto">
                                {formatPrice(course.price)}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* Course Content Management (Modules & Lessons Accordion) */}
            <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-sage/35 bg-cream/40 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="font-display text-lg font-semibold text-forest">Course Content Management</h3>
                        <p className="text-xs text-charcoal/65">
                            Organize your curriculum into modules, add lessons, and upload PDFs or videos inside each lesson.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={openCreateModule}
                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                        <Plus className="w-4 h-4" />
                        Add Module
                    </button>
                </div>

                <div className="p-6">
                    {modules.length === 0 ? (
                        <EmptyState
                            icon={<Layers className="w-6 h-6" />}
                            title="No modules added yet"
                            description="Start building your course curriculum by adding your first module."
                            action={
                                <button
                                    type="button"
                                    onClick={openCreateModule}
                                    className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add Module
                                </button>
                            }
                        />
                    ) : (
                        <div className="space-y-4">
                            {modules.map((mod) => {
                                const isExpanded = Boolean(expandedModules[mod.module_id]);
                                const lessons = mod.lessons || [];
                                return (
                                    <div
                                        key={mod.module_id}
                                        className="border border-sage/55 rounded-2xl overflow-hidden bg-white shadow-xs"
                                    >
                                        {/* Module Accordion Header */}
                                        <div className="px-5 py-4 bg-cream/45 hover:bg-cream/70 transition flex flex-wrap items-center justify-between gap-3">
                                            <button
                                                type="button"
                                                onClick={() => toggleModule(mod.module_id)}
                                                className="flex items-center gap-3 text-left min-w-0 flex-1"
                                            >
                                                <span className="w-7 h-7 rounded-lg bg-white border border-sage/60 flex items-center justify-center text-forest shrink-0">
                                                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[11px] font-bold uppercase tracking-wider text-botanical bg-mint px-2 py-0.5 rounded-md tabular">
                                                            Module {mod.position}
                                                        </span>
                                                        <span className="text-xs text-charcoal/60 tabular">
                                                            {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
                                                        </span>
                                                    </div>
                                                    <h4 className="font-display text-base font-semibold text-forest mt-0.5 truncate">
                                                        {mod.title}
                                                    </h4>
                                                </div>
                                            </button>

                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => openCreateLesson(mod)}
                                                    className="h-8 px-3 rounded-lg bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1 transition"
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    Add Lesson
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModule(mod)}
                                                    className="h-8 w-8 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest flex items-center justify-center transition"
                                                    title="Edit Module"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setConfirmTarget({
                                                            type: 'module',
                                                            label: mod.title,
                                                            payload: { moduleId: mod.module_id }
                                                        })
                                                    }
                                                    className="h-8 w-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 flex items-center justify-center transition"
                                                    title="Delete Module"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Expanded Lessons List */}
                                        {isExpanded && (
                                            <div className="p-4 sm:p-5 border-t border-sage/35 bg-white">
                                                {lessons.length === 0 ? (
                                                    <div className="py-6 text-center space-y-2">
                                                        <p className="text-sm text-charcoal/65">No lessons added yet.</p>
                                                        <button
                                                            type="button"
                                                            onClick={() => openCreateLesson(mod)}
                                                            className="h-8 px-3.5 rounded-lg border border-sage/80 bg-cream/50 hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                                        >
                                                            <Plus className="w-3.5 h-3.5" />
                                                            Add First Lesson
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <ul className="space-y-2.5">
                                                        {lessons.map((lesson) => {
                                                            const matCount = lesson.materials?.length || 0;
                                                            const hasVideo = Boolean(lesson.video);
                                                            return (
                                                                <li
                                                                    key={lesson.lesson_id}
                                                                    className="p-4 rounded-xl border border-sage/45 bg-cream/20 hover:bg-cream/45 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                                >
                                                                    <div className="min-w-0 space-y-1">
                                                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                                                            <span className="font-semibold text-botanical tabular">
                                                                                Lesson {lesson.position}
                                                                            </span>
                                                                            {formatDuration(lesson.duration_seconds) && (
                                                                                <>
                                                                                    <span className="text-charcoal/40">·</span>
                                                                                    <span className="inline-flex items-center gap-1 text-charcoal/65">
                                                                                        <Clock className="w-3 h-3" />
                                                                                        {formatDuration(lesson.duration_seconds)}
                                                                                    </span>
                                                                                </>
                                                                            )}
                                                                            <span className="text-charcoal/40">·</span>
                                                                            <span className="inline-flex items-center gap-1 text-charcoal/65">
                                                                                <FileText className="w-3 h-3" />
                                                                                {matCount} {matCount === 1 ? 'material' : 'materials'}
                                                                            </span>
                                                                            {hasVideo && (
                                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-mint text-forest font-medium text-[11px]">
                                                                                    <Film className="w-3 h-3" />
                                                                                    Video
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <h5 className="font-semibold text-forest text-sm sm:text-base truncate">
                                                                            {lesson.title}
                                                                        </h5>
                                                                        {lesson.description && (
                                                                            <p className="text-xs text-charcoal/65 line-clamp-1">
                                                                                {lesson.description}
                                                                            </p>
                                                                        )}
                                                                    </div>

                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setActiveLessonRef({
                                                                                    moduleId: mod.module_id,
                                                                                    lessonId: lesson.lesson_id
                                                                                })
                                                                            }
                                                                            className="h-8 px-3.5 rounded-lg bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                                                        >
                                                                            <BookOpen className="w-3.5 h-3.5" />
                                                                            Manage Lesson
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => openEditLesson(mod.module_id, lesson)}
                                                                            className="h-8 w-8 rounded-lg border border-sage/75 bg-white hover:bg-mint text-forest flex items-center justify-center transition"
                                                                            title="Edit Lesson"
                                                                        >
                                                                            <Edit3 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setConfirmTarget({
                                                                                    type: 'lesson',
                                                                                    label: lesson.title,
                                                                                    payload: {
                                                                                        moduleId: mod.module_id,
                                                                                        lessonId: lesson.lesson_id
                                                                                    }
                                                                                })
                                                                            }
                                                                            className="h-8 w-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 flex items-center justify-center transition"
                                                                            title="Delete Lesson"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </div>
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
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

            {/* Module Create/Edit Modal */}
            <Modal
                open={moduleModal.open}
                onClose={() => !savingModule && setModuleModal({ open: false, mode: 'create', module: null })}
                title={moduleModal.mode === 'create' ? 'Add New Module' : 'Edit Module'}
                footer={(
                    <>
                        <button
                            type="button"
                            onClick={() => setModuleModal({ open: false, mode: 'create', module: null })}
                            disabled={savingModule}
                            className="h-9 px-4 rounded-xl border border-sage/80 bg-white text-sm font-medium text-charcoal hover:bg-cream transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="module-modal-form"
                            disabled={savingModule}
                            className="h-9 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                        >
                            {savingModule && <span className="spinner spinner-sm" />}
                            {moduleModal.mode === 'create' ? 'Create Module' : 'Save Changes'}
                        </button>
                    </>
                )}
            >
                <form id="module-modal-form" onSubmit={handleSaveModule} className="space-y-4">
                    <Field label="Module Title">
                        <input
                            className={inputClass}
                            value={moduleForm.title}
                            onChange={(e) => setModuleForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. Cell Structure & Function"
                            required
                        />
                    </Field>
                    <Field label="Position / Order">
                        <input
                            type="number"
                            min="1"
                            className={`${inputClass} tabular`}
                            value={moduleForm.position}
                            onChange={(e) => setModuleForm((f) => ({ ...f, position: e.target.value }))}
                        />
                    </Field>
                </form>
            </Modal>

            {/* Lesson Create/Edit Modal */}
            <Modal
                open={lessonModal.open}
                onClose={() => !savingLesson && setLessonModal({ open: false, mode: 'create', moduleId: null, lesson: null })}
                title={lessonModal.mode === 'create' ? 'Add New Lesson' : 'Edit Lesson'}
                footer={(
                    <>
                        <button
                            type="button"
                            onClick={() => setLessonModal({ open: false, mode: 'create', moduleId: null, lesson: null })}
                            disabled={savingLesson}
                            className="h-9 px-4 rounded-xl border border-sage/80 bg-white text-sm font-medium text-charcoal hover:bg-cream transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="lesson-modal-form"
                            disabled={savingLesson}
                            className="h-9 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                        >
                            {savingLesson && <span className="spinner spinner-sm" />}
                            {lessonModal.mode === 'create' ? 'Create Lesson' : 'Save Changes'}
                        </button>
                    </>
                )}
            >
                <form id="lesson-modal-form" onSubmit={handleSaveLesson} className="space-y-4">
                    <Field label="Lesson Title">
                        <input
                            className={inputClass}
                            value={lessonForm.title}
                            onChange={(e) => setLessonForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. Introduction to Chloroplasts"
                            required
                        />
                    </Field>
                    <Field label="Description" optional>
                        <textarea
                            className={textareaClass}
                            value={lessonForm.description}
                            onChange={(e) => setLessonForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Briefly describe what this lesson covers..."
                        />
                    </Field>
                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Position / Order">
                            <input
                                type="number"
                                min="1"
                                className={`${inputClass} tabular`}
                                value={lessonForm.position}
                                onChange={(e) => setLessonForm((f) => ({ ...f, position: e.target.value }))}
                            />
                        </Field>
                        <Field label="Duration (seconds)" optional>
                            <input
                                type="number"
                                min="0"
                                placeholder="Optional"
                                className={`${inputClass} tabular`}
                                value={lessonForm.duration_seconds}
                                onChange={(e) => setLessonForm((f) => ({ ...f, duration_seconds: e.target.value }))}
                            />
                        </Field>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
                        <input
                            type="checkbox"
                            checked={lessonForm.is_published}
                            onChange={(e) => setLessonForm((f) => ({ ...f, is_published: e.target.checked }))}
                            className="rounded border-sage text-forest focus:ring-forest"
                        />
                        Publish this lesson immediately
                    </label>
                </form>
            </Modal>

            <ConfirmModal
                open={Boolean(confirmTarget)}
                onClose={() => !deleting && setConfirmTarget(null)}
                onConfirm={handleConfirmDelete}
                loading={deleting}
                title={`Delete ${confirmTarget?.type || 'item'}?`}
                message={
                    confirmTarget?.type === 'course'
                        ? `Are you sure you want to delete "${confirmTarget?.label}"? This will permanently delete the course along with all its associated modules, lessons, materials, and videos.`
                        : `Are you sure you want to delete "${confirmTarget?.label}"? This action cannot be undone.`
                }
            />
        </div>
    );
};

export default CourseContentManager;
