import React, { useEffect, useState } from 'react';
import { BookPlus, Image as ImageIcon, Layers, Upload, X } from 'lucide-react';
import { courseApi } from '../../api/courseApi';
import { publicApi } from '../../api/publicApi';
import { useToast } from '../../context/ToastContext';
import { COURSE_LEVELS, saveCourseThumbnail } from '../../data/botanicalData';
import { Field, inputClass, selectClass, textareaClass } from '../common/BotanicalUI';

const CourseUploadForm = ({ onCreated }) => {
    const toast = useToast();

    const [existingCategories, setExistingCategories] = useState([]);
    const [form, setForm] = useState({
        course_name: '',
        category: '',
        level: 'HSC',
        duration: '',
        price: '0.00',
        status: 'DRAFT',
        accessToken: '',
        description: '',
        syllabus: ''
    });

    const [creating, setCreating] = useState(false);
    const [error, setError] = useState('');
    const [thumbnailPreview, setThumbnailPreview] = useState('');

    useEffect(() => {
        publicApi.getCategories()
            .then((res) => setExistingCategories((res?.data || []).map((c) => c.category)))
            .catch(() => {});
    }, []);

    const resetForm = () => {
        setForm({
            course_name: '',
            category: '',
            level: 'HSC',
            duration: '',
            price: '0.00',
            status: 'DRAFT',
            accessToken: '',
            description: '',
            syllabus: ''
        });
        setThumbnailPreview('');
        setError('');
    };

    const handleThumbnailChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setError('Please select a valid image file (PNG, JPG, WebP).');
            return;
        }
        if (file.size > 3 * 1024 * 1024) {
            setError('Thumbnail image must be smaller than 3 MB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => setThumbnailPreview(String(reader.result || ''));
        reader.readAsDataURL(file);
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

        const payload = {
            course_name: form.course_name.trim(),
            category: form.category.trim(),
            level: form.level,
            status: form.status,
            price: Number(priceNum.toFixed(2)),
            duration: form.duration.trim() || null,
            description: form.description.trim() || null,
            syllabus: form.syllabus.trim() || null,
            ...(form.accessToken.trim() ? { accessToken: form.accessToken.trim() } : {})
        };

        setCreating(true);
        try {
            const res = await courseApi.createCourse(payload);
            if (thumbnailPreview && res.data?.course_id) {
                saveCourseThumbnail(res.data.course_id, thumbnailPreview);
            }
            toast.success(`Course "${res.data?.course_name}" created! Now add modules, lessons, and materials.`);
            resetForm();
            onCreated?.(res.data);
        } catch (err) {
            setError(err.message);
        } finally {
            setCreating(false);
        }
    };

    return (
        <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-sage/35 bg-cream/45">
                <h2 className="font-display text-xl font-semibold text-forest">Create New Course</h2>
                <p className="text-xs text-charcoal/65 mt-1">
                    Step 1: Enter basic course details. After saving, you will manage Modules, Lessons, Documents, and Videos inside the course content workspace.
                </p>
            </div>

            <form className="p-6 space-y-6" onSubmit={handleSubmit}>
                {error && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                        {error}
                    </div>
                )}

                <div className="rounded-xl bg-mint/55 border border-sage/60 px-4 py-3 text-xs text-forest flex items-start gap-2.5">
                    <Layers className="w-4 h-4 text-botanical shrink-0 mt-0.5" />
                    <span>
                        PDFs, documents, and lecture videos are attached per lesson after creating the course (`Course → Modules → Lessons → Materials/Videos`).
                    </span>
                </div>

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

                    <Field label="Category" hint="Select existing or type a new category">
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
                            <option value="DRAFT">DRAFT</option>
                            <option value="PUBLISHED">PUBLISHED</option>
                            <option value="ARCHIVED">ARCHIVED</option>
                        </select>
                    </Field>

                    <Field label="Access Token" optional hint="Leave blank for open access to all authenticated students">
                        <input
                            className={inputClass}
                            value={form.accessToken}
                            onChange={(e) => setForm((f) => ({ ...f, accessToken: e.target.value }))}
                            placeholder="e.g. BIO-2026 (optional)"
                            maxLength={100}
                        />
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
                            placeholder="Outline topics and learning outcomes..."
                        />
                    </Field>

                    <Field label="Course Thumbnail Image" optional hint="If omitted, a default course thumbnail will be used" className="sm:col-span-2 lg:col-span-3">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border border-dashed border-sage/80 bg-cream/35">
                            <div className="w-40 h-24 rounded-lg overflow-hidden border border-sage/50 bg-mint/40 flex items-center justify-center shrink-0">
                                {thumbnailPreview ? (
                                    <img src={thumbnailPreview} alt="Course thumbnail preview" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="text-center text-charcoal/45 px-2">
                                        <ImageIcon className="w-6 h-6 mx-auto mb-1" />
                                        <span className="text-[11px] block">Default thumbnail</span>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <label className="h-9 px-4 rounded-xl bg-white border border-sage/80 hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                                    <Upload className="w-3.5 h-3.5" />
                                    {thumbnailPreview ? 'Change Image' : 'Upload Thumbnail'}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        onChange={handleThumbnailChange}
                                    />
                                </label>
                                {thumbnailPreview && (
                                    <button
                                        type="button"
                                        onClick={() => setThumbnailPreview('')}
                                        className="h-9 px-3 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1 transition"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                        Remove
                                    </button>
                                )}
                                <p className="w-full text-[11px] text-charcoal/55">
                                    Recommended 16:9 ratio (PNG, JPG, or WebP, max 3 MB).
                                </p>
                            </div>
                        </div>
                    </Field>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-sage/30">
                    <button
                        type="button"
                        onClick={resetForm}
                        disabled={creating}
                        className="h-10 px-4 rounded-xl border border-sage/80 bg-white hover:bg-cream text-sm font-medium text-charcoal transition disabled:opacity-50"
                    >
                        Reset
                    </button>
                    <button
                        type="submit"
                        disabled={creating}
                        className="h-10 px-6 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-60"
                    >
                        {creating ? <span className="spinner spinner-sm" /> : <BookPlus className="w-4 h-4" />}
                        {creating ? 'Creating course...' : 'Create Course & Manage Content'}
                    </button>
                </div>
            </form>
        </section>
    );
};

export default CourseUploadForm;
