import React, { useEffect, useState } from 'react';
import {
    IconAlert,
    IconCheckCircle,
    IconChevronLeft,
    IconChevronRight,
    IconEye,
    IconEyeOff,
    IconX
} from './Icons';

export const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
};

export const formatPrice = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 'Free';
    return `৳${num.toFixed(2)}`;
};

export const formatBytes = (bytes) => {
    const num = Number(bytes);
    if (!Number.isFinite(num) || num <= 0) return '0 B';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

export const getInitials = (name = '') => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const StatusBadge = ({ status }) => {
    const raw = String(status || '').trim();
    const upper = raw.toUpperCase();

    let variant = 'badge-neutral';
    if (upper === 'ACTIVE' || upper === 'PUBLISHED') variant = 'badge-success';
    else if (upper === 'INACTIVE' || upper === 'DRAFT') variant = 'badge-warning';
    else if (upper === 'SUSPENDED') variant = 'badge-danger';
    else if (upper === 'ARCHIVED') variant = 'badge-neutral';
    else if (upper === 'ADMIN' || upper === 'TEACHER' || upper === 'STUDENT') variant = 'badge-primary';

    const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : 'Unknown';

    return (
        <span className={`badge ${variant}`}>
            <span className="badge-dot" />
            {label}
        </span>
    );
};

export const Avatar = ({ name, src, size = '' }) => {
    const [imgError, setImgError] = useState(false);
    const sizeClass = size ? `avatar-${size}` : '';

    return (
        <span className={`avatar ${sizeClass}`} title={name}>
            {src && !imgError ? (
                <img src={src} alt={name || 'Avatar'} onError={() => setImgError(true)} />
            ) : (
                getInitials(name)
            )}
        </span>
    );
};

export const Field = ({ label, optional, hint, hintType = '', children, className = '' }) => (
    <div className={`field ${className}`}>
        {label && (
            <label className="field-label">
                <span>{label}</span>
                {optional && <span className="field-optional">Optional</span>}
            </label>
        )}
        {children}
        {hint && <span className={`field-hint ${hintType}`}>{hint}</span>}
    </div>
);

export const PasswordInput = ({ value, onChange, placeholder = '••••••••', autoComplete, id, name, required = false }) => {
    const [visible, setVisible] = useState(false);

    return (
        <div className="input-with-icon">
            <input
                id={id}
                name={name}
                type={visible ? 'text' : 'password'}
                className="input has-right"
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                autoComplete={autoComplete}
                required={required}
            />
            <button
                type="button"
                className="input-action-right"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Hide password' : 'Show password'}
            >
                {visible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </button>
        </div>
    );
};

export const Modal = ({ open, onClose, title, subtitle, size = '', footer, children }) => {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
            <div className={`modal ${size ? `modal-${size}` : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <div className="modal-header">
                    <div>
                        <h3>{title}</h3>
                        {subtitle && <p>{subtitle}</p>}
                    </div>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close modal">
                        <IconX size={18} />
                    </button>
                </div>
                <div className="modal-body">{children}</div>
                {footer && <div className="modal-footer">{footer}</div>}
            </div>
        </div>
    );
};

export const ConfirmModal = ({
    open,
    onClose,
    onConfirm,
    title,
    description,
    confirmLabel = 'Confirm',
    confirmVariant = 'btn-danger',
    busy = false
}) => (
    <Modal
        open={open}
        onClose={busy ? undefined : onClose}
        title={title}
        size="sm"
        footer={(
            <>
                <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
                    Cancel
                </button>
                <button type="button" className={`btn ${confirmVariant}`} onClick={onConfirm} disabled={busy}>
                    {busy && <span className="spinner spinner-sm" />}
                    {confirmLabel}
                </button>
            </>
        )}
    >
        <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.6 }}>{description}</p>
    </Modal>
);

export const Pagination = ({ pagination, onPageChange }) => {
    if (!pagination || pagination.total === 0) return null;
    const { page, limit, total, total_pages: totalPages } = pagination;
    const start = (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);

    return (
        <div className="pagination">
            <span className="tabular">
                Showing <strong>{start}–{end}</strong> of <strong>{total}</strong>
            </span>
            <div className="pagination-controls">
                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                >
                    <IconChevronLeft size={14} />
                    Prev
                </button>
                <span className="tabular" style={{ padding: '0 6px', fontWeight: 500 }}>
                    Page {page} of {Math.max(1, totalPages)}
                </span>
                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                >
                    Next
                    <IconChevronRight size={14} />
                </button>
            </div>
        </div>
    );
};

export const EmptyState = ({ icon, title, description, action }) => (
    <div className="empty-state">
        {icon && <div className="empty-state-icon">{icon}</div>}
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
);

export const SkeletonRows = ({ rows = 4, cols = 4 }) => (
    <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {Array.from({ length: rows }).map((_, r) => (
            <div key={r} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 16 }}>
                {Array.from({ length: cols }).map((__, c) => (
                    <div key={c} className="skeleton" style={{ height: 18, width: c === 0 ? '85%' : '65%' }} />
                ))}
            </div>
        ))}
    </div>
);

export const ToastContainer = ({ toasts, onClose }) => (
    <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
                <span style={{
                    color: toast.type === 'success'
                        ? 'var(--success)'
                        : toast.type === 'error'
                            ? 'var(--danger)'
                            : 'var(--primary)',
                    display: 'flex',
                    marginTop: 1
                }}>
                    {toast.type === 'success' ? <IconCheckCircle size={17} /> : <IconAlert size={17} />}
                </span>
                <span className="toast-message">{toast.message}</span>
                <button type="button" className="toast-close" onClick={() => onClose(toast.id)} aria-label="Dismiss">
                    <IconX size={15} />
                </button>
            </div>
        ))}
    </div>
);
