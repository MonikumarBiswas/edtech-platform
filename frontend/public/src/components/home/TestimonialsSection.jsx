import React from 'react';
import { MessageSquareQuote } from 'lucide-react';

// Honest component: displays real testimonials when provided by a backend API.
// Never fabricates student reviews.
const TestimonialsSection = ({ testimonials = [] }) => (
    <section className="py-16 sm:py-20 bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-leaf">
                    Community
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest mt-1">
                    Student Reflections
                </h2>
            </div>

            {testimonials.length === 0 ? (
                <div className="max-w-2xl mx-auto bg-white border border-dashed border-sage rounded-2xl p-8 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-mint text-botanical mx-auto flex items-center justify-center mb-3">
                        <MessageSquareQuote className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-forest">
                        Verified student reviews coming soon
                    </h3>
                    <p className="text-sm text-charcoal/65 mt-1.5 leading-relaxed">
                        We only publish authentic reflections submitted by enrolled learners once the testimonials API is enabled.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {testimonials.map((item) => (
                        <blockquote
                            key={item.id}
                            className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm"
                        >
                            <p className="text-sm text-charcoal/80 leading-relaxed">&ldquo;{item.quote}&rdquo;</p>
                            <footer className="mt-4 pt-3 border-t border-sage/30 text-xs font-semibold text-forest">
                                {item.author}
                            </footer>
                        </blockquote>
                    ))}
                </div>
            )}
        </div>
    </section>
);

export default TestimonialsSection;
