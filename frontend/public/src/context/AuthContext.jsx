import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi';
import { dashboardApi } from '../api/dashboardApi';
import { getStoredToken, setStoredToken, setUnauthorizedHandler } from '../api/apiClient';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [token, setToken] = useState(() => getStoredToken());
    const [dashboard, setDashboard] = useState(null);
    const [loading, setLoading] = useState(() => Boolean(getStoredToken()));
    const [authError, setAuthError] = useState(null);

    const clearSession = useCallback((message = null) => {
        setStoredToken(null);
        setToken(null);
        setDashboard(null);
        setAuthError(message);
    }, []);

    useEffect(() => {
        setUnauthorizedHandler((message) => {
            clearSession(message || 'Your session has expired. Please sign in again.');
        });
        return () => setUnauthorizedHandler(null);
    }, [clearSession]);

    const refreshDashboard = useCallback(async (params = {}) => {
        if (!getStoredToken()) {
            clearSession();
            return null;
        }
        try {
            const response = await dashboardApi.getDashboard(params);
            setDashboard(response.data);
            setAuthError(null);
            return response.data;
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                clearSession(error.message);
            }
            throw error;
        }
    }, [clearSession]);

    useEffect(() => {
        let active = true;

        const hydrate = async () => {
            if (!getStoredToken()) {
                if (active) setLoading(false);
                return;
            }
            try {
                const response = await dashboardApi.getDashboard();
                if (active) {
                    setDashboard(response.data);
                    setAuthError(null);
                }
            } catch (error) {
                if (active && (error.status === 401 || error.status === 403)) {
                    clearSession(error.message);
                } else if (active) {
                    setAuthError(error.message);
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        hydrate();
        return () => { active = false; };
    }, [clearSession]);

    const login = useCallback(async (email, password, { asTeacher = false } = {}) => {
        const response = asTeacher
            ? await authApi.teacherLogin({ email, password })
            : await authApi.login({ email, password });

        const nextToken = response?.data?.token;
        if (!nextToken) {
            throw new Error('Login succeeded but no token was returned.');
        }

        setStoredToken(nextToken);
        setToken(nextToken);
        setAuthError(null);

        try {
            const dashResponse = await dashboardApi.getDashboard();
            setDashboard(dashResponse.data);
            return dashResponse.data;
        } catch (error) {
            clearSession(error.message);
            throw error;
        }
    }, [clearSession]);

    const logout = useCallback(() => {
        clearSession(null);
    }, [clearSession]);

    const value = useMemo(() => ({
        token,
        dashboard,
        role: dashboard?.role || null,
        roles: dashboard?.roles || [],
        profile: dashboard?.profile || null,
        isAuthenticated: Boolean(token && dashboard),
        loading,
        authError,
        setAuthError,
        login,
        logout,
        refreshDashboard
    }), [token, dashboard, loading, authError, login, logout, refreshDashboard]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
};
