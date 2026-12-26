import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, GraduationCap, Search } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';
import { Avatar, EmptyState, Pagination } from '../../components/common/BotanicalUI';

const TeachersPage = () => {
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');

        publicApi.getTeachers({ search, page, limit: 12 })
            .then((res) => { if (active) setData(res?.data || { items: [], pagination: { total: 0, page: 1, limit: 12, total_pages: 0 } }); })
            .catch((err) => { if (active) setError(err.message); })
            .finally(() => { if (active) setLoading(false); });

        return () => { active = false; };
    }, [search, page]);

    return (
        <div className="min-h-screen flex flex-col bg-cream">
            <PublicHeader />

            <main className="flex-1">
                <section className="bg-forest text-cream py-12 sm:py-14 botanical-pattern">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage">Faculty Directory</p>
                        <h1 className="font-display text-3xl sm:text-4xl font-semibold mt-1">Our Biology Teachers</h1>
                        <p className="text-sm sm:text-base text-mint/85 mt-2 max-w-2xl">
                            Meet the active educators leading instruction across FloraBio Academy.
                        </p>
                    </div>
                </section>

                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            setPage(1);
                            setSearch(searchInput.trim());
                        }}
                        className="max-w-md mb-8 flex gap-2"
                    >
                        <div className="relative flex-1 flex items-center">
                            <Search className="w-4 h-4 text-botanical absolute left-3.5 pointer-events-none" />
                            <input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search by name or qualification..."
                                className="w-full h-10 pl-10 pr-3 rounded-xl border border-sage/80 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-leaf/30 focus:border-botanical"
                            />
                        </div>
                        <button type="submit" className="h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold transition">
                            Search
                        </button>
                    </form>

                    {error && (
                        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>
                    )}

                    {loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                            {[1, 2, 3, 4].map((n) => (
                                <div key={n} className="bg-white rounded-2xl border border-sage/40 p-6 space-y-3">
                                    <div className="skeleton w-16 h-16 rounded-full mx-auto" />
                                    <div className="skeleton h-4 w-2/3 mx-auto rounded" />
                                    <div className="skeleton h-3 w-1/2 mx-auto rounded" />
                                </div>
                            ))}
                        </div>
                    ) : !data.items?.length ? (
                        <div className="bg-white rounded-2xl border border-sage/50">
                            <EmptyState
                                icon={<GraduationCap className="w-6 h-6" />}
                                title="No teachers found"
                                description="Active teacher profiles created by administrators will appear here."
                            />
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                                {data.items.map((teacher) => (
                                    <article
                                        key={teacher.user_id}
                                        className="bg-white rounded-2xl border border-sage/50 p-6 text-center flex flex-col items-center gap-3 shadow-sm hover:shadow-organic transition"
                                    >
                                        <Avatar name={teacher.name} src={teacher.profile_picture} size="xl" />
                                        <div className="w-full">
                                            <h2 className="font-display text-lg font-semibold text-forest truncate">{teacher.name}</h2>
                                            <p className="text-xs font-medium text-earth mt-0.5 truncate">
                                                {teacher.qualification || 'Biology Instructor'}
                                            </p>
                                        </div>
                                        <p className="text-xs text-charcoal/70 line-clamp-3 leading-relaxed flex-1">
                                            {teacher.biography || 'Biology educator guiding students through scientific foundations.'}
                                        </p>
                                        <div className="w-full pt-3 border-t border-sage/35 flex items-center justify-between text-xs">
                                            <span className="inline-flex items-center gap-1 text-charcoal/70 tabular">
                                                <BookOpen className="w-3.5 h-3.5 text-leaf" />
                                                {teacher.course_count ?? 0} course(s)
                                            </span>
                                            <Link
                                                to={`/courses?teacherId=${teacher.user_id}`}
                                                className="font-semibold text-botanical hover:text-forest transition"
                                            >
                                                View Courses
                                            </Link>
                                        </div>
                                    </article>
                                ))}
                            </div>
                            <div className="mt-8 bg-white rounded-2xl border border-sage/50 overflow-hidden">
                                <Pagination pagination={data.pagination} onPageChange={(p) => setPage(p)} />
                            </div>
                        </>
                    )}
                </section>
            </main>

            <PublicFooter />
        </div>
    );
};

export default TeachersPage;
