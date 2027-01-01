import React, { useEffect, useState } from 'react';
import { publicApi } from '../../api/publicApi';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';
import HeroCarousel from '../../components/home/HeroCarousel';
import FeaturedCoursesCarousel from '../../components/home/FeaturedCoursesCarousel';
import CategoriesSection from '../../components/home/CategoriesSection';
import WhyChooseSection from '../../components/home/WhyChooseSection';
import TeacherShowcase from '../../components/home/TeacherShowcase';
import TestimonialsSection from '../../components/home/TestimonialsSection';

const HomePage = () => {
    const [courses, setCourses] = useState([]);
    const [categories, setCategories] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [coursesError, setCoursesError] = useState('');

    useEffect(() => {
        let active = true;

        const loadHomeData = async () => {
            setLoading(true);
            const [coursesRes, categoriesRes, teachersRes] = await Promise.allSettled([
                publicApi.getCourses({ limit: 12 }),
                publicApi.getCategories(),
                publicApi.getTeachers({ limit: 8 })
            ]);

            if (!active) return;

            if (coursesRes.status === 'fulfilled') {
                setCourses(coursesRes.value?.data?.items || []);
            } else {
                setCoursesError(coursesRes.reason?.message || 'Unable to load published courses.');
            }

            if (categoriesRes.status === 'fulfilled') {
                setCategories(categoriesRes.value?.data || []);
            }

            if (teachersRes.status === 'fulfilled') {
                setTeachers(teachersRes.value?.data?.items || []);
            }

            setLoading(false);
        };

        loadHomeData();
        return () => { active = false; };
    }, []);

    return (
        <div className="min-h-screen flex flex-col bg-cream">
            <PublicHeader />
            <main className="flex-1">
                <HeroCarousel />
                <FeaturedCoursesCarousel
                    courses={courses}
                    loading={loading}
                    error={coursesError}
                />
                <CategoriesSection categories={categories} loading={loading} />
                <WhyChooseSection />
                <TeacherShowcase teachers={teachers} loading={loading} />
                <TestimonialsSection testimonials={[]} />
            </main>
            <PublicFooter />
        </div>
    );
};

export default HomePage;
