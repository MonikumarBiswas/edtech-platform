import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Leaf, Mail, ShieldCheck } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Field, PasswordInput, inputClass } from '../../components/common/BotanicalUI';

const AUTH_IMAGE =
    'https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=1400&q=80';

const AuthPage = ({ mode = 'login' }) => {
    const { login, isAuthenticated, role, authError, setAuthError } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const location = useLocation();
    const redirectMessage = location.state?.message || '';
    const redirectFrom = location.state?.from || '';

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [emailCheck, setEmailCheck] = useState(null);

    useEffect(() => {
        if (isAuthenticated && role) {
            const fallback = role === 'ADMIN' ? '/admin' : role === 'TEACHER' ? '/teacher' : '/student';
            const target = redirectFrom && redirectFrom !== '/login' ? redirectFrom : fallback;
            navigate(target, { replace: true });
        }
    }, [isAuthenticated, role, navigate, redirectFrom]);

    useEffect(() => {
        setError('');
        setInfo(redirectMessage || '');
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setEmailCheck(null);
    }, [mode]);

    const handleEmailBlur = async () => {
        const trimmed = email.trim().toLowerCase();
        if (mode !== 'register' || !trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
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
        setBusy(true);
        try {
            const dash = await login(email.trim().toLowerCase(), password);
            toast.success('Welcome back to FloraBio Academy!');
            const target = dash.role === 'ADMIN' ? '/admin' : dash.role === 'TEACHER' ? '/teacher' : '/student';
            navigate(target, { replace: true });
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');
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
            navigate('/verify-email');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleVerifyEmail = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');
        if (!/^\d{6}$/.test(otp.trim())) {
            setError('Enter a valid 6-digit OTP.');
            return;
        }
        setBusy(true);
        try {
            const res = await authApi.verifyEmail({
                email: email.trim().toLowerCase(),
                otp: otp.trim()
            });
            toast.success(res.message || 'Email verified successfully!');
            navigate('/login');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleResendOtp = async () => {
        if (!email.trim()) {
            setError('Enter your email address first.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const res = await authApi.resendVerification(email.trim().toLowerCase());
            setInfo(res.message || 'If eligible, a verification OTP has been sent.');
            toast.info('OTP resend requested.');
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
        setBusy(true);
        try {
            const res = await authApi.forgotPassword(email.trim().toLowerCase());
            setInfo(res.message || 'If an eligible account exists, a reset OTP has been sent.');
            toast.info('Password reset OTP requested.');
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
        if (!/^\d{6}$/.test(otp.trim())) {
            setError('Enter a valid 6-digit OTP.');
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
            navigate('/login');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const displayError = error || authError;

    const copy = {
        login: {
            title: 'Sign in to FloraBio',
            subtitle: 'Student, Teacher, and Admin accounts all sign in from one secure portal.'
        },
        register: {
            title: 'Become a Student',
            subtitle: 'Create your account to join the botanical learning academy.'
        },
        verify: {
            title: 'Verify Your Email',
            subtitle: 'Enter the 6-digit OTP sent to your email address.'
        },
        forgot: {
            title: 'Forgot Password?',
            subtitle: 'We will send a 6-digit recovery code to your inbox.'
        },
        reset: {
            title: 'Reset Password',
            subtitle: 'Enter your OTP code and choose a new password.'
        }
    }[mode];

    return (
        <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-cream">
            {/* Botanical Visual Panel */}
            <aside className="lg:col-span-5 relative overflow-hidden bg-forest text-cream p-8 sm:p-12 flex flex-col justify-between">
                <img
                    src={AUTH_IMAGE}
                    alt="Botanical leaves"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-forest/90 via-forest/80 to-botanical/75" />

                <Link to="/" className="relative flex items-center gap-2.5 w-fit">
                    <span className="w-10 h-10 rounded-xl bg-mint/15 border border-sage/30 flex items-center justify-center">
                        <Leaf className="w-5 h-5 text-mint" />
                    </span>
                    <div>
                        <div className="font-display text-xl font-bold leading-none">FloraBio</div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sage mt-0.5">
                            Biology Academy
                        </div>
                    </div>
                </Link>

                <div className="relative my-10 lg:my-0 max-w-md space-y-4">
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">
                        Cultivate deep knowledge in the living sciences.
                    </h1>
                    <p className="text-sm sm:text-base text-mint/85 leading-relaxed">
                        Sign in once and the backend securely routes you to your Student Profile, Teacher Workspace, or Admin Control Center.
                    </p>
                    <div className="hidden lg:flex items-center gap-2.5 text-xs text-mint/80 pt-3">
                        <ShieldCheck className="w-4 h-4 text-sage" />
                        <span>JWT authentication with OTP verification &amp; token revocation</span>
                    </div>
                </div>

                <p className="relative hidden lg:block text-xs text-sage/80">
                    <Link to="/" className="hover:text-white underline underline-offset-4">
                        ← Back to FloraBio Homepage
                    </Link>
                </p>
            </aside>

            {/* Form Panel */}
            <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
                <div className="w-full max-w-md bg-white border border-sage/55 rounded-2xl shadow-organic p-7 sm:p-8 animate-fade-up">
                    <div className="mb-6">
                        <h2 className="font-display text-2xl font-semibold text-forest">{copy.title}</h2>
                        <p className="text-sm text-charcoal/65 mt-1">{copy.subtitle}</p>
                    </div>

                    {(mode === 'login' || mode === 'register') && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-mint/60 border border-sage/40 mb-6">
                            <Link
                                to="/login"
                                className={`h-9 rounded-lg text-sm font-semibold flex items-center justify-center transition ${
                                    mode === 'login' ? 'bg-white text-forest shadow-sm' : 'text-charcoal/65 hover:text-forest'
                                }`}
                            >
                                Sign in
                            </Link>
                            <Link
                                to="/register"
                                className={`h-9 rounded-lg text-sm font-semibold flex items-center justify-center transition ${
                                    mode === 'register' ? 'bg-white text-forest shadow-sm' : 'text-charcoal/65 hover:text-forest'
                                }`}
                            >
                                Register
                            </Link>
                        </div>
                    )}

                    {displayError && (
                        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{displayError}</span>
                        </div>
                    )}

                    {info && (
                        <div className="mb-4 p-3 rounded-xl bg-mint border border-sage text-forest text-xs flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-leaf" />
                            <span>{info}</span>
                        </div>
                    )}

                    {mode === 'login' && (
                        <form className="space-y-4" onSubmit={handleLogin}>
                            <Field label="Email address">
                                <div className="relative flex items-center">
                                    <Mail className="w-4 h-4 text-botanical/70 absolute left-3 pointer-events-none" />
                                    <input
                                        type="email"
                                        className={`${inputClass} pl-9`}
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
                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Sign in
                            </button>

                            <div className="flex items-center justify-between pt-2 text-xs">
                                <Link to="/forgot-password" className="font-medium text-botanical hover:underline">
                                    Forgot password?
                                </Link>
                                <Link to="/verify-email" className="font-medium text-charcoal/70 hover:text-forest hover:underline">
                                    Verify email OTP
                                </Link>
                            </div>
                        </form>
                    )}

                    {mode === 'register' && (
                        <form className="space-y-4" onSubmit={handleRegister}>
                            <Field label="Full name">
                                <input
                                    className={inputClass}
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
                                    className={inputClass}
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
                                    className={inputClass}
                                    placeholder="01711112222"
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
                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Create Student Account
                            </button>
                        </form>
                    )}

                    {mode === 'verify' && (
                        <form className="space-y-4" onSubmit={handleVerifyEmail}>
                            <Field label="Email address">
                                <input
                                    type="email"
                                    className={inputClass}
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
                                    className={`${inputClass} h-12 text-center text-xl font-bold tracking-[0.4em] tabular`}
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                />
                            </Field>
                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Verify Email
                            </button>
                            <div className="flex items-center justify-between pt-2 text-xs">
                                <button type="button" onClick={handleResendOtp} disabled={busy} className="font-medium text-botanical hover:underline">
                                    Resend OTP
                                </button>
                                <Link to="/login" className="font-medium text-charcoal/70 hover:text-forest hover:underline">
                                    Back to Sign in
                                </Link>
                            </div>
                        </form>
                    )}

                    {mode === 'forgot' && (
                        <form className="space-y-4" onSubmit={handleForgotPassword}>
                            <Field label="Account email">
                                <input
                                    type="email"
                                    className={inputClass}
                                    placeholder="you@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </Field>
                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Send Reset OTP
                            </button>
                            <div className="flex items-center justify-between pt-2 text-xs">
                                <Link to="/reset-password" className="font-medium text-charcoal/70 hover:text-forest hover:underline">
                                    Already have an OTP?
                                </Link>
                                <Link to="/login" className="font-medium text-botanical hover:underline">
                                    Back to Sign in
                                </Link>
                            </div>
                        </form>
                    )}

                    {mode === 'reset' && (
                        <form className="space-y-4" onSubmit={handleResetPassword}>
                            <Field label="Account email">
                                <input
                                    type="email"
                                    className={inputClass}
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
                                    className={`${inputClass} h-12 text-center text-xl font-bold tracking-[0.4em] tabular`}
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                />
                            </Field>
                            <Field label="New password" hint="Minimum 8 characters">
                                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required />
                            </Field>
                            <Field label="Confirm new password">
                                <PasswordInput value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                            </Field>
                            <button
                                type="submit"
                                disabled={busy}
                                className="w-full h-11 rounded-xl bg-forest hover:bg-botanical text-cream font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                            >
                                {busy && <span className="spinner spinner-sm" />}
                                Reset Password
                            </button>
                            <div className="flex justify-end pt-2 text-xs">
                                <Link to="/login" className="font-medium text-botanical hover:underline">
                                    Back to Sign in
                                </Link>
                            </div>
                        </form>
                    )}
                </div>
            </main>
        </div>
    );
};

export default AuthPage;
