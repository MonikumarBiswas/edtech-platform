import React, { useState } from 'react';
import { authApi } from '../services/api';
import { useAuth, useToast } from '../context/AuthContext';
import {
    IconAlert,
    IconBook,
    IconBrand,
    IconCheckCircle,
    IconLock,
    IconMail,
    IconShield,
    IconTeacher
} from '../components/Icons';
import { Field, PasswordInput } from '../components/UI';

const MODES = {
    LOGIN: 'login',
    REGISTER: 'register',
    VERIFY: 'verify',
    FORGOT: 'forgot',
    RESET: 'reset'
};

const AuthPage = () => {
    const { login, authError, setAuthError } = useAuth();
    const toast = useToast();

    const [mode, setMode] = useState(MODES.LOGIN);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');

    // Form fields
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [emailCheck, setEmailCheck] = useState(null); // { exists, message }

    const switchMode = (nextMode, { clearMessages = true } = {}) => {
        setMode(nextMode);
        if (clearMessages) {
            setError('');
            setInfo('');
            setAuthError?.(null);
        }
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setEmailCheck(null);
    };

    const handleEmailBlur = async () => {
        const trimmed = email.trim().toLowerCase();
        if (mode !== MODES.REGISTER || !trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            setEmailCheck(null);
            return;
        }
        try {
            const res = await authApi.checkEmail(trimmed);
            setEmailCheck({
                exists: Boolean(res.exists),
                message: res.exists ? 'This email is already registered.' : 'Email is available.'
            });
        } catch {
            setEmailCheck(null);
        }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');
        setAuthError?.(null);

        if (!email.trim() || !password) {
            setError('Email and password are required.');
            return;
        }

        setBusy(true);
        try {
            await login(email.trim().toLowerCase(), password);
            toast.success('Welcome back!');
        } catch (err) {
            setError(err.message);
            if (err.status === 403 && /verify your email/i.test(err.message)) {
                setInfo('Verify your email with the 6-digit OTP sent to your inbox.');
            }
        } finally {
            setBusy(false);
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (!name.trim() || !email.trim()) {
            setError('Name and email are required.');
            return;
        }
        if (password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        setBusy(true);
        try {
            const res = await authApi.register({
                name: name.trim(),
                email: email.trim().toLowerCase(),
                password,
                phone: phone.trim() || undefined
            });
            toast.success(res.message || 'Account created! Please verify your email.');
            switchMode(MODES.VERIFY, { clearMessages: false });
            setInfo(res.message || 'Enter the 6-digit OTP sent to your email.');
        } catch (err) {
            setError(err.message);
            if (err.status === 503) {
                switchMode(MODES.VERIFY, { clearMessages: false });
                setInfo('Account created, but email delivery failed. Click "Resend OTP" below.');
            }
        } finally {
            setBusy(false);
        }
    };

    const handleVerifyEmail = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (!email.trim() || !/^\d{6}$/.test(otp.trim())) {
            setError('Enter your email and a valid 6-digit OTP.');
            return;
        }

        setBusy(true);
        try {
            const res = await authApi.verifyEmail({
                email: email.trim().toLowerCase(),
                otp: otp.trim()
            });
            toast.success(res.message || 'Email verified successfully!');
            switchMode(MODES.LOGIN, { clearMessages: false });
            setInfo('Email verified. You can now sign in.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleResendOtp = async () => {
        setError('');
        setInfo('');
        if (!email.trim()) {
            setError('Enter your email address first.');
            return;
        }

        setBusy(true);
        try {
            const res = await authApi.resendVerification(email.trim().toLowerCase());
            setInfo(res.message || 'If eligible, a verification OTP has been sent.');
            toast.info('Verification OTP requested.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleForgotPassword = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (!email.trim()) {
            setError('Enter your email address.');
            return;
        }

        setBusy(true);
        try {
            const res = await authApi.forgotPassword(email.trim().toLowerCase());
            switchMode(MODES.RESET, { clearMessages: false });
            setInfo(res.message || 'If an eligible account exists, a reset OTP has been sent.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (!email.trim() || !/^\d{6}$/.test(otp.trim())) {
            setError('Enter a valid email and 6-digit OTP.');
            return;
        }
        if (password.length < 8) {
            setError('New password must be at least 8 characters.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        setBusy(true);
        try {
            const res = await authApi.resetPassword({
                email: email.trim().toLowerCase(),
                otp: otp.trim(),
                newPassword: password
            });
            toast.success(res.message || 'Password reset successfully!');
            switchMode(MODES.LOGIN, { clearMessages: false });
            setInfo('Password updated. Please sign in with your new password.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const displayError = error || authError;

    const headerCopy = {
        [MODES.LOGIN]: {
            title: 'Sign in to EdTech LMS',
            subtitle: 'One unified portal for students, teachers, and administrators.'
        },
        [MODES.REGISTER]: {
            title: 'Create your account',
            subtitle: 'Register with your email to get started.'
        },
        [MODES.VERIFY]: {
            title: 'Verify your email',
            subtitle: 'Enter the 6-digit code sent to your inbox.'
        },
        [MODES.FORGOT]: {
            title: 'Forgot password?',
            subtitle: 'We will send a 6-digit reset OTP to your email.'
        },
        [MODES.RESET]: {
            title: 'Reset your password',
            subtitle: 'Enter the OTP from your email and choose a new password.'
        }
    }[mode];

    return (
        <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
            {/* Left Brand Hero */}
            <aside className="lg:col-span-5 relative overflow-hidden p-8 sm:p-12 flex flex-col justify-between bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white">
                <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-indigo-400/20 blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-purple-400/20 blur-3xl pointer-events-none" />

                <div className="relative flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center backdrop-blur">
                        <IconBrand size={22} />
                    </span>
                    <span className="text-xl font-bold tracking-tight">EdTech LMS</span>
                </div>

                <div className="relative my-10 lg:my-0 max-w-md space-y-5">
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-medium text-indigo-100">
                        Role-based unified workspace
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight">
                        Learn, teach, and manage from one clean dashboard.
                    </h1>
                    <p className="text-indigo-100/85 text-sm sm:text-base leading-relaxed">
                        Sign in once and the backend automatically routes you to your Student Profile, Teacher Studio, or Admin Control Center.
                    </p>

                    <div className="hidden lg:flex flex-col gap-3 pt-3">
                        <div className="flex items-center gap-3 text-sm text-indigo-50/95">
                            <span className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                                <IconBook size={16} />
                            </span>
                            <span>Student profile with verified account overview</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-indigo-50/95">
                            <span className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                                <IconTeacher size={16} />
                            </span>
                            <span>Teacher dashboard for assigned courses &amp; materials</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-indigo-50/95">
                            <span className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                                <IconShield size={16} />
                            </span>
                            <span>Admin controls for courses, teachers, students &amp; access</span>
                        </div>
                    </div>
                </div>

                <p className="relative hidden lg:block text-xs text-indigo-200/75">
                    Protected with JWT authentication, OTP verification &amp; role-based access control.
                </p>
            </aside>

            {/* Right Auth Panel */}
            <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
                <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg shadow-slate-200/60 p-7 sm:p-8">
                    <div className="mb-6">
                        <h2 className="text-2xl font-bold tracking-tight text-slate-900">{headerCopy.title}</h2>
                        <p className="text-sm text-slate-500 mt-1.5">{headerCopy.subtitle}</p>
                    </div>

                    {(mode === MODES.LOGIN || mode === MODES.REGISTER) && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-6">
                            <button
                                type="button"
                                className={`h-9 rounded-lg text-sm font-semibold transition ${
                                    mode === MODES.LOGIN
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700'
                                }`}
                                onClick={() => switchMode(MODES.LOGIN)}
                            >
                                Sign in
                            </button>
                            <button
                                type="button"
                                className={`h-9 rounded-lg text-sm font-semibold transition ${
                                    mode === MODES.REGISTER
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700'
                                }`}
                                onClick={() => switchMode(MODES.REGISTER)}
                            >
                                Create account
                            </button>
                        </div>
                    )}

                    {displayError && (
                        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex items-start gap-2.5">
                            <span className="mt-0.5 shrink-0"><IconAlert size={16} /></span>
                            <span>{displayError}</span>
                        </div>
                    )}

                    {info && (
                        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs sm:text-sm flex items-start gap-2.5">
                            <span className="mt-0.5 shrink-0"><IconCheckCircle size={16} /></span>
                            <span>{info}</span>
                        </div>
                    )}

                    {/* LOGIN */}
                    {mode === MODES.LOGIN && (
                        <form className="space-y-4" onSubmit={handleLogin}>
                            <Field label="Email address">
                                <div className="relative flex items-center">
                                    <span className="absolute left-3 text-slate-400 pointer-events-none"><IconMail size={16} /></span>
                                    <input
                                        type="email"
                                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                        placeholder="you@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        autoComplete="email"
                                        required
                                    />
                                </div>
                            </Field>

                            <Field label="Password">
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="current-password"
                                    required
                                />
                            </Field>

                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Sign in
                            </button>

                            <div className="flex items-center justify-between pt-2 text-xs">
                                <button
                                    type="button"
                                    className="font-medium text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.FORGOT)}
                                >
                                    Forgot password?
                                </button>
                                <button
                                    type="button"
                                    className="font-medium text-slate-600 hover:text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.VERIFY)}
                                >
                                    Verify email OTP
                                </button>
                            </div>
                        </form>
                    )}

                    {/* REGISTER */}
                    {mode === MODES.REGISTER && (
                        <form className="space-y-4" onSubmit={handleRegister}>
                            <Field label="Full name">
                                <input
                                    type="text"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                    placeholder="e.g. Rahim Uddin"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    maxLength={100}
                                    required
                                />
                            </Field>

                            <Field
                                label="Email address"
                                hint={emailCheck?.message}
                                hintType={emailCheck ? (emailCheck.exists ? 'error' : 'ok') : ''}
                            >
                                <input
                                    type="email"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                    placeholder="you@example.com"
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        if (emailCheck) setEmailCheck(null);
                                    }}
                                    onBlur={handleEmailBlur}
                                    autoComplete="email"
                                    required
                                />
                            </Field>

                            <Field label="Phone number" optional>
                                <input
                                    type="tel"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                    placeholder="e.g. 01711112222"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    maxLength={20}
                                />
                            </Field>

                            <Field label="Password" hint="Minimum 8 characters">
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>

                            <Field label="Confirm password">
                                <PasswordInput
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>

                            <button
                                type="submit"
                                disabled={busy || emailCheck?.exists}
                                className="w-full h-11 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Create account
                            </button>
                        </form>
                    )}

                    {/* VERIFY EMAIL */}
                    {mode === MODES.VERIFY && (
                        <form className="space-y-4" onSubmit={handleVerifyEmail}>
                            <Field label="Email address">
                                <input
                                    type="email"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                    placeholder="you@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </Field>

                            <Field label="6-digit OTP">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    className="w-full h-12 px-3 rounded-xl border border-slate-300 bg-white text-center text-xl font-bold tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition tabular"
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                />
                            </Field>

                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Verify email
                            </button>

                            <div className="flex items-center justify-between pt-2 text-xs">
                                <button
                                    type="button"
                                    disabled={busy}
                                    className="font-medium text-brand-700 hover:underline disabled:opacity-50"
                                    onClick={handleResendOtp}
                                >
                                    Resend OTP
                                </button>
                                <button
                                    type="button"
                                    className="font-medium text-slate-600 hover:text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.LOGIN)}
                                >
                                    Back to sign in
                                </button>
                            </div>
                        </form>
                    )}

                    {/* FORGOT PASSWORD */}
                    {mode === MODES.FORGOT && (
                        <form className="space-y-4" onSubmit={handleForgotPassword}>
                            <Field label="Account email">
                                <div className="relative flex items-center">
                                    <span className="absolute left-3 text-slate-400 pointer-events-none"><IconMail size={16} /></span>
                                    <input
                                        type="email"
                                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                        placeholder="you@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </Field>

                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Send reset OTP
                            </button>

                            <div className="flex items-center justify-between pt-2 text-xs">
                                <button
                                    type="button"
                                    className="font-medium text-slate-600 hover:text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.RESET)}
                                >
                                    Already have an OTP?
                                </button>
                                <button
                                    type="button"
                                    className="font-medium text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.LOGIN)}
                                >
                                    Back to sign in
                                </button>
                            </div>
                        </form>
                    )}

                    {/* RESET PASSWORD */}
                    {mode === MODES.RESET && (
                        <form className="space-y-4" onSubmit={handleResetPassword}>
                            <Field label="Account email">
                                <input
                                    type="email"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition"
                                    placeholder="you@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </Field>

                            <Field label="6-digit OTP">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    className="w-full h-12 px-3 rounded-xl border border-slate-300 bg-white text-center text-xl font-bold tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-600 transition tabular"
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                />
                            </Field>

                            <Field label="New password" hint="Minimum 8 characters">
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>

                            <Field label="Confirm new password">
                                <PasswordInput
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>

                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                            >
                                {busy ? <span className="spinner spinner-sm" /> : <IconLock size={15} />}
                                Reset password
                            </button>

                            <div className="flex justify-end pt-2 text-xs">
                                <button
                                    type="button"
                                    className="font-medium text-brand-700 hover:underline"
                                    onClick={() => switchMode(MODES.LOGIN)}
                                >
                                    Back to sign in
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </main>
        </div>
    );
};

export default AuthPage;
