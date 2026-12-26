import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, GraduationCap } from 'lucide-react';
import { Avatar, EmptyState } from '../common/BotanicalUI';

const TeacherShowcase = ({ teachers = [], loading = false }) => (
    <section className="py-16 sm:py-20 bg-white border-y border-sage/35">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-leaf">
                        Faculty
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest mt-1">
                        Meet Our Biology Educators
                    </h2>
                    <p className="text-sm text-charcoal/70 mt-2 max-w-xl">
                        Instructors loaded directly from active faculty profiles in our database.
                    </p>
                </div>
                <Link
                    to="/teachers"
                    className="h-10 px-5 rounded-xl border border-forest/30 bg-cream hover:bg-mint text-forest text-sm font-semibold inline-flex items-center gap-2 transition shrink-0"
                >
                    See All Teachers
                    <ArrowRight className="w-4 h-4" />
                </Link>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="bg-cream/60 rounded-2xl border border-sage/40 p-6 space-y-3">
                            <div className="skeleton w-16 h-16 rounded-full mx-auto" />
                            <div className="skeleton h-4 w-2/3 mx-auto rounded" />
                            <div className="skeleton h-3 w-1/2 mx-auto rounded" />
                        </div>
                    ))}
                </div>
            ) : teachers.length === 0 ? (
                <div className="bg-cream/60 rounded-2xl border border-sage/50">
                    <EmptyState
                        icon={<GraduationCap className="w-6 h-6" />}
                        title="No teachers listed yet"
                        description="Once an administrator provisions active teacher accounts, our educators will be showcased here."
                    />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {teachers.slice(0, 4).map((teacher) => (
                        <article
                            key={teacher.user_id}
                            className="bg-cream/60 hover:bg-white rounded-2xl border border-sage/50 hover:border-leaf p-6 text-center flex flex-col items-center gap-3 shadow-sm hover:shadow-organic transition-all duration-300"
                        >
                            <Avatar name={teacher.name} src={teacher.profile_picture} size="xl" />
                            <div className="min-w-0 w-full">
                                <h3 className="font-display text-lg font-semibold text-forest truncate">
                                    {teacher.name}
                                </h3>
                                <p className="text-xs font-medium text-earth mt-0.5 truncate">
                                    {teacher.qualification || 'Biology Instructor'}
                                </p>
                            </div>
                            <p className="text-xs text-charcoal/70 line-clamp-2 leading-relaxed min-h-[2.25rem]">
                                {teacher.biography || 'Dedicated educator guiding students through biological sciences.'}
                            </p>
                            <div className="mt-auto pt-3 w-full border-t border-sage/35 flex items-center justify-between text-xs">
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
            )}
        </div>
    </section>
);

export default TeacherShowcase;
