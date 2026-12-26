import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Leaf, LogOut, Menu, Settings, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/BotanicalUI';

const DashboardLayout = ({ title, navItems = [], activeNav, onSelectNav, headerActions, children }) => {
    const { profile, role, logout } = useAuth();
    const navigate = useNavigate();
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleSelect = (key) => {
        onSelectNav(key);
        setMobileOpen(false);
    };

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    return (
        <div className="min-h-screen bg-cream flex">
            {mobileOpen && (
                <div
                    className="fixed inset-0 z-30 bg-forest/45 lg:hidden"
                    onClick={() => setMobileOpen(false)}
                />
            )}

            <aside
                className={`fixed top-0 left-0 bottom-0 z-40 w-64 bg-forest text-cream flex flex-col transition-transform duration-200 lg:translate-x-0 ${
                    mobileOpen ? 'translate-x-0 shadow-organic-lg' : '-translate-x-full'
                }`}
            >
                <div className="h-16 px-5 border-b border-sage/20 flex items-center justify-between">
                    {role === 'STUDENT' ? (
                        <Link to="/" className="flex items-center gap-2.5" title="Go to homepage">
                            <span className="w-8 h-8 rounded-lg bg-mint/15 border border-sage/25 flex items-center justify-center text-mint">
                                <Leaf className="w-4 h-4" />
                            </span>
                            <span className="font-display text-lg font-bold tracking-tight">FloraBio</span>
                        </Link>
                    ) : (
                        <div className="flex items-center gap-2.5 select-none">
                            <span className="w-8 h-8 rounded-lg bg-mint/15 border border-sage/25 flex items-center justify-center text-mint">
                                <Leaf className="w-4 h-4" />
                            </span>
                            <span className="font-display text-lg font-bold tracking-tight">FloraBio</span>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        className="lg:hidden p-1.5 rounded-lg text-mint/70 hover:text-white hover:bg-white/10"
                        aria-label="Close sidebar"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
                    <div className="px-3 pt-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sage/80">
                        Workspace
                    </div>
                    {navItems.map((item) => {
                        const active = activeNav === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => handleSelect(item.key)}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                                    active
                                        ? 'bg-mint text-forest font-semibold shadow-sm'
                                        : 'text-mint/80 hover:bg-white/10 hover:text-white'
                                }`}
                            >
                                {item.icon}
                                <span className="flex-1 text-left">{item.label}</span>
                                {item.badge !== undefined && item.badge !== null && (
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular ${
                                            active ? 'bg-forest/15 text-forest' : 'bg-white/10 text-mint'
                                        }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}

                    <div className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sage/80">
                        Account
                    </div>
                    <button
                        type="button"
                        onClick={() => handleSelect('settings')}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                            activeNav === 'settings'
                                ? 'bg-mint text-forest font-semibold shadow-sm'
                                : 'text-mint/80 hover:bg-white/10 hover:text-white'
                        }`}
                    >
                        <Settings className="w-4 h-4" />
                        <span>Settings</span>
                    </button>
                </nav>

                <div className="p-3.5 border-t border-sage/20 space-y-2.5">
                    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/10">
                        <Avatar name={profile?.name} src={profile?.profile_picture} size="sm" />
                        <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">{profile?.name}</div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-sage">{role}</div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/20 text-cream text-xs font-semibold flex items-center justify-center gap-2 transition"
                    >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign out
                    </button>
                </div>
            </aside>

            <div className="flex-1 lg:ml-64 min-w-0 flex flex-col">
                <header className="sticky top-0 z-20 h-16 px-4 sm:px-7 bg-cream/90 backdrop-blur-md border-b border-sage/45 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            className="lg:hidden p-2 rounded-xl text-forest hover:bg-mint"
                            aria-label="Open menu"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        <h1 className="font-display text-xl sm:text-2xl font-semibold text-forest truncate">
                            {title}
                        </h1>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">{headerActions}</div>
                </header>

                <main className="p-4 sm:p-7 max-w-7xl w-full mx-auto animate-fade-up">
                    {children}
                </main>
            </div>
        </div>
    );
};

export default DashboardLayout;
