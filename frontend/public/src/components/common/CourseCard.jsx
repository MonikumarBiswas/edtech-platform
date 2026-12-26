import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, User } from 'lucide-react';
import { getCourseImage } from '../../data/botanicalData';
import { formatPrice } from './BotanicalUI';

const CourseCard = ({ course }) => {
    const instructorText = Array.isArray(course.instructors) && course.instructors.length > 0
        ? course.instructors.join(', ')
        : 'Biology Faculty';

    return (
        <article className="group h-full bg-white rounded-2xl border border-sage/50 overflow-hidden shadow-sm hover:shadow-organic hover:-translate-y-1 transition-all duration-300 flex flex-col">
            <div className="relative h-44 overflow-hidden bg-mint">
                <img
                    src={course.thumbnail_url || getCourseImage(course.course_id)}
                    alt={course.course_name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-forest/45 via-transparent to-transparent" />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-cream/95 text-forest text-[11px] font-semibold tracking-wide shadow-sm">
                    {course.category || course.level || 'Course'}
                </span>
                {course.category && course.level && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-forest/80 text-cream text-[10px] font-semibold backdrop-blur-sm">
                        {course.level}
                    </span>
                )}
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-forest text-cream text-xs font-semibold tabular shadow-sm">
                    {formatPrice(course.price)}
                </span>
            </div>

            <div className="p-5 flex flex-col flex-1">
                <h3 className="font-display text-lg font-semibold text-forest leading-snug line-clamp-2 group-hover:text-botanical transition">
                    {course.course_name}
                </h3>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-earth font-medium">
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{instructorText}</span>
                </div>

                <p className="mt-2.5 text-sm text-charcoal/70 line-clamp-2 leading-relaxed flex-1">
                    {course.description || 'Structured biology curriculum designed for deep conceptual understanding.'}
                </p>

                <div className="mt-4 pt-3.5 border-t border-sage/35 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-charcoal/65">
                        <Clock className="w-3.5 h-3.5 text-leaf" />
                        {course.duration || 'Self-paced'}
                    </span>

                    <Link
                        to={`/courses/${course.course_id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-botanical hover:text-forest transition"
                    >
                        View Course
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                </div>
            </div>
        </article>
    );
};

export default CourseCard;
