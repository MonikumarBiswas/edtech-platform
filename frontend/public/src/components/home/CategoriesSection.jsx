import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FolderOpen } from 'lucide-react';
import { getCategoryImage } from '../../data/botanicalData';
import { EmptyState } from '../common/BotanicalUI';

const CategoriesSection = ({ categories = [], loading = false }) => (
    <section id="categories" className="py-16 sm:py-20 bg-mint/55 botanical-pattern border-y border-sage/35">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-leaf">
                    Disciplines
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest mt-1">
                    Explore Course Categories
                </h2>
                <p className="text-sm text-charcoal/70 mt-2">
                    Categories appear dynamically as teachers publish courses in new subjects.
                </p>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="skeleton h-48 rounded-2xl" />
                    ))}
                </div>
            ) : categories.length === 0 ? (
                <div className="bg-white rounded-2xl border border-sage/50">
                    <EmptyState
                        icon={<FolderOpen className="w-6 h-6" />}
                        title="No categories published yet"
                        description="When teachers upload and publish courses with a category, those categories will appear here automatically."
                    />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {categories.map((item, idx) => (
                        <Link
                            key={item.category}
                            to={`/courses?category=${encodeURIComponent(item.category)}`}
                            className="group relative h-48 rounded-2xl overflow-hidden shadow-sm hover:shadow-organic transition-all duration-300 border border-sage/40"
                        >
                            <img
                                src={getCategoryImage(idx)}
                                alt={item.category}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/45 to-forest/15 group-hover:from-forest/95 transition" />
                            <div className="absolute inset-0 p-5 flex flex-col justify-end text-cream">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="font-display text-xl font-semibold tracking-tight truncate">
                                        {item.category}
                                    </h3>
                                    <span className="w-8 h-8 rounded-full bg-cream/15 border border-cream/25 flex items-center justify-center group-hover:bg-leaf transition shrink-0">
                                        <ArrowUpRight className="w-4 h-4" />
                                    </span>
                                </div>
                                <p className="text-xs text-mint/85 mt-1 tabular">
                                    {item.course_count} published course(s)
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    </section>
);

export default CategoriesSection;
