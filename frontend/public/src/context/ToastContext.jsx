import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);
    const timersRef = useRef(new Map());

    const removeToast = useCallback((id) => {
        const timer = timersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const addToast = useCallback((message, type = 'info', duration = 4200) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
        const timer = setTimeout(() => removeToast(id), duration);
        timersRef.current.set(id, timer);
    }, [removeToast]);

    useEffect(() => () => {
        timersRef.current.forEach((timer) => clearTimeout(timer));
        timersRef.current.clear();
    }, []);

    const value = useMemo(() => ({
        success: (msg) => addToast(msg, 'success'),
        error: (msg) => addToast(msg, 'error', 5200),
        info: (msg) => addToast(msg, 'info')
    }), [addToast]);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div
                className="fixed top-5 right-5 z-[100] flex flex-col gap-2.5 w-[min(360px,calc(100vw-2.5rem))] pointer-events-none"
                role="status"
                aria-live="polite"
            >
                {toasts.map((toast) => {
                    const borderColor =
                        toast.type === 'success'
                            ? 'border-l-leaf'
                            : toast.type === 'error'
                                ? 'border-l-red-600'
                                : 'border-l-botanical';
                    const Icon =
                        toast.type === 'success'
                            ? CheckCircle2
                            : toast.type === 'error'
                                ? AlertCircle
                                : Info;
                    const iconColor =
                        toast.type === 'success'
                            ? 'text-leaf'
                            : toast.type === 'error'
                                ? 'text-red-600'
                                : 'text-botanical';

                    return (
                        <div
                            key={toast.id}
                            className={`pointer-events-auto animate-fade-up flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-white border border-sage/50 border-l-4 ${borderColor} shadow-organic text-sm text-charcoal`}
                        >
                            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                            <span className="flex-1 leading-snug">{toast.message}</span>
                            <button
                                type="button"
                                onClick={() => removeToast(toast.id)}
                                className="text-charcoal/40 hover:text-forest transition p-0.5"
                                aria-label="Dismiss notification"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
};

export const useToast = () => {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast must be used within ToastProvider');
    return ctx;
};
