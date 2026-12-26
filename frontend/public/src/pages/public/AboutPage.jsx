import React from 'react';
import { Link } from 'react-router-dom';
import { Leaf, Microscope, ShieldCheck } from 'lucide-react';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';

const AboutPage = () => (
    <div className="min-h-screen flex flex-col bg-cream">
        <PublicHeader />
        <main className="flex-1">
            <section className="bg-forest text-cream py-16 botanical-pattern">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage">About Us</p>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold mt-2">
                        Scientific Rigor Meets Botanical Calm
                    </h1>
                    <p className="text-base text-mint/85 mt-4 leading-relaxed">
                        FloraBio Biology Academy was designed to give students, teachers, and academic administrators a trustworthy, modern environment for teaching and learning the life sciences.
                    </p>
                </div>
            </section>

            <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm space-y-3">
                    <span className="w-11 h-11 rounded-xl bg-mint text-botanical flex items-center justify-center">
                        <Leaf className="w-5 h-5" />
                    </span>
                    <h2 className="font-display text-xl font-semibold text-forest">Botanical Clarity</h2>
                    <p className="text-sm text-charcoal/75 leading-relaxed">
                        Every page is intentionally uncluttered so learners can stay focused on plant anatomy, genetics, physiology, and ecology.
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm space-y-3">
                    <span className="w-11 h-11 rounded-xl bg-mint text-botanical flex items-center justify-center">
                        <Microscope className="w-5 h-5" />
                    </span>
                    <h2 className="font-display text-xl font-semibold text-forest">Verified Instruction</h2>
                    <p className="text-sm text-charcoal/75 leading-relaxed">
                        Teacher accounts are provisioned by administrators, ensuring every published course is backed by authentic faculty.
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm space-y-3">
                    <span className="w-11 h-11 rounded-xl bg-mint text-botanical flex items-center justify-center">
                        <ShieldCheck className="w-5 h-5" />
                    </span>
                    <h2 className="font-display text-xl font-semibold text-forest">Role-Based Security</h2>
                    <p className="text-sm text-charcoal/75 leading-relaxed">
                        Backend-enforced authentication, OTP email verification, token revocation, and strict ownership checks protect every resource.
                    </p>
                </div>
            </section>

            <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 text-center">
                <Link
                    to="/courses"
                    className="inline-flex items-center h-11 px-6 rounded-xl bg-forest hover:bg-botanical text-cream text-sm font-semibold transition"
                >
                    Explore Published Courses
                </Link>
            </section>
        </main>
        <PublicFooter />
    </div>
);

export default AboutPage;
