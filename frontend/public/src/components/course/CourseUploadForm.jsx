import React, { useEffect, useRef, useState } from 'react';
import { FileText, Film, Image as ImageIcon, Plus, Trash2, Upload, X } from 'lucide-react';
import { courseApi } from '../../api/courseApi';
import { publicApi } from '../../api/publicApi';
import { useToast } from '../../context/ToastContext';
import { COURSE_LEVELS } from '../../data/botanicalData';
import { Field, formatBytes, inputClass, selectClass, textareaClass } from '../common/BotanicalUI';

const ALLOWED_MATERIALS_EXT = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.zip';

const CourseUploadForm = ({ onCreated }) => {
    const toast = useToast();
    const thumbRef = useRef(null);
    const videoRef = useRef(null);
    const materialsRef = useRef(null);

    const [existingCategories, setExistingCategories] = useState([]);
    const [form, setForm] = useState({
        course_name: '',
        category: '',
        level: 'HSC',
        duration: '',
        price: '0.00',
        status: 'PUBLISHED',
        description: '',
        syllabus: ''
    });

    const [thumbnailFile, setThumbnailFile] = useState(null);
    const [thumbnailPreview, setThumbnailPreview] = useState('');
    const [videoFile, setVideoFile] = useState(null);
    const [videoPreview, setVideoPreview] = useState('');
    const [materials, setMaterials] = useState([]); // [{ file, title }]

    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        publicApi.getCategories()
            .then((res) => setExistingCategories((res?.data || []).map((c) => c.category)))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!thumbnailFile) {
            setThumbnailPreview('');
            return undefined;
        }
        const url = URL.createObjectURL(thumbnailFile);
        setThumbnailPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [thumbnailFile]);

    useEffect(() => {
        if (!videoFile) {
            setVideoPreview('');
            return undefined;
        }
        const url = URL.createObjectURL(videoFile);
        setVideoPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [videoFile]);

    const handleAddMaterials = (e) => {
        const picked = Array.from(e.target.files || []);
        if (!picked.length) return;

        setMaterials((prev) => {
            const combined = [
                ...prev,
                ...picked.map((file) => ({
                    file,
                    title: file.name.replace(/\.[^/.]+$/, '')
                }))
            ];
            if (combined.length > 10) {
                toast.error('You can upload up to 10 material files per course.');
                return combined.slice(0, 10);
            }
            return combined;
        });
        if (materialsRef.current) materialsRef.current.value = '';
    };

    const handleRemoveMaterial = (idx) => {
        setMaterials((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleMaterialTitleChange = (idx, value) => {
        setMaterials((prev) => prev.map((item, i) => (i === idx ? { ...item, title: value } : item)));
    };

    const resetForm = () => {
        setForm({
            course_name: '',
            category: '',
            level: 'HSC',
            duration: '',
            price: '0.00',
            status: 'PUBLISHED',
            description: '',
            syllabus: ''
        });
        setThumbnailFile(null);
        setVideoFile(null);
        setMaterials([]);
        if (thumbRef.current) thumbRef.current.value = '';
        if (videoRef.current) videoRef.current.value = '';
        if (materialsRef.current) materialsRef.current.value = '';
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!form.course_name.trim()) {
            setError('Course name is required.');
            return;
        }
        if (!form.category.trim()) {
            setError('Course category is required. Pick an existing category or type a new one.');
            return;
        }

        const priceNum = Number(form.price);
        if (!Number.isFinite(priceNum) || priceNum < 0) {
            setError('Price must be a valid non-negative number.');
            return;
        }

        const formData = new FormData();
        formData.append('course_name', form.course_name.trim());
        formData.append('category', form.category.trim());
        formData.append('level', form.level);
        formData.append('status', form.status);
        formData.append('price', priceNum.toFixed(2));
        if (form.duration.trim()) formData.append('duration', form.duration.trim());
        if (form.description.trim()) formData.append('description', form.description.trim());
        if (form.syllabus.trim()) formData.append('syllabus', form.syllabus.trim());
        if (thumbnailFile) formData.append('thumbnail', thumbnailFile);
        if (videoFile) formData.append('video', videoFile);

        if (materials.length > 0) {
            materials.forEach((item) => formData.append('materials', item.file));
            formData.append(
                'material_titles',
                JSON.stringify(materials.map((item) => item.title.trim()))
            );
        }

        setUploading(true);
        try {
            const res = await courseApi.createCourse(formData);
            toast.success(
                materials.length > 0
                    ? `Course "${res.data?.course_name}" uploaded with ${res.data?.materials_count ?? materials.length} material(s)!`
                    : `Course "${res.data?.course_name}" uploaded successfully!`
            );
            resetForm();
            onCreated?.(res.data);
        } catch (err) {
            setError(err.message);
        } finally {
            setUploading(false);
        }
    };

    return (
        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-sage/35 bg-cream/45">
                <h2 className="font-display text-xl font-semibold text-forest">Upload New Course</h2>
                <p className="text-xs text-charcoal/65 mt-1">
                    Upload your course details, dynamic category, thumbnail photo, intro video, and study materials all in one step.
                </p>
            </div>

            <form className="p-6 space-y-6" onSubmit={handleSubmit}>
                {error && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field label="Course Name" className="sm:col-span-2">
                        <input
                            className={inputClass}
                            value={form.course_name}
                            onChange={(e) => setForm((f) => ({ ...f, course_name: e.target.value }))}
                            placeholder="e.g. Plant Physiology & Photosynthesis"
                            maxLength={255}
                            required
                        />
                    </Field>

                    <Field label="Category (dynamic)" hint="Select existing or type a new category">
                        <input
                            list="dynamic-course-categories"
                            className={inputClass}
                            value={form.category}
                            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                            placeholder="e.g. Botany"
                            maxLength={100}
                            required
                        />
                        <datalist id="dynamic-course-categories">
                            {existingCategories.map((cat) => (
                                <option key={cat} value={cat} />
                            ))}
                        </datalist>
                    </Field>

                    <Field label="Academic Level">
                        <select
                            className={`${selectClass} w-full`}
                            value={form.level}
                            onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                            required
                        >
                            {COURSE_LEVELS.map((lvl) => (
                                <option key={lvl} value={lvl}>{lvl}</option>
                            ))}
                        </select>
                    </Field>

                    <Field label="Duration" optional>
                        <input
                            className={inputClass}
                            value={form.duration}
                            onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                            placeholder="e.g. 10 weeks"
                            maxLength={100}
                        />
                    </Field>

                    <Field label="Price (BDT)">
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            className={`${inputClass} tabular`}
                            value={form.price}
                            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        />
                    </Field>

                    <Field label="Publish Status">
                        <select
                            className={`${selectClass} w-full`}
                            value={form.status}
                            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                        >
                            <option value="PUBLISHED">PUBLISHED</option>
                            <option value="DRAFT">DRAFT</option>
                            <option value="ARCHIVED">ARCHIVED</option>
                        </select>
                    </Field>

                    <Field label="Description" optional className="sm:col-span-2 lg:col-span-3">
                        <textarea
                            className={textareaClass}
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Describe what students will learn in this course..."
                        />
                    </Field>

                    <Field label="Syllabus" optional className="sm:col-span-2 lg:col-span-3">
                        <textarea
                            className={textareaClass}
                            value={form.syllabus}
                            onChange={(e) => setForm((f) => ({ ...f, syllabus: e.target.value }))}
                            placeholder="Outline modules, topics, and learning outcomes..."
                        />
                    </Field>
                </div>

                {/* Direct Multer Media Uploads */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-forest flex items-center justify-between">
                            <span>Course Thumbnail Photo (JPG, PNG, WEBP)</span>
                            <span className="font-normal text-charcoal/50 text-[11px]">Max 10 MB</span>
                        </label>
                        <div
                            onClick={() => thumbRef.current?.click()}
                            className="cursor-pointer rounded-2xl border-2 border-dashed border-sage hover:border-botanical bg-cream/60 hover:bg-mint/40 transition p-5 text-center"
                        >
                            {thumbnailPreview ? (
                                <div className="relative">
                                    <img
                                        src={thumbnailPreview}
                                        alt="Course thumbnail preview"
                                        className="w-full h-44 object-cover rounded-xl"
                                    />
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setThumbnailFile(null);
                                            if (thumbRef.current) thumbRef.current.value = '';
                                        }}
                                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-forest/85 text-white flex items-center justify-center hover:bg-red-700 transition"
                                        aria-label="Remove photo"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                    <p className="text-xs text-forest font-medium mt-2 truncate">{thumbnailFile?.name}</p>
                                </div>
                            ) : (
                                <div className="py-6 space-y-2">
                                    <ImageIcon className="w-7 h-7 text-botanical mx-auto" />
                                    <p className="text-sm font-semibold text-forest">Click to upload thumbnail photo</p>
                                    <p className="text-xs text-charcoal/55">Direct upload via Multer</p>
                                </div>
                            )}
                            <input
                                ref={thumbRef}
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/*"
                                hidden
                                onChange={(e) => setThumbnailFile(e.target.files?.[0] || null)}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-forest flex items-center justify-between">
                            <span>Course Intro Video (MP4, WEBM, MOV, MKV)</span>
                            <span className="font-normal text-charcoal/50 text-[11px]">Max 200 MB</span>
                        </label>
                        <div
                            onClick={() => videoRef.current?.click()}
                            className="cursor-pointer rounded-2xl border-2 border-dashed border-sage hover:border-botanical bg-cream/60 hover:bg-mint/40 transition p-5 text-center"
                        >
                            {videoPreview ? (
                                <div className="relative" onClick={(e) => e.stopPropagation()}>
                                    <video
                                        src={videoPreview}
                                        controls
                                        className="w-full h-44 rounded-xl bg-forest object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setVideoFile(null);
                                            if (videoRef.current) videoRef.current.value = '';
                                        }}
                                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-forest/85 text-white flex items-center justify-center hover:bg-red-700 transition"
                                        aria-label="Remove video"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                    <p className="text-xs text-forest font-medium mt-2 truncate">{videoFile?.name}</p>
                                </div>
                            ) : (
                                <div className="py-6 space-y-2">
                                    <Film className="w-7 h-7 text-botanical mx-auto" />
                                    <p className="text-sm font-semibold text-forest">Click to upload course video</p>
                                    <p className="text-xs text-charcoal/55">Direct upload via Multer</p>
                                </div>
                            )}
                            <input
                                ref={videoRef}
                                type="file"
                                accept=".mp4,.webm,.mov,.mkv,video/*"
                                hidden
                                onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                            />
                        </div>
                    </div>
                </div>

                {/* Merged Study Materials Upload */}
                <div className="rounded-2xl border border-sage/60 bg-cream/40 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="font-display text-base font-semibold text-forest flex items-center gap-2">
                                <FileText className="w-4 h-4 text-botanical" />
                                Course Materials (Optional — up to 10 files)
                            </h3>
                            <p className="text-xs text-charcoal/60 mt-0.5">
                                Attach lecture PDFs, slides, DOC/DOCX, PPT/PPTX, TXT, or ZIP files (max 20 MB each). Students can view and download them on the course page.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => materialsRef.current?.click()}
                            className="h-9 px-4 rounded-xl border border-forest/30 bg-white hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Add Material Files
                        </button>
                        <input
                            ref={materialsRef}
                            type="file"
                            accept={ALLOWED_MATERIALS_EXT}
                            multiple
                            hidden
                            onChange={handleAddMaterials}
                        />
                    </div>

                    {materials.length > 0 && (
                        <ul className="space-y-2.5">
                            {materials.map((item, idx) => (
                                <li
                                    key={`${item.file.name}-${idx}`}
                                    className="bg-white rounded-xl border border-sage/50 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                                >
                                    <div className="flex-1 min-w-0">
                                        <input
                                            className="w-full h-9 px-3 rounded-lg border border-sage/70 bg-cream/30 text-sm text-forest focus:outline-none focus:ring-2 focus:ring-leaf/30"
                                            value={item.title}
                                            onChange={(e) => handleMaterialTitleChange(idx, e.target.value)}
                                            placeholder="Material title"
                                            maxLength={255}
                                        />
                                        <p className="text-[11px] text-charcoal/55 mt-1 truncate tabular">
                                            {item.file.name} · {formatBytes(item.file.size)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveMaterial(idx)}
                                        className="h-8 w-8 rounded-lg border border-red-200 bg-red-50 text-red-700 inline-flex items-center justify-center hover:bg-red-100 transition shrink-0"
                                        aria-label="Remove material"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-sage/30">
                    <button
                        type="button"
                        onClick={resetForm}
                        disabled={uploading}
                        className="h-10 px-4 rounded-xl border border-sage/80 bg-white hover:bg-cream text-sm font-medium text-charcoal transition disabled:opacity-50"
                    >
                        Reset
                    </button>
                    <button
                        type="submit"
                        disabled={uploading}
                        className="h-10 px-6 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-60"
                    >
                        {uploading ? <span className="spinner spinner-sm" /> : <Upload className="w-4 h-4" />}
                        {uploading ? 'Uploading course...' : 'Upload Course & Materials'}
                    </button>
                </div>
            </form>
        </section>
    );
};

export default CourseUploadForm;
