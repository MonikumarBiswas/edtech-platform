import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Search, Sparkles } from 'lucide-react';
import { HERO_SLIDES } from '../../data/botanicalData';

const HeroCarousel = () => {
    const navigate = useNavigate();
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        if (paused) return undefined;
        const timer = setInterval(() => {
            setIndex((prev) => (prev + 1) % HERO_SLIDES.length);
        }, 3000);
        return () => clearInterval(timer);
    }, [paused]);

    const goPrev = () => setIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
    const goNext = () => setIndex((prev) => (prev + 1) % HERO_SLIDES.length);

    const handleSearch = (e) => {
        e.preventDefault();
        const trimmed = searchQuery.trim();
        navigate(trimmed ? `/courses?search=${encodeURIComponent(trimmed)}` : '/courses');
    };

    const current = HERO_SLIDES[index];

    return (
        <section
            className="relative min-h-[540px] sm:min-h-[600px] lg:min-h-[640px] flex items-center overflow-hidden bg-forest"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            aria-label="Featured Biology Highlights"
        >
            {/* Crossfading background slides */}
            {HERO_SLIDES.map((slide, idx) => (
                <div
                    key={slide.id}
                    className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                        idx === index ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                    aria-hidden={idx !== index}
                >
                    <img
                        src={slide.image}
                        alt={slide.eyebrow}
                        className="w-full h-full object-cover scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-forest/92 via-forest/75 to-forest/35" />
                    <div className="absolute inset-0 bg-gradient-to-t from-forest/60 via-transparent to-transparent" />
                </div>
            ))}

            {/* Content */}
            <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
                <div className="max-w-2xl space-y-6">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-mint/15 border border-sage/35 text-mint text-xs font-semibold tracking-wide backdrop-blur-sm">
                        <Sparkles className="w-3.5 h-3.5 text-sage" />
                        {current.eyebrow}
                    </span>

                    <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-cream leading-[1.08] tracking-tight">
                        {current.headline}
                    </h1>

                    <p className="text-base sm:text-lg text-mint/90 leading-relaxed max-w-xl">
                        {current.description}
                    </p>

                    {/* Search Bar */}
                    <form onSubmit={handleSearch} className="max-w-xl">
                        <div className="flex flex-col sm:flex-row gap-2 p-2 rounded-2xl bg-cream/95 shadow-organic-lg border border-sage/40">
                            <div className="relative flex-1 flex items-center">
                                <Search className="w-4 h-4 text-botanical absolute left-3.5 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search botany, genetics, microbiology..."
                                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-transparent text-sm text-charcoal placeholder:text-charcoal/50 focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                className="h-11 px-6 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold inline-flex items-center justify-center gap-2 transition shrink-0"
                            >
                                Search Courses
                            </button>
                        </div>
                    </form>

                    {/* CTAs */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <Link
                            to="/courses"
                            className="h-11 px-6 rounded-xl bg-leaf hover:bg-botanical text-white text-sm font-semibold inline-flex items-center gap-2 transition shadow-sm"
                        >
                            Explore Courses
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                        <Link
                            to="/register"
                            className="h-11 px-6 rounded-xl bg-white/10 hover:bg-white/20 border border-cream/35 text-cream text-sm font-semibold inline-flex items-center transition backdrop-blur-sm"
                        >
                            Become a Student
                        </Link>
                    </div>
                </div>
            </div>

            {/* Prev / Next buttons */}
            <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-forest/55 hover:bg-forest/85 border border-cream/25 text-cream items-center justify-center transition backdrop-blur-sm"
            >
                <ChevronLeft className="w-5 h-5" />
            </button>
            <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-forest/55 hover:bg-forest/85 border border-cream/25 text-cream items-center justify-center transition backdrop-blur-sm"
            >
                <ChevronRight className="w-5 h-5" />
            </button>

            {/* Indicators */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
                {HERO_SLIDES.map((slide, idx) => (
                    <button
                        key={slide.id}
                        type="button"
                        onClick={() => setIndex(idx)}
                        aria-label={`Go to slide ${idx + 1}`}
                        className={`h-2 rounded-full transition-all duration-300 ${
                            idx === index ? 'w-8 bg-cream' : 'w-2 bg-cream/45 hover:bg-cream/75'
                        }`}
                    />
                ))}
            </div>
        </section>
    );
};

export default HeroCarousel;
