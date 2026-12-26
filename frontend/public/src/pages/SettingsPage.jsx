import React, { useEffect, useState } from 'react';
import { userApi } from '../services/api';
import { useAuth, useToast } from '../context/AuthContext';
import { IconLock, IconUser } from '../components/Icons';
import { Avatar, Field, PasswordInput, StatusBadge } from '../components/UI';

const SettingsPage = () => {
    const { profile, role, refreshDashboard } = useAuth();
    const toast = useToast();

    const [name, setName] = useState('');
    const [profilePicture, setProfilePicture] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState('');

    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState('');

    useEffect(() => {
        if (profile) {
            setName(profile.name || '');
            setProfilePicture(profile.profile_picture || '');
        }
    }, [profile]);

    const handleProfileSave = async (e) => {
        e.preventDefault();
        setProfileError('');

        if (!name.trim()) {
            setProfileError('Name cannot be empty.');
            return;
        }

        setSavingProfile(true);
        try {
            await userApi.updateProfile({
                name: name.trim(),
                profile_picture: profilePicture.trim() || null
            });
            await refreshDashboard();
            toast.success('Profile updated successfully.');
        } catch (err) {
            setProfileError(err.message);
        } finally {
            setSavingProfile(false);
        }
    };

    const handlePasswordSave = async (e) => {
        e.preventDefault();
        setPasswordError('');

        if (!oldPassword || !newPassword) {
            setPasswordError('Please fill in both password fields.');
            return;
        }
        if (newPassword.length < 8) {
            setPasswordError('New password must be at least 8 characters.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError('New passwords do not match.');
            return;
        }

        setSavingPassword(true);
        try {
            await userApi.changePassword({ oldPassword, newPassword });
            toast.success('Password changed successfully.');
            setOldPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setPasswordError(err.message);
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    <Avatar name={profile?.name} src={profilePicture || profile?.profile_picture} size="lg" />
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-slate-900 truncate">{profile?.name}</h2>
                        <p className="text-sm text-slate-500 truncate">{profile?.email}</p>
                        <div className="flex items-center gap-2 mt-2">
                            <StatusBadge status={role} />
                            <StatusBadge status={profile?.status} />
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Profile form */}
                <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                            <IconUser size={16} />
                        </span>
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900">Profile Information</h3>
                            <p className="text-xs text-slate-500">Update your display name and avatar URL</p>
                        </div>
                    </div>
                    <form className="p-6 space-y-4" onSubmit={handleProfileSave}>
                        {profileError && (
                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                                {profileError}
                            </div>
                        )}

                        <Field label="Full name">
                            <input
                                className="input"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={100}
                                required
                            />
                        </Field>

                        <Field label="Profile picture URL" optional hint="Use an https:// URL or leave blank for initials">
                            <input
                                className="input"
                                value={profilePicture}
                                onChange={(e) => setProfilePicture(e.target.value)}
                                placeholder="https://example.com/avatar.jpg"
                                maxLength={500}
                            />
                        </Field>

                        <Field label="Email address" hint="Email cannot be changed directly">
                            <input className="input bg-slate-50 text-slate-500 cursor-not-allowed" value={profile?.email || ''} disabled />
                        </Field>

                        <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                            {savingProfile && <span className="spinner spinner-sm" />}
                            Save profile
                        </button>
                    </form>
                </section>

                {/* Change password form */}
                <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                            <IconLock size={16} />
                        </span>
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900">Change Password</h3>
                            <p className="text-xs text-slate-500">Use a strong password with at least 8 characters</p>
                        </div>
                    </div>
                    <form className="p-6 space-y-4" onSubmit={handlePasswordSave}>
                        {passwordError && (
                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                                {passwordError}
                            </div>
                        )}

                        <Field label="Current password">
                            <PasswordInput
                                value={oldPassword}
                                onChange={(e) => setOldPassword(e.target.value)}
                                autoComplete="current-password"
                                required
                            />
                        </Field>

                        <Field label="New password">
                            <PasswordInput
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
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

                        <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                            {savingPassword && <span className="spinner spinner-sm" />}
                            Update password
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
};

export default SettingsPage;
