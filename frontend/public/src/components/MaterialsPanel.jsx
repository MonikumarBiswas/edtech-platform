import React, { useRef, useState } from 'react';
import { materialApi } from '../services/api';
import { useToast } from '../context/AuthContext';
import { IconDownload, IconFile, IconSearch, IconTrash, IconUpload } from './Icons';
import { ConfirmModal, EmptyState, Field, SkeletonRows, formatBytes, formatDate } from './UI';

const ALLOWED_EXT = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.zip';

const MaterialsPanel = () => {
    const toast = useToast();
    const fileInputRef = useRef(null);

    const [lessonIdInput, setLessonIdInput] = useState('');
    const [activeLessonId, setActiveLessonId] = useState('');
    const [materials, setMaterials] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const [selectedFile, setSelectedFile] = useState(null);
    const [title, setTitle] = useState('');
    const [dragging, setDragging] = useState(false);
    const [uploading, setUploading] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [downloadingId, setDownloadingId] = useState(null);

    const fetchMaterials = async (id) => {
        const cleanId = String(id).trim();
        if (!/^\d+$/.test(cleanId) || Number(cleanId) <= 0) {
            setError('Enter a valid positive integer Lesson ID.');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await materialApi.getLessonMaterials(cleanId);
            setMaterials(res.data || []);
            setActiveLessonId(cleanId);
        } catch (err) {
            setMaterials([]);
            setActiveLessonId(cleanId);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleLookup = (e) => {
        e.preventDefault();
        fetchMaterials(lessonIdInput);
    };

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!activeLessonId) {
            toast.error('Load a lesson ID first before uploading.');
            return;
        }
        if (!selectedFile) {
            toast.error('Please select a file to upload.');
            return;
        }

        setUploading(true);
        try {
            await materialApi.uploadMaterial(activeLessonId, selectedFile, title);
            toast.success('Material uploaded successfully.');
            setSelectedFile(null);
            setTitle('');
            if (fileInputRef.current) fileInputRef.current.value = '';
            await fetchMaterials(activeLessonId);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUploading(false);
        }
    };

    const handleDownload = async (item) => {
        setDownloadingId(item.material_id);
        try {
            await materialApi.downloadMaterial(item.material_id, item.title);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDownloadingId(null);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await materialApi.deleteMaterial(deleteTarget.material_id);
            toast.success('Material deleted.');
            setDeleteTarget(null);
            await fetchMaterials(activeLessonId);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="form-stack" style={{ gap: 20 }}>
            <div className="card">
                <div className="card-header">
                    <div>
                        <div className="card-title">Lesson Materials Manager</div>
                        <div className="card-subtitle">
                            Load a lesson by ID to inspect, upload, download, or remove course materials (PDF, DOC, DOCX, PPT, PPTX, TXT, ZIP — max 20 MB).
                        </div>
                    </div>
                </div>
                <div className="card-body">
                    <form onSubmit={handleLookup} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                        <div style={{ flex: '1 1 240px', maxWidth: 320 }}>
                            <Field label="Lesson ID">
                                <div className="input-with-icon">
                                    <span className="input-icon-left"><IconSearch size={15} /></span>
                                    <input
                                        className="input has-left tabular"
                                        placeholder="e.g. 1"
                                        value={lessonIdInput}
                                        onChange={(e) => setLessonIdInput(e.target.value)}
                                        inputMode="numeric"
                                    />
                                </div>
                            </Field>
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading && <span className="spinner spinner-sm" />}
                            Load materials
                        </button>
                    </form>
                    {error && <div className="alert alert-error" style={{ marginTop: 14 }}>{error}</div>}
                </div>
            </div>

            {activeLessonId && !error && (
                <div className="two-col">
                    <div className="card">
                        <div className="card-header">
                            <div>
                                <div className="card-title">Upload Material</div>
                                <div className="card-subtitle">Attaching to Lesson #{activeLessonId}</div>
                            </div>
                        </div>
                        <form className="card-body form-stack" onSubmit={handleUpload}>
                            <Field label="Title" optional>
                                <input
                                    className="input"
                                    placeholder="Defaults to the filename if left blank"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    maxLength={255}
                                />
                            </Field>

                            <div
                                className={`dropzone ${dragging ? 'active' : ''}`}
                                onClick={() => fileInputRef.current?.click()}
                                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                                onDragLeave={() => setDragging(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragging(false);
                                    const file = e.dataTransfer.files?.[0];
                                    if (file) setSelectedFile(file);
                                }}
                            >
                                <IconUpload size={22} />
                                <div className="dropzone-title">
                                    {selectedFile ? selectedFile.name : 'Click to choose or drag & drop a file'}
                                </div>
                                <div className="dropzone-hint">
                                    {selectedFile
                                        ? `${formatBytes(selectedFile.size)} selected`
                                        : 'PDF, DOC, DOCX, PPT, PPTX, TXT, ZIP up to 20 MB'}
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={ALLOWED_EXT}
                                    hidden
                                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                />
                            </div>

                            <button type="submit" className="btn btn-primary" disabled={uploading || !selectedFile}>
                                {uploading ? <span className="spinner spinner-sm" /> : <IconUpload size={15} />}
                                Upload file
                            </button>
                        </form>
                    </div>

                    <div className="card">
                        <div className="card-header">
                            <div>
                                <div className="card-title">Attached Materials</div>
                                <div className="card-subtitle tabular">{materials.length} file(s) in Lesson #{activeLessonId}</div>
                            </div>
                        </div>

                        {loading ? (
                            <SkeletonRows rows={3} cols={3} />
                        ) : materials.length === 0 ? (
                            <EmptyState
                                icon={<IconFile size={22} />}
                                title="No materials yet"
                                description="Upload slides, PDFs, or reference files using the form on the left."
                            />
                        ) : (
                            <div className="table-wrap">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>File</th>
                                            <th>Size</th>
                                            <th style={{ textAlign: 'right' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {materials.map((item) => (
                                            <tr key={item.material_id}>
                                                <td>
                                                    <div className="cell-primary">{item.title}</div>
                                                    <div className="cell-secondary">{formatDate(item.uploaded_at)}</div>
                                                </td>
                                                <td className="tabular">{formatBytes(item.file_size)}</td>
                                                <td>
                                                    <div className="row-actions">
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            disabled={downloadingId === item.material_id}
                                                            onClick={() => handleDownload(item)}
                                                        >
                                                            <IconDownload size={14} />
                                                            Download
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger-soft btn-sm btn-icon"
                                                            title="Delete material"
                                                            onClick={() => setDeleteTarget(item)}
                                                        >
                                                            <IconTrash size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDeleteConfirm}
                title="Delete material?"
                description={`"${deleteTarget?.title}" will be permanently removed from Lesson #${activeLessonId} and deleted from storage.`}
                confirmLabel="Delete"
                busy={deleting}
            />
        </div>
    );
};

export default MaterialsPanel;
