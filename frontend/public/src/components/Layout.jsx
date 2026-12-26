import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { IconBrand, IconLogout, IconMenu, IconSettings, IconX } from './Icons';
import { Avatar } from './UI';

const Layout = ({ title, navItems = [], activeNav, onSelectNav, headerActions, children }) => {
    const { profile, role, logout } = useAuth();
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleNavClick = (key) => {
        onSelectNav(key);
        setMobileOpen(false);
    };

    return (
        <div className="app-shell">
            <div
                className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
                onClick={() => setMobileOpen(false)}
            />

            <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
                <div className="sidebar-brand">
                    <span className="brand-mark dark">
                        <IconBrand size={20} />
                    </span>
                    <span>EdTech LMS</span>
                    {mobileOpen && (
                        <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            style={{ marginLeft: 'auto' }}
                            onClick={() => setMobileOpen(false)}
                            aria-label="Close navigation"
                        >
                            <IconX size={18} />
                        </button>
                    )}
                </div>

                <nav className="sidebar-nav" aria-label="Main navigation">
                    <div className="sidebar-section-label">Workspace</div>
                    {navItems.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            className={`nav-item ${activeNav === item.key ? 'active' : ''}`}
                            onClick={() => handleNavClick(item.key)}
                        >
                            {item.icon}
                            <span>{item.label}</span>
                            {item.badge !== undefined && item.badge !== null && (
                                <span className="nav-item-badge">{item.badge}</span>
                            )}
                        </button>
                    ))}

                    <div className="sidebar-section-label" style={{ marginTop: 10 }}>Account</div>
                    <button
                        type="button"
                        className={`nav-item ${activeNav === 'settings' ? 'active' : ''}`}
                        onClick={() => handleNavClick('settings')}
                    >
                        <IconSettings size={18} />
                        <span>Settings</span>
                    </button>
                </nav>

                <div className="sidebar-footer">
                    <div className="sidebar-user">
                        <Avatar name={profile?.name} src={profile?.profile_picture} size="sm" />
                        <div className="sidebar-user-meta">
                            <div className="sidebar-user-name">{profile?.name || 'User'}</div>
                            <div className="sidebar-user-role">{role}</div>
                        </div>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm btn-full" onClick={logout}>
                        <IconLogout size={15} />
                        Sign out
                    </button>
                </div>
            </aside>

            <div className="main-column">
                <header className="topbar">
                    <div className="topbar-left">
                        <button
                            type="button"
                            className="btn btn-ghost btn-icon mobile-menu-btn"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Open navigation"
                        >
                            <IconMenu size={20} />
                        </button>
                        <h1 className="topbar-title">{title}</h1>
                    </div>
                    <div className="topbar-right">
                        {headerActions}
                    </div>
                </header>

                <main className="page-content">{children}</main>
            </div>
        </div>
    );
};

export default Layout;
