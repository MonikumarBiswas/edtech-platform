import React, { useEffect, useState } from 'react';
import { courseApi } from '../services/api';
import { useToast } from '../context/AuthContext';
import { Field, Modal } from './UI';

const COURSE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

const CourseEditModal = ({ open, course, onClose, onSaved }) => {
    const toast = useToast();
    const [form, setForm] = useState({
        course_name: '',
        description: '',
        syllabus: '',
        duration: '',
        price: '0.00',
        status: 'DRAFT'
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (course && open) {
            setForm({
                course_name: course.course_name || '',
                description: course.description || '',
                syllabus: course.syllabus || '',
                duration: course.duration || '',
                price: course.price !== null && course.price !== undefined ? String(Number(course.price).toFixed(2)) : '0.00',
                status: String(course.status || 'DRAFT').toUpperCase()
            });
            setError('');
        }
    }, [course, open]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!course) return;
        setError('');

        const payload = {
            course_name: form.course_name.trim(),
            description: form.description.trim() || null,
            syllabus: form.syllabus.trim() || null,
            duration: form.duration.trim() || null,
            price: Number(form.price),
            status: form.status
        };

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
                    <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button type="submit" form="edit-course-form" className="btn btn-primary" disabled={saving}>
                        {saving && <span className="spinner spinner-sm" />}
                        Save changes
                    </button>
                </>
            )}
        >
            <form id="edit-course-form" className="form-grid" onSubmit={handleSubmit}>
                {error && <div className="alert alert-error col-span-2">{error}</div>}

                <Field label="Course name" className="col-span-2">
                    <input
                        className="input"
                        value={form.course_name}
                        onChange={(e) => setForm((f) => ({ ...f, course_name: e.target.value }))}
                        maxLength={255}
                        required
                    />
                </Field>

                <Field label="Duration" optional>
                    <input
                        className="input"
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
                        className="input tabular"
                        value={form.price}
                        onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        required
                    />
                </Field>

                <Field label="Status" className="col-span-2">
                    <select
                        className="select"
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    >
                        {COURSE_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                        ))}
                    </select>
                </Field>

                <Field label="Description" optional className="col-span-2">
                    <textarea
                        className="textarea"
                        value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Short overview of what learners will build..."
                    />
                </Field>

                <Field label="Syllabus" optional className="col-span-2">
                    <textarea
                        className="textarea"
                        value={form.syllabus}
                        onChange={(e) => setForm((f) => ({ ...f, syllabus: e.target.value }))}
                        placeholder="Module outline, topics, and outcomes..."
                    />
                </Field>
            </form>
        </Modal>
    );
};

export default CourseEditModal;
