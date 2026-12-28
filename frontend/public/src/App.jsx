import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './components/common/ErrorBoundary';
import ProtectedRoute from './components/common/ProtectedRoute';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';

import HomePage from './pages/public/HomePage';
import BrowseCoursesPage from './pages/public/BrowseCoursesPage';
import CourseDetailsPage from './pages/public/CourseDetailsPage';
import TeachersPage from './pages/public/TeachersPage';
import AboutPage from './pages/public/AboutPage';
import ContactPage from './pages/public/ContactPage';

import AuthPage from './pages/auth/AuthPage';

import StudentDashboard from './pages/dashboard/StudentDashboard';
import TeacherDashboard from './pages/dashboard/TeacherDashboard';
import AdminDashboard from './pages/dashboard/AdminDashboard';

function App() {
    return (
        <ErrorBoundary>
            <ToastProvider>
                <AuthProvider>
                    <BrowserRouter>
                        <Routes>
                            {/* Public Website */}
                            <Route path="/" element={<HomePage />} />
                            <Route path="/courses" element={<BrowseCoursesPage />} />
                            <Route
                                path="/courses/:courseId"
                                element={(
                                    <ProtectedRoute>
                                        <CourseDetailsPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route path="/teachers" element={<TeachersPage />} />
                            <Route path="/about" element={<AboutPage />} />
                            <Route path="/contact" element={<ContactPage />} />

                            {/* Authentication */}
                            <Route path="/login" element={<AuthPage mode="login" />} />
                            <Route path="/register" element={<AuthPage mode="register" />} />
                            <Route path="/verify-email" element={<AuthPage mode="verify" />} />
                            <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
                            <Route path="/reset-password" element={<AuthPage mode="reset" />} />

                            {/* Role-Protected Dashboards */}
                            <Route
                                path="/student"
                                element={
                                    <ProtectedRoute allowedRoles={['STUDENT']}>
                                        <StudentDashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/teacher"
                                element={
                                    <ProtectedRoute allowedRoles={['TEACHER']}>
                                        <TeacherDashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin"
                                element={
                                    <ProtectedRoute allowedRoles={['ADMIN']}>
                                        <AdminDashboard />
                                    </ProtectedRoute>
                                }
                            />

                            {/* Fallback */}
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </BrowserRouter>
                </AuthProvider>
            </ToastProvider>
        </ErrorBoundary>
    );
}

export default App;
