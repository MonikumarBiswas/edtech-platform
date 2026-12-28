import React, { useEffect, useState } from 'react';
import { Lock, Upload, User } from 'lucide-react';
import { userApi } from '../../api/userApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Avatar, Field, PasswordInput, StatusBadge, inputClass } from '../../components/common/BotanicalUI';

const SettingsPage = () => {
    const { profile, role, refreshDashboard } = useAuth();
    const toast = useToast();

    const [name, setName] = useState('');
    const [profilePicture, setProfilePicture] = useState('');
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState('');
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState('');

    const handleAvatarSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProfileError('');
        const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.type)) {
            setProfileError('Invalid image format. Please select a JPG, JPEG, PNG, or WebP file.');
            return;
        }
        if (file.size > 3 * 1024 * 1024) {
            setProfileError('Profile picture must be smaller than 3 MB.');
            return;
        }
        setAvatarFile(file);
        const reader = new FileReader();
        reader.onload = () => setAvatarPreview(String(reader.result || ''));
        reader.readAsDataURL(file);
    };

    const handleAvatarUpload = async () => {
        if (!avatarFile) return;
        setProfileError('');
        setUploadingAvatar(true);
        try {
            const res = await userApi.uploadProfilePicture(avatarFile);
            const newUrl = res?.data?.profile_picture || '';
            setProfilePicture(newUrl);
            setAvatarFile(null);
            setAvatarPreview('');
            await refreshDashboard();
            toast.success('Profile picture uploaded successfully.');
        } catch (err) {
            setProfileError(err.message);
        } finally {
            setUploadingAvatar(false);
        }
    };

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
            <div className="bg-white border border-sage/50 rounded-2xl p-6 shadow-sm flex items-center gap-4">
                <Avatar name={profile?.name} src={avatarPreview || profilePicture || profile?.profile_picture} size="lg" />
                <div className="min-w-0">
                    <h2 className="font-display text-xl font-semibold text-forest truncate">{profile?.name}</h2>
                    <p className="text-sm text-charcoal/65 truncate">{profile?.email}</p>
                    <div className="flex items-center gap-2 mt-2">
                        <StatusBadge status={role} />
                        <StatusBadge status={profile?.status} />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-sage/35 flex items-center gap-2.5 bg-cream/40">
                        <span className="w-8 h-8 rounded-lg bg-mint text-botanical flex items-center justify-center">
                            <User className="w-4 h-4" />
                        </span>
                        <div>
                            <h3 className="font-display text-base font-semibold text-forest">Profile Information</h3>
                            <p className="text-xs text-charcoal/60">Update your display name and profile picture URL</p>
                        </div>
                    </div>
                    <form className="p-6 space-y-4" onSubmit={handleProfileSave}>
                        {profileError && (
                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">{profileError}</div>
                        )}
                        <Field label="Full name">
                            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
                        </Field>
                        <Field label="Upload Profile Picture" optional hint="JPG, JPEG, PNG, or WebP (max 3 MB)">
                            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-dashed border-sage/80 bg-cream/30">
                                <label className="h-9 px-3.5 rounded-xl bg-white border border-sage/80 hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                                    <Upload className="w-3.5 h-3.5" />
                                    {avatarFile ? 'Change File' : 'Choose Image'}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                        className="hidden"
                                        onChange={handleAvatarSelect}
                                    />
                                </label>
                                {avatarFile && (
                                    <button
                                        type="button"
                                        onClick={handleAvatarUpload}
                                        disabled={uploadingAvatar}
                                        className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                                    >
                                        {uploadingAvatar && <span className="spinner spinner-sm" />}
                                        {uploadingAvatar ? 'Uploading...' : 'Upload Picture'}
                                    </button>
                                )}
                                {avatarFile && (
                                    <span className="text-xs text-charcoal/70 truncate max-w-[180px]">
                                        {avatarFile.name}
                                    </span>
                                )}
                            </div>
                        </Field>
                        <Field label="Profile picture URL" optional>
                            <input
                                className={inputClass}
                                value={profilePicture}
                                onChange={(e) => setProfilePicture(e.target.value)}
                                placeholder="https://example.com/avatar.jpg"
                                maxLength={500}
                            />
                        </Field>
                        <Field label="Email address" hint="Email cannot be changed directly">
                            <input className={`${inputClass} bg-cream text-charcoal/55 cursor-not-allowed`} value={profile?.email || ''} disabled />
                        </Field>
                        <button
                            type="submit"
                            disabled={savingProfile}
                            className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                        >
                            {savingProfile && <span className="spinner spinner-sm" />}
                            Save Profile
                        </button>
                    </form>
                </section>

                <section className="bg-white border border-sage/50 rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-sage/35 flex items-center gap-2.5 bg-cream/40">
                        <span className="w-8 h-8 rounded-lg bg-[#f4eee3] text-earth flex items-center justify-center">
                            <Lock className="w-4 h-4" />
                        </span>
                        <div>
                            <h3 className="font-display text-base font-semibold text-forest">Change Password</h3>
                            <p className="text-xs text-charcoal/60">Minimum 8 characters required</p>
                        </div>
                    </div>
                    <form className="p-6 space-y-4" onSubmit={handlePasswordSave}>
                        {passwordError && (
                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">{passwordError}</div>
                        )}
                        <Field label="Current password">
                            <PasswordInput value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
                        </Field>
                        <Field label="New password">
                            <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                        </Field>
                        <Field label="Confirm new password">
                            <PasswordInput value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                        </Field>
                        <button
                            type="submit"
                            disabled={savingPassword}
                            className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-50"
                        >
                            {savingPassword && <span className="spinner spinner-sm" />}
                            Update Password
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
};

export default SettingsPage;
