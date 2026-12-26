import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Filter, Search, X } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';
import CourseCard from '../../components/common/CourseCard';
import { EmptyState, Pagination, selectClass } from '../../components/common/BotanicalUI';
import { COURSE_LEVELS } from '../../data/botanicalData';

const BrowseCoursesPage = () => {
    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const level = searchParams.get('level') || '';
    const teacherId = searchParams.get('teacherId') || '';
    const price = searchParams.get('price') || '';
    const sort = searchParams.get('sort') || 'newest';
    const page = Number(searchParams.get('page') || 1) || 1;

    const [searchInput, setSearchInput] = useState(search);
    const [coursesData, setCoursesData] = useState({ items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } });
    const [categories, setCategories] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        setSearchInput(search);
    }, [search]);

    useEffect(() => {
        let active = true;
        publicApi.getTeachers({ limit: 50 })
            .then((res) => { if (active) setTeachers(res?.data?.items || []); })
            .catch(() => {});
        publicApi.getCategories()
            .then((res) => { if (active) setCategories(res?.data || []); })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');

        publicApi.getCourses({ search, category, level, teacherId, price, sort, page, limit: 12 })
            .then((res) => {
                if (active) setCoursesData(res?.data || { items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } });
            })
            .catch((err) => {
                if (active) setError(err.message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => { active = false; };
    }, [search, category, level, teacherId, price, sort, page]);

    const updateParam = (updates) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(updates).forEach(([k, v]) => {
            if (v === undefined || v === null || String(v).trim() === '') next.delete(k);
            else next.set(k, String(v).trim());
        });
        if (!('page' in updates)) next.delete('page');
        setSearchParams(next);
    };

    const hasFilters = Boolean(search || category || level || teacherId || price || (sort && sort !== 'newest'));

    return (
        <div className="min-h-screen flex flex-col bg-cream">
            <PublicHeader />

            <main className="flex-1">
                {/* Page Header */}
                <section className="bg-forest text-cream py-12 sm:py-14 botanical-pattern relative overflow-hidden">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage">Course Catalog</p>
                        <h1 className="font-display text-3xl sm:text-4xl font-semibold mt-1">
                            Browse Biology Courses
                        </h1>
                        <p className="text-sm sm:text-base text-mint/85 mt-2 max-w-2xl">
                            Explore published courses across botany, zoology, microbiology, genetics, cell biology, ecology, and biotechnology.
                        </p>

                        {/* Dynamic Discipline Pills from course_categories */}
                        {categories.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-6">
                                <button
                                    type="button"
                                    onClick={() => updateParam({ category: '' })}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
                                        !category
                                            ? 'bg-cream text-forest border-cream'
                                            : 'bg-white/10 text-mint border-sage/30 hover:bg-white/20'
                                    }`}
                                >
                                    All Categories
                                </button>
                                {categories.map((item) => {
                                    const active = category.toLowerCase() === item.category.toLowerCase();
                                    return (
                                        <button
                                            key={item.category}
                                            type="button"
                                            onClick={() => updateParam({ category: item.category })}
                                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
                                                active
                                                    ? 'bg-cream text-forest border-cream'
                                                    : 'bg-white/10 text-mint border-sage/30 hover:bg-white/20'
                                            }`}
                                        >
                                            {item.category}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                {/* Filter Bar + Results */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                    <div className="bg-white rounded-2xl border border-sage/50 p-4 sm:p-5 shadow-sm mb-8">
                        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    updateParam({ search: searchInput });
                                }}
                                className="flex-1 flex gap-2"
                            >
                                <div className="relative flex-1 flex items-center">
                                    <Search className="w-4 h-4 text-botanical absolute left-3.5 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={searchInput}
                                        onChange={(e) => setSearchInput(e.target.value)}
                                        placeholder="Search by course title, description, or syllabus..."
                                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-sage/80 bg-cream/40 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold transition shrink-0"
                                >
                                    Search
                                </button>
                            </form>

                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-charcoal/60">
                                    <Filter className="w-3.5 h-3.5" />
                                    Filter:
                                </span>
                                <select
                                    className={selectClass}
                                    value={level}
                                    onChange={(e) => updateParam({ level: e.target.value })}
                                    aria-label="Filter by academic level"
                                >
                                    <option value="">All Levels</option>
                                    {COURSE_LEVELS.map((lvl) => (
                                        <option key={lvl} value={lvl}>{lvl}</option>
                                    ))}
                                </select>
                                <select
                                    className={selectClass}
                                    value={teacherId}
                                    onChange={(e) => updateParam({ teacherId: e.target.value })}
                                    aria-label="Filter by teacher"
                                >
                                    <option value="">All Teachers</option>
                                    {teachers.map((t) => (
                                        <option key={t.user_id} value={t.user_id}>{t.name}</option>
                                    ))}
                                </select>
                                <select
                                    className={selectClass}
                                    value={price}
                                    onChange={(e) => updateParam({ price: e.target.value })}
                                    aria-label="Filter by price"
                                >
                                    <option value="">All Prices</option>
                                    <option value="free">Free</option>
                                    <option value="paid">Paid</option>
                                </select>
                                <select
                                    className={selectClass}
                                    value={sort}
                                    onChange={(e) => updateParam({ sort: e.target.value })}
                                    aria-label="Sort courses"
                                >
                                    <option value="newest">Newest</option>
                                    <option value="name_asc">Title (A–Z)</option>
                                    <option value="name_desc">Title (Z–A)</option>
                                    <option value="price_asc">Price: Low to High</option>
                                    <option value="price_desc">Price: High to Low</option>
                                </select>
                                {hasFilters && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchParams(new URLSearchParams())}
                                        className="h-10 px-3 rounded-xl border border-sage/70 bg-mint/50 hover:bg-mint text-forest text-xs font-semibold inline-flex items-center gap-1 transition"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                        Reset
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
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
                    ) : !coursesData.items?.length ? (
                        <div className="bg-white rounded-2xl border border-sage/50">
                            <EmptyState
                                icon={<BookOpen className="w-6 h-6" />}
                                title="No matching courses found"
                                description="Try clearing your search or choosing a different filter."
                                action={hasFilters && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchParams(new URLSearchParams())}
                                        className="h-9 px-4 rounded-xl bg-forest text-cream text-sm font-semibold"
                                    >
                                        Reset Filters
                                    </button>
                                )}
                            />
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {coursesData.items.map((course) => (
                                    <CourseCard key={course.course_id} course={course} />
                                ))}
                            </div>
                            <div className="mt-8 bg-white rounded-2xl border border-sage/50 overflow-hidden">
                                <Pagination
                                    pagination={coursesData.pagination}
                                    onPageChange={(nextPage) => updateParam({ page: nextPage })}
                                />
                            </div>
                        </>
                    )}
                </section>
            </main>

            <PublicFooter />
        </div>
    );
};

export default BrowseCoursesPage;
