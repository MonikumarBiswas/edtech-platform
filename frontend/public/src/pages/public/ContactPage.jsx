import React from 'react';
import { Mail, MapPin, Phone, Clock } from 'lucide-react';
import PublicHeader from '../../components/layout/PublicHeader';
import PublicFooter from '../../components/layout/PublicFooter';

const ContactPage = () => (
    <div className="min-h-screen flex flex-col bg-cream">
        <PublicHeader />
        <main className="flex-1">
            <section className="bg-forest text-cream py-14 botanical-pattern">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage">Get in Touch</p>
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold mt-2">Contact FloraBio Academy</h1>
                    <p className="text-sm sm:text-base text-mint/85 mt-3">
                        Reach out to our academic team for support, teacher onboarding, or platform inquiries.
                    </p>
                </div>
            </section>

            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[
                    { icon: Mail, label: 'Email Support', value: 'support@florabio.academy' },
                    { icon: Phone, label: 'Telephone', value: '+880 1700-000000' },
                    { icon: MapPin, label: 'Location', value: 'Sylhet, Bangladesh' },
                    { icon: Clock, label: 'Office Hours', value: 'Sunday – Thursday, 9:00 AM – 6:00 PM' }
                ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="bg-white rounded-2xl border border-sage/50 p-6 shadow-sm flex items-start gap-4">
                        <span className="w-11 h-11 rounded-xl bg-mint text-botanical flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" />
                        </span>
                        <div>
                            <h2 className="text-xs font-semibold uppercase tracking-wider text-earth">{label}</h2>
                            <p className="text-base font-medium text-forest mt-1">{value}</p>
                        </div>
                    </div>
                ))}
            </section>
        </main>
        <PublicFooter />
    </div>
);

export default ContactPage;
