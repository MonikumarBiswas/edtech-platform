import React from 'react';
import { WHY_CHOOSE_ITEMS } from '../../data/botanicalData';

const WhyChooseSection = () => (
    <section className="py-16 sm:py-20 bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-leaf">
                    Our Approach
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-forest mt-1">
                    Why Choose FloraBio Academy?
                </h2>
                <p className="text-sm text-charcoal/70 mt-2.5 leading-relaxed">
                    Designed for clarity, academic depth, and natural calm — without the clutter of generic course marketplaces.
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {WHY_CHOOSE_ITEMS.map((item) => (
                    <article
                        key={item.title}
                        className="bg-white rounded-2xl border border-sage/50 overflow-hidden shadow-sm hover:shadow-organic transition-all duration-300 group flex flex-col"
                    >
                        <div className="h-40 overflow-hidden bg-mint">
                            <img
                                src={item.image}
                                alt={item.title}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                            <h3 className="font-display text-lg font-semibold text-forest">
                                {item.title}
                            </h3>
                            <p className="text-sm text-charcoal/70 mt-2 leading-relaxed">
                                {item.description}
                            </p>
                        </div>
                    </article>
                ))}
            </div>
        </div>
    </section>
);

export default WhyChooseSection;
