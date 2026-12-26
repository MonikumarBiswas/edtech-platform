import React, { useState } from 'react';
import { useAuth, useToast } from '../context/AuthContext';
import Layout from '../components/Layout';
import SettingsPage from './SettingsPage';
import { IconCheckCircle, IconRefresh, IconUser } from '../components/Icons';
import { Avatar, StatusBadge, formatDate } from '../components/UI';

const StudentDashboard = () => {
    const { profile, roles, refreshDashboard } = useAuth();
    const toast = useToast();
    const [activeNav, setActiveNav] = useState('profile');
    const [refreshing, setRefreshing] = useState(false);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await refreshDashboard();
            toast.success('Profile refreshed.');
        } catch (err) {
            toast.error(err.message);
        } finally {
            setRefreshing(false);
        }
    };

    const navItems = [
        { key: 'profile', label: 'My Profile', icon: <IconUser size={18} /> }
    ];

    const infoItems = [
        { label: 'Student ID', value: `#${profile?.user_id ?? '—'}` },
        { label: 'Full Name', value: profile?.name || '—' },
        { label: 'Email Address', value: profile?.email || '—' },
        { label: 'Phone Number', value: profile?.phone || 'Not provided', muted: !profile?.phone },
        { label: 'Account Status', value: <StatusBadge status={profile?.status} /> },
        { label: 'Assigned Roles', value: (roles || []).join(', ') || 'STUDENT' },
        {
            label: 'Email Verification',
            value: profile?.email_verified_at ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                    <IconCheckCircle size={15} />
                    Verified on {formatDate(profile.email_verified_at)}
                </span>
            ) : 'Pending verification'
        },
        {
            label: 'Phone Verification',
            value: profile?.phone_verified_at
                ? `Verified on ${formatDate(profile.phone_verified_at)}`
                : 'Not verified',
            muted: !profile?.phone_verified_at
        },
        { label: 'Member Since', value: formatDate(profile?.created_at) }
    ];

    return (
        <Layout
            title={activeNav === 'settings' ? 'Account Settings' : 'Student Profile'}
            navItems={navItems}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            headerActions={
                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRefresh}
                    disabled={refreshing}
                >
                    <IconRefresh size={14} className={refreshing ? 'animate-spin' : ''} />
                    Refresh
                </button>
            }
        >
            {activeNav === 'settings' ? (
                <SettingsPage />
            ) : (
                <div className="space-y-6">
                    {/* Hero Card */}
                    <section className="relative overflow-hidden bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-sm">
                        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-indigo-100/60 blur-2xl pointer-events-none" />
                        <div className="relative flex flex-wrap items-center justify-between gap-5">
                            <div className="flex items-center gap-5 min-w-0">
                                <Avatar name={profile?.name} src={profile?.profile_picture} size="xl" />
                                <div className="min-w-0">
                                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
                                        {profile?.name}
                                    </h2>
                                    <p className="text-sm text-slate-500 mt-0.5 truncate">{profile?.email}</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-3">
                                        <StatusBadge status="STUDENT" />
                                        <StatusBadge status={profile?.status} />
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setActiveNav('settings')}
                            >
                                Edit Profile
                            </button>
                        </div>
                    </section>

                    {/* Basic Information Grid */}
                    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-200">
                            <h3 className="text-base font-semibold text-slate-900">Basic Information</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Your verified personal details retrieved from the student account.
                            </p>
                        </div>
                        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {infoItems.map((item) => (
                                <div
                                    key={item.label}
                                    className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex flex-col gap-1.5"
                                >
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                        {item.label}
                                    </span>
                                    <span className={`text-sm break-words ${item.muted ? 'text-slate-400 font-normal' : 'text-slate-900 font-medium'}`}>
                                        {item.value}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            )}
        </Layout>
    );
};

export default StudentDashboard;
