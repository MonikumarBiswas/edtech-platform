import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ allowedRoles = [], children }) => {
    const { isAuthenticated, role, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="min-h-screen bg-cream flex flex-col items-center justify-center gap-3 text-forest">
                <div className="spinner" />
                <p className="text-sm font-medium">Loading your botanical workspace...</p>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location.pathname }} replace />;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        const fallback =
            role === 'ADMIN'
                ? '/admin'
                : role === 'TEACHER'
                    ? '/teacher'
                    : '/student';
        return <Navigate to={fallback} replace />;
    }

    return children;
};

export default ProtectedRoute;
