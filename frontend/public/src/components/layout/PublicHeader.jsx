import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, Leaf, LogOut, Menu, Settings, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/BotanicalUI';

const NAV_LINKS = [
    { to: '/', label: 'Home', end: true },
    { to: '/courses', label: 'Browse Courses' },
    { to: '/#categories', label: 'Categories' },
    { to: '/teachers', label: 'Teachers' },
    { to: '/about', label: 'About' },
    { to: '/contact', label: 'Contact' }
];

const PublicHeader = () => {
    const { isAuthenticated, profile, role, logout } = useAuth();
    const navigate = useNavigate();

    const [scrolled, setScrolled] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 18);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        const onClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);

    const dashboardPath =
        role === 'ADMIN' ? '/admin' : role === 'TEACHER' ? '/teacher' : '/student';

    const handleLogout = () => {
        setMenuOpen(false);
        setMobileOpen(false);
        logout();
        navigate('/');
    };

    const renderNavLink = (item, mobile = false) => {
        const cls = mobile
            ? 'block px-3 py-2.5 rounded-xl text-sm font-medium text-charcoal hover:bg-mint hover:text-forest transition'
            : ({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition ${
                      isActive ? 'text-forest bg-mint/90 font-semibold' : 'text-charcoal/80 hover:text-forest hover:bg-mint/60'
                  }`;

        if (item.to.includes('#')) {
            return (
                <a
                    key={item.to}
                    href={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={
                        mobile
                            ? 'block px-3 py-2.5 rounded-xl text-sm font-medium text-charcoal hover:bg-mint hover:text-forest transition'
                            : 'px-3 py-2 rounded-lg text-sm font-medium text-charcoal/80 hover:text-forest hover:bg-mint/60 transition'
                    }
                >
                    {item.label}
                </a>
            );
        }

        return (
            <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={cls}
            >
                {item.label}
            </NavLink>
        );
    };

    return (
        <header
            className={`sticky top-0 z-40 transition-all duration-300 ${
                scrolled
                    ? 'bg-cream/95 backdrop-blur-md border-b border-sage/50 shadow-sm'
                    : 'bg-cream/90 border-b border-sage/30'
            }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-4">
                {/* Brand */}
                <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
                    <span className="w-9 h-9 rounded-xl bg-forest text-cream flex items-center justify-center shadow-sm group-hover:bg-botanical transition">
                        <Leaf className="w-5 h-5" />
                    </span>
                    <div className="leading-tight">
                        <div className="font-display text-lg font-bold text-forest tracking-tight">FloraBio</div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-leaf -mt-0.5">
                            Biology Academy
                        </div>
                    </div>
                </Link>

                {/* Desktop nav */}
                <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
                    {NAV_LINKS.map((item) => renderNavLink(item))}
                </nav>

                {/* Right actions */}
                <div className="hidden lg:flex items-center gap-2.5 shrink-0">
                    {isAuthenticated ? (
                        <div className="relative" ref={dropdownRef}>
                            <button
                                type="button"
                                onClick={() => setMenuOpen((v) => !v)}
                                className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white border border-sage/60 hover:border-botanical transition shadow-sm"
                                aria-expanded={menuOpen}
                            >
                                <Avatar name={profile?.name} src={profile?.profile_picture} size="sm" />
                                <div className="text-left leading-tight max-w-[130px]">
                                    <div className="text-xs font-semibold text-forest truncate">{profile?.name}</div>
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-leaf">{role}</div>
                                </div>
                                <ChevronDown className="w-4 h-4 text-charcoal/60" />
                            </button>

                            {menuOpen && (
                                <div className="animate-fade-up absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-sage/50 shadow-organic-lg py-2 z-50">
                                    <div className="px-4 py-2 border-b border-sage/30 mb-1">
                                        <p className="text-xs font-semibold text-forest truncate">{profile?.name}</p>
                                        <p className="text-[11px] text-charcoal/60 truncate">{profile?.email}</p>
                                    </div>
                                    <Link
                                        to={dashboardPath}
                                        onClick={() => setMenuOpen(false)}
                                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-charcoal hover:bg-mint hover:text-forest transition"
                                    >
                                        <LayoutDashboard className="w-4 h-4 text-botanical" />
                                        My Dashboard
                                    </Link>
                                    <Link
                                        to={`${dashboardPath}?tab=settings`}
                                        onClick={() => setMenuOpen(false)}
                                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-charcoal hover:bg-mint hover:text-forest transition"
                                    >
                                        <Settings className="w-4 h-4 text-botanical" />
                                        Account Settings
                                    </Link>
                                    <div className="my-1 border-t border-sage/30" />
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-700 hover:bg-red-50 transition"
                                    >
                                        <LogOut className="w-4 h-4" />
                                        Sign out
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            <Link
                                to="/login"
                                className="h-9 px-4 rounded-xl text-sm font-semibold text-forest hover:bg-mint inline-flex items-center transition"
                            >
                                Login
                            </Link>
                            <Link
                                to="/register"
                                className="h-9 px-4 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center transition shadow-sm"
                            >
                                Register
                            </Link>
                        </>
                    )}
                </div>

                {/* Mobile toggle */}
                <button
                    type="button"
                    onClick={() => setMobileOpen((v) => !v)}
                    className="lg:hidden p-2 rounded-xl text-forest hover:bg-mint transition"
                    aria-label="Toggle navigation menu"
                >
                    {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
            </div>

            {/* Mobile drawer */}
            {mobileOpen && (
                <div className="lg:hidden border-t border-sage/40 bg-cream px-4 py-4 space-y-1.5 shadow-lg">
                    {NAV_LINKS.map((item) => renderNavLink(item, true))}
                    <div className="pt-3 mt-2 border-t border-sage/40 flex flex-col gap-2">
                        {isAuthenticated ? (
                            <>
                                <Link
                                    to={dashboardPath}
                                    onClick={() => setMobileOpen(false)}
                                    className="h-10 rounded-xl bg-forest text-cream text-sm font-semibold flex items-center justify-center gap-2"
                                >
                                    <LayoutDashboard className="w-4 h-4" />
                                    Go to {role} Dashboard
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="h-10 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm font-semibold flex items-center justify-center gap-2"
                                >
                                    <LogOut className="w-4 h-4" />
                                    Sign out
                                </button>
                            </>
                        ) : (
                            <div className="grid grid-cols-2 gap-2">
                                <Link
                                    to="/login"
                                    onClick={() => setMobileOpen(false)}
                                    className="h-10 rounded-xl border border-forest/30 bg-white text-forest text-sm font-semibold flex items-center justify-center"
                                >
                                    Login
                                </Link>
                                <Link
                                    to="/register"
                                    onClick={() => setMobileOpen(false)}
                                    className="h-10 rounded-xl bg-forest text-cream text-sm font-semibold flex items-center justify-center"
                                >
                                    Register
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
};

export default PublicHeader;
