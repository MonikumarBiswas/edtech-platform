import React, { useRef, useState } from 'react';
import { Download, FileText, Search, Trash2, Upload } from 'lucide-react';
import { materialApi } from '../../api/materialApi';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal, EmptyState, Field, SkeletonRows, formatBytes, formatDate, inputClass } from '../common/BotanicalUI';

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

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!activeLessonId) {
            toast.error('Load a lesson ID first.');
            return;
        }
        if (!selectedFile) {
            toast.error('Choose a file to upload.');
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

    const handleDelete = async () => {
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
        <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-sage/50 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-sage/35">
                    <h2 className="font-display text-lg font-semibold text-forest">Lesson Materials Manager</h2>
                    <p className="text-xs text-charcoal/65 mt-0.5">
                        Load a lesson by ID to inspect, upload, download, or remove resources (PDF, DOC, DOCX, PPT, PPTX, TXT, ZIP — max 20 MB).
                    </p>
                </div>
                <div className="p-6">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            fetchMaterials(lessonIdInput);
                        }}
                        className="flex flex-wrap items-end gap-3"
                    >
                        <div className="w-full sm:w-72">
                            <Field label="Lesson ID">
                                <div className="relative flex items-center">
                                    <Search className="w-4 h-4 text-botanical absolute left-3 pointer-events-none" />
                                    <input
                                        className={`${inputClass} pl-9 tabular`}
                                        placeholder="e.g. 1"
                                        value={lessonIdInput}
                                        onChange={(e) => setLessonIdInput(e.target.value)}
                                        inputMode="numeric"
                                    />
                                </div>
                            </Field>
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                        >
                            {loading && <span className="spinner spinner-sm" />}
                            Load materials
                        </button>
                    </form>
                    {error && (
                        <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                            {error}
                        </div>
                    )}
                </div>
            </section>

            {activeLessonId && !error && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <section className="bg-white rounded-2xl border border-sage/50 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-sage/35">
                            <h3 className="font-display text-base font-semibold text-forest">Upload Material</h3>
                            <p className="text-xs text-charcoal/65">Attaching to Lesson #{activeLessonId}</p>
                        </div>
                        <form className="p-6 space-y-4" onSubmit={handleUpload}>
                            <Field label="Title" optional>
                                <input
                                    className={inputClass}
                                    placeholder="Defaults to filename if blank"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    maxLength={255}
                                />
                            </Field>

                            <div
                                onClick={() => fileInputRef.current?.click()}
                                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                                onDragLeave={() => setDragging(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragging(false);
                                    const file = e.dataTransfer.files?.[0];
                                    if (file) setSelectedFile(file);
                                }}
                                className={`cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition ${
                                    dragging
                                        ? 'border-botanical bg-mint'
                                        : 'border-sage bg-cream/60 hover:border-botanical hover:bg-mint/50'
                                }`}
                            >
                                <Upload className="w-6 h-6 text-botanical mx-auto mb-2" />
                                <p className="text-sm font-semibold text-forest">
                                    {selectedFile ? selectedFile.name : 'Click or drag a file here'}
                                </p>
                                <p className="text-xs text-charcoal/60 mt-1">
                                    {selectedFile
                                        ? `${formatBytes(selectedFile.size)} selected`
                                        : 'PDF, DOC, DOCX, PPT, PPTX, TXT, ZIP up to 20 MB'}
                                </p>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={ALLOWED_EXT}
                                    hidden
                                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={uploading || !selectedFile}
                                className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                            >
                                {uploading ? <span className="spinner spinner-sm" /> : <Upload className="w-4 h-4" />}
                                Upload file
                            </button>
                        </form>
                    </section>

                    <section className="bg-white rounded-2xl border border-sage/50 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-sage/35">
                            <h3 className="font-display text-base font-semibold text-forest">Attached Materials</h3>
                            <p className="text-xs text-charcoal/65 tabular">{materials.length} file(s)</p>
                        </div>
                        {loading ? (
                            <SkeletonRows rows={3} cols={3} />
                        ) : materials.length === 0 ? (
                            <EmptyState
                                icon={<FileText className="w-6 h-6" />}
                                title="No materials yet"
                                description="Upload lecture notes, slides, or lab guides using the form."
                            />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-cream/60 border-b border-sage/35 text-[11px] uppercase tracking-wider text-earth">
                                        <tr>
                                            <th className="text-left px-5 py-3 font-semibold">File</th>
                                            <th className="text-left px-4 py-3 font-semibold">Size</th>
                                            <th className="text-right px-5 py-3 font-semibold">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-sage/25">
                                        {materials.map((item) => (
                                            <tr key={item.material_id} className="hover:bg-cream/40 transition">
                                                <td className="px-5 py-3.5">
                                                    <div className="font-semibold text-forest">{item.title}</div>
                                                    <div className="text-xs text-charcoal/55">{formatDate(item.uploaded_at)}</div>
                                                </td>
                                                <td className="px-4 py-3.5 text-xs tabular text-charcoal/70 whitespace-nowrap">
                                                    {formatBytes(item.file_size)}
                                                </td>
                                                <td className="px-5 py-3.5 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            disabled={downloadingId === item.material_id}
                                                            onClick={() => handleDownload(item)}
                                                            className="h-8 px-2.5 rounded-lg border border-sage/70 bg-white text-forest text-xs font-semibold inline-flex items-center gap-1 hover:bg-mint transition"
                                                        >
                                                            <Download className="w-3.5 h-3.5" />
                                                            Download
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(item)}
                                                            className="h-8 w-8 rounded-lg border border-red-200 bg-red-50 text-red-700 inline-flex items-center justify-center hover:bg-red-100 transition"
                                                            title="Delete material"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}

            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
                title="Delete material?"
                description={`"${deleteTarget?.title}" will be permanently removed from Lesson #${activeLessonId}.`}
                confirmLabel="Delete"
                busy={deleting}
            />
        </div>
    );
};

export default MaterialsPanel;
