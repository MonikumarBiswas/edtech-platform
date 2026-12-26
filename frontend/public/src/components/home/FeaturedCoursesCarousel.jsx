import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import CourseCard from '../common/CourseCard';
import { EmptyState } from '../common/BotanicalUI';

const FeaturedCoursesCarousel = ({ courses = [], loading = false, error = '' }) => {
    const [offset, setOffset] = useState(0);
    const [visibleCount, setVisibleCount] = useState(4);

    useEffect(() => {
        const updateVisible = () => {
            if (window.innerWidth < 640) setVisibleCount(1);
            else if (window.innerWidth < 1024) setVisibleCount(2);
            else setVisibleCount(4);
        };
        updateVisible();
        window.addEventListener('resize', updateVisible);
        return () => window.removeEventListener('resize', updateVisible);
    }, []);

    const maxOffset = Math.max(0, courses.length - visibleCount);

    useEffect(() => {
        if (offset > maxOffset) setOffset(maxOffset);
    }, [offset, maxOffset]);

    const handlePrev = () => setOffset((prev) => Math.max(0, prev - 1));
    const handleNext = () => setOffset((prev) => Math.min(maxOffset, prev + 1));

    const slideWidthPercent = 100 / visibleCount;

    return (
        <section className="py-16 sm:py-20 bg-cream">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-leaf">
                            Curriculum
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest mt-1">
                            Featured Biology Courses
                        </h2>
                        <p className="text-sm text-charcoal/70 mt-2 max-w-xl">
                            Published courses crafted by our biology faculty, retrieved live from the academy database.
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {courses.length > visibleCount && (
                            <div className="flex items-center gap-2 mr-2">
                                <button
                                    type="button"
                                    onClick={handlePrev}
                                    disabled={offset === 0}
                                    aria-label="Previous courses"
                                    className="w-10 h-10 rounded-full border border-sage bg-white text-forest hover:bg-mint disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition shadow-sm"
                                >
                                    <ChevronLeft className="w-5 h-5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNext}
                                    disabled={offset >= maxOffset}
                                    aria-label="Next courses"
                                    className="w-10 h-10 rounded-full border border-sage bg-white text-forest hover:bg-mint disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition shadow-sm"
                                >
                                    <ChevronRight className="w-5 h-5" />
                                </button>
                            </div>
                        )}
                        <Link
                            to="/courses"
                            className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center gap-2 transition"
                        >
                            See All Courses
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>

                {error && (
                    <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm mb-6">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {[1, 2, 3, 4].map((n) => (
                            <div key={n} className="bg-white rounded-2xl border border-sage/40 overflow-hidden">
                                <div className="skeleton h-44 w-full" />
                                <div className="p-5 space-y-3">
                                    <div className="skeleton h-5 w-3/4 rounded" />
                                    <div className="skeleton h-3 w-1/2 rounded" />
                                    <div className="skeleton h-4 w-full rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : courses.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-sage/50">
                        <EmptyState
                            icon={<BookOpen className="w-6 h-6" />}
                            title="No published courses yet"
                            description="Once courses are published by an administrator, they will appear automatically in this carousel."
                            action={
                                <Link
                                    to="/courses"
                                    className="h-9 px-4 rounded-xl border border-sage bg-mint/60 text-forest text-sm font-semibold inline-flex items-center hover:bg-mint transition"
                                >
                                    Open Course Catalog
                                </Link>
                            }
                        />
                    </div>
                ) : (
                    <div className="overflow-hidden -mx-2.5 px-0.5 py-2">
                        <div
                            className="flex transition-transform duration-500 ease-out"
                            style={{ transform: `translateX(-${offset * slideWidthPercent}%)` }}
                        >
                            {courses.map((course) => (
                                <div
                                    key={course.course_id}
                                    className="shrink-0 px-2.5"
                                    style={{ width: `${slideWidthPercent}%` }}
                                >
                                    <CourseCard course={course} />
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
};

export default FeaturedCoursesCarousel;
