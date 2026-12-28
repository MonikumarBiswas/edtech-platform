import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, X } from 'lucide-react';
import { API_BASE_URL } from '../../api/apiClient';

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

    let style = 'bg-cream text-charcoal/80 border-sage/60';
    if (upper === 'ACTIVE' || upper === 'PUBLISHED') {
        style = 'bg-mint text-botanical border-sage';
    } else if (upper === 'INACTIVE' || upper === 'DRAFT') {
        style = 'bg-[#f4eee3] text-earth border-[#d6c5ad]';
    } else if (upper === 'SUSPENDED') {
        style = 'bg-red-50 text-red-800 border-red-200';
    } else if (upper === 'ADMIN' || upper === 'TEACHER' || upper === 'STUDENT') {
        style = 'bg-forest/10 text-forest border-forest/20';
    }

    const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : 'Unknown';

    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${style}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {label}
        </span>
    );
};

export const resolveMediaUrl = (src) => {
    if (!src) return '';
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:') || src.startsWith('blob:')) {
        return src;
    }
    if (src.startsWith('/')) {
        return `${API_BASE_URL}${src}`;
    }
    return src;
};

export const Avatar = ({ name, src, size = 'md', className = '' }) => {
    const [error, setError] = useState(false);
    const resolvedSrc = resolveMediaUrl(src);

    useEffect(() => {
        setError(false);
    }, [resolvedSrc]);

    const sizes = {
        sm: 'w-8 h-8 text-xs',
        md: 'w-10 h-10 text-sm',
        lg: 'w-14 h-14 text-lg',
        xl: 'w-20 h-20 text-2xl'
    };

    return (
        <span
            className={`${sizes[size] || sizes.md} rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center font-semibold bg-gradient-to-br from-botanical to-leaf text-cream border-2 border-white shadow-sm ${className}`}
            title={name}
        >
            {resolvedSrc && !error ? (
                <img
                    src={resolvedSrc}
                    alt={name || 'Profile avatar'}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={() => setError(true)}
                />
            ) : (
                getInitials(name)
            )}
        </span>
    );
};

export const Field = ({ label, optional, hint, hintType = '', className = '', children }) => {
    const hintColor =
        hintType === 'error'
            ? 'text-red-700'
            : hintType === 'ok'
                ? 'text-botanical'
                : 'text-charcoal/55';

    return (
        <div className={`flex flex-col gap-1.5 ${className}`}>
            {label && (
                <label className="text-xs font-semibold text-forest flex items-center justify-between">
                    <span>{label}</span>
                    {optional && <span className="font-normal text-charcoal/50 text-[11px]">Optional</span>}
                </label>
            )}
            {children}
            {hint && <span className={`text-xs ${hintColor}`}>{hint}</span>}
        </div>
    );
};

export const inputClass =
    'w-full h-10 px-3.5 rounded-xl border border-sage/80 bg-white text-sm text-charcoal placeholder:text-charcoal/40 focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical transition';

export const selectClass =
    'h-10 px-3 rounded-xl border border-sage/80 bg-white text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical transition';

export const textareaClass =
    'w-full min-h-[96px] px-3.5 py-2.5 rounded-xl border border-sage/80 bg-white text-sm text-charcoal placeholder:text-charcoal/40 focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical transition resize-y';

export const PasswordInput = ({ value, onChange, placeholder = '••••••••', autoComplete, required = false, id, name }) => {
    const [visible, setVisible] = useState(false);

    return (
        <div className="relative flex items-center">
            <input
                id={id}
                name={name}
                type={visible ? 'text' : 'password'}
                className={`${inputClass} pr-10`}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                autoComplete={autoComplete}
                required={required}
            />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                className="absolute right-2.5 p-1.5 rounded-lg text-charcoal/50 hover:text-forest hover:bg-mint transition"
                aria-label={visible ? 'Hide password' : 'Show password'}
            >
                {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
        </div>
    );
};

export const Modal = ({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', footer, children }) => {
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
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest/55 backdrop-blur-[2px]"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white rounded-2xl border border-sage/50 shadow-organic-lg overflow-hidden animate-fade-up`}
            >
                <div className="px-6 py-4 border-b border-sage/35 bg-cream/60 flex items-start justify-between gap-4">
                    <div>
                        <h3 className="font-display text-xl font-semibold text-forest">{title}</h3>
                        {subtitle && <p className="text-xs text-charcoal/65 mt-0.5">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-charcoal/55 hover:text-forest hover:bg-mint transition"
                        aria-label="Close modal"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="p-6 overflow-y-auto">{children}</div>
                {footer && (
                    <div className="px-6 py-4 border-t border-sage/35 bg-cream/40 flex items-center justify-end gap-2.5">
                        {footer}
                    </div>
                )}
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
    danger = true,
    busy = false
}) => (
    <Modal
        open={open}
        onClose={busy ? undefined : onClose}
        title={title}
        maxWidth="max-w-md"
        footer={(
            <>
                <button
                    type="button"
                    onClick={onClose}
                    disabled={busy}
                    className="h-9 px-4 rounded-xl border border-sage/80 bg-white text-sm font-medium text-charcoal hover:bg-cream transition disabled:opacity-50"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={onConfirm}
                    disabled={busy}
                    className={`h-9 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition disabled:opacity-50 ${
                        danger ? 'bg-red-700 hover:bg-red-800' : 'bg-forest hover:bg-botanical'
                    }`}
                >
                    {busy && <span className="spinner spinner-sm" />}
                    {confirmLabel}
                </button>
            </>
        )}
    >
        <p className="text-sm text-charcoal/80 leading-relaxed">{description}</p>
    </Modal>
);

export const Pagination = ({ pagination, onPageChange }) => {
    if (!pagination || pagination.total === 0) return null;
    const { page, limit, total, total_pages: totalPages } = pagination;
    const start = (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);

    return (
        <div className="px-5 py-3.5 border-t border-sage/35 flex flex-wrap items-center justify-between gap-3 text-xs text-charcoal/70 bg-cream/30">
            <span className="tabular">
                Showing <strong className="text-forest">{start}–{end}</strong> of <strong className="text-forest">{total}</strong>
            </span>
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="h-8 px-3 rounded-lg border border-sage/70 bg-white text-forest font-medium inline-flex items-center gap-1 hover:bg-mint disabled:opacity-45 disabled:cursor-not-allowed transition"
                >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                </button>
                <span className="tabular font-medium px-1">
                    Page {page} of {Math.max(1, totalPages)}
                </span>
                <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="h-8 px-3 rounded-lg border border-sage/70 bg-white text-forest font-medium inline-flex items-center gap-1 hover:bg-mint disabled:opacity-45 disabled:cursor-not-allowed transition"
                >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
};

export const EmptyState = ({ icon, title, description, action }) => (
    <div className="py-14 px-6 text-center flex flex-col items-center gap-2.5">
        {icon && (
            <div className="w-12 h-12 rounded-2xl bg-mint text-botanical flex items-center justify-center mb-1">
                {icon}
            </div>
        )}
        <h3 className="font-display text-lg font-semibold text-forest">{title}</h3>
        {description && <p className="text-sm text-charcoal/65 max-w-md">{description}</p>}
        {action && <div className="mt-2">{action}</div>}
    </div>
);

export const SkeletonRows = ({ rows = 4, cols = 4 }) => (
    <div className="p-5 flex flex-col gap-3.5">
        {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {Array.from({ length: cols }).map((__, c) => (
                    <div key={c} className="skeleton h-4 rounded-md" style={{ width: c === 0 ? '85%' : '65%' }} />
                ))}
            </div>
        ))}
    </div>
);
