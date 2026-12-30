import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import { courseApi } from '../../api/courseApi';
import { useToast } from '../../context/ToastContext';
import { COURSE_LEVELS, clearCourseThumbnail, getCourseThumbnail, saveCourseThumbnail } from '../../data/botanicalData';
import { Field, Modal, inputClass, selectClass, textareaClass } from '../common/BotanicalUI';

const COURSE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

const CourseEditModal = ({ open, course, onClose, onSaved }) => {
    const toast = useToast();
    const [form, setForm] = useState({
        course_name: '',
        category: '',
        level: 'HSC',
        description: '',
        syllabus: '',
        duration: '',
        price: '0.00',
        status: 'DRAFT'
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [thumbnailPreview, setThumbnailPreview] = useState('');
    const [thumbnailDirty, setThumbnailDirty] = useState(false);
    const [accessType, setAccessType] = useState('OPEN');
    const [accessTokenInput, setAccessTokenInput] = useState('');
    const [removingToken, setRemovingToken] = useState(false);

    useEffect(() => {
        if (course && open) {
            setForm({
                course_name: course.course_name || '',
                category: course.category || '',
                level: course.level || 'HSC',
                description: course.description || '',
                syllabus: course.syllabus || '',
                duration: course.duration || '',
                price: course.price !== null && course.price !== undefined ? String(Number(course.price).toFixed(2)) : '0.00',
                status: String(course.status || 'DRAFT').toUpperCase()
            });
            setThumbnailPreview(getCourseThumbnail(course));
            setThumbnailDirty(false);
            setAccessTokenInput('');
            setError('');
            courseApi.getCourseAccess(course.course_id)
                .then((res) => setAccessType(res?.data?.access_type || 'OPEN'))
                .catch(() => setAccessType('OPEN'));
        }
    }, [course, open]);

    const handleRemoveAccessToken = async () => {
        if (!course) return;
        setRemovingToken(true);
        setError('');
        try {
            await courseApi.removeCourseAccess(course.course_id);
            setAccessType('OPEN');
            setAccessTokenInput('');
            toast.success('Access token removed. Course is now open.');
        } catch (err) {
            setError(err.message);
        } finally {
            setRemovingToken(false);
        }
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
        reader.onload = () => {
            setThumbnailPreview(String(reader.result || ''));
            setThumbnailDirty(true);
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!course) return;
        setError('');

        const payload = {
            course_name: form.course_name.trim(),
            level: form.level,
            description: form.description.trim() || null,
            syllabus: form.syllabus.trim() || null,
            duration: form.duration.trim() || null,
            price: Number(form.price),
            status: form.status
        };
        if (form.category.trim()) {
            payload.category = form.category.trim();
        }

        if (!payload.course_name) {
            setError('Course name is required.');
            return;
        }
        if (!Number.isFinite(payload.price) || payload.price < 0) {
            setError('Price must be a valid non-negative number.');
            return;
        }

        setSaving(true);
        try {
            const res = await courseApi.updateCourse(course.course_id, payload);
            if (accessTokenInput.trim()) {
                await courseApi.updateCourseAccess(course.course_id, accessTokenInput.trim());
            }
            if (thumbnailDirty) {
                if (thumbnailPreview) {
                    saveCourseThumbnail(course.course_id, thumbnailPreview);
                } else {
                    clearCourseThumbnail(course.course_id);
                }
            }
            toast.success('Course updated successfully.');
            onSaved?.(res.data);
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
            title="Edit Course"
            subtitle={course ? `Course ID #${course.course_id}` : ''}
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
                        form="botanical-edit-course-form"
                        disabled={saving}
                        className="h-9 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                    >
                        {saving && <span className="spinner spinner-sm" />}
                        Save changes
                    </button>
                </>
            )}
        >
            <form id="botanical-edit-course-form" className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={handleSubmit}>
                {error && (
                    <div className="sm:col-span-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                        {error}
                    </div>
                )}

                <Field label="Course name" className="sm:col-span-2">
                    <input
                        className={inputClass}
                        value={form.course_name}
                        onChange={(e) => setForm((f) => ({ ...f, course_name: e.target.value }))}
                        maxLength={255}
                        required
                    />
                </Field>

                <Field label="Course Thumbnail" optional className="sm:col-span-2">
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-sage/50 bg-cream/30">
                        <div className="w-24 h-14 rounded-lg overflow-hidden border border-sage/50 bg-mint/40 flex items-center justify-center shrink-0">
                            {thumbnailPreview ? (
                                <img src={thumbnailPreview} alt="Thumbnail" className="w-full h-full object-cover" />
                            ) : (
                                <ImageIcon className="w-5 h-5 text-charcoal/40" />
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="h-8 px-3 rounded-lg bg-white border border-sage/80 hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                                <Upload className="w-3.5 h-3.5" />
                                Change Thumbnail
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
                                    onClick={() => {
                                        setThumbnailPreview('');
                                        setThumbnailDirty(true);
                                    }}
                                    className="h-8 px-2.5 rounded-lg border border-sage/70 bg-white hover:bg-cream text-charcoal/70 text-xs font-medium inline-flex items-center gap-1 transition"
                                >
                                    <X className="w-3.5 h-3.5" />
                                    Use Default
                                </button>
                            )}
                        </div>
                    </div>
                </Field>

                <Field label="Category" optional className="sm:col-span-2">
                    <input
                        className={inputClass}
                        value={form.category}
                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                        placeholder="e.g. Botany"
                        maxLength={100}
                    />
                </Field>

                <Field label="Duration" optional>
                    <input
                        className={inputClass}
                        value={form.duration}
                        onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                        placeholder="e.g. 8 weeks"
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
                        required
                    />
                </Field>

                <Field label="Status">
                    <select
                        className={`${selectClass} w-full`}
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    >
                        {COURSE_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                        ))}
                    </select>
                </Field>

                <Field
                    label={`Access Token (${accessType === 'TOKEN_REQUIRED' ? 'Protected' : 'Open'})`}
                    optional
                    hint={accessType === 'TOKEN_REQUIRED' ? 'Enter a new token to replace, or remove it below' : 'Leave blank to keep open'}
                    className="sm:col-span-2"
                >
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            className={`${inputClass} flex-1 min-w-[180px]`}
                            value={accessTokenInput}
                            onChange={(e) => setAccessTokenInput(e.target.value)}
                            placeholder={accessType === 'TOKEN_REQUIRED' ? 'Enter new token to update...' : 'Set access token (optional)'}
                            maxLength={100}
                        />
                        {accessType === 'TOKEN_REQUIRED' && (
                            <button
                                type="button"
                                onClick={handleRemoveAccessToken}
                                disabled={removingToken}
                                className="h-9 px-3 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold transition disabled:opacity-50"
                            >
                                {removingToken ? 'Removing...' : 'Remove Token'}
                            </button>
                        )}
                    </div>
                </Field>

                <Field label="Academic Level">
                    <select
                        className={`${selectClass} w-full`}
                        value={form.level}
                        onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                    >
                        {COURSE_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                    </select>
                </Field>

                <Field label="Description" optional className="sm:col-span-2">
                    <textarea
                        className={textareaClass}
                        value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Overview of what students will explore..."
                    />
                </Field>

                <Field label="Syllabus" optional className="sm:col-span-2">
                    <textarea
                        className={textareaClass}
                        value={form.syllabus}
                        onChange={(e) => setForm((f) => ({ ...f, syllabus: e.target.value }))}
                        placeholder="Topics, modules, and learning outcomes..."
                    />
                </Field>
            </form>
        </Modal>
    );
};

export default CourseEditModal;
