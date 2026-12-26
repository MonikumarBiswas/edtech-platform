import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Leaf, Mail, MapPin, Phone } from 'lucide-react';
import { publicApi } from '../../api/publicApi';

const PublicFooter = () => {
    const year = new Date().getFullYear();
    const [categories, setCategories] = useState([]);

    useEffect(() => {
        let active = true;
        publicApi.getCategories()
            .then((res) => { if (active) setCategories(res?.data || []); })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    return (
        <footer className="bg-forest text-cream relative overflow-hidden">
            <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-leaf/15 blur-3xl pointer-events-none" />
            <div className="absolute -left-24 bottom-0 w-72 h-72 rounded-full bg-botanical/35 blur-3xl pointer-events-none" />

            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
                    <div className="space-y-4">
                        <Link to="/" className="flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-mint/15 border border-sage/30 flex items-center justify-center text-mint">
                                <Leaf className="w-5 h-5" />
                            </span>
                            <div>
                                <div className="font-display text-xl font-bold text-cream">FloraBio</div>
                                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sage">
                                    Biology Academy
                                </div>
                            </div>
                        </Link>
                        <p className="text-sm text-mint/75 leading-relaxed">
                            A modern digital biology academy dedicated to scientific clarity, structured learning, and accessible study materials.
                        </p>
                    </div>

                    <div>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-sage mb-4">
                            Quick Links
                        </h3>
                        <ul className="space-y-2.5 text-sm text-mint/80">
                            <li><Link to="/" className="hover:text-white transition">Home</Link></li>
                            <li><Link to="/courses" className="hover:text-white transition">Browse Courses</Link></li>
                            <li><Link to="/teachers" className="hover:text-white transition">Our Teachers</Link></li>
                            <li><Link to="/about" className="hover:text-white transition">About FloraBio</Link></li>
                            <li><Link to="/contact" className="hover:text-white transition">Contact Us</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-sage mb-4">
                            Categories
                        </h3>
                        {categories.length === 0 ? (
                            <p className="text-xs text-mint/65">Categories appear once courses are published.</p>
                        ) : (
                            <ul className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm text-mint/80">
                                {categories.map((item) => (
                                    <li key={item.category}>
                                        <Link
                                            to={`/courses?category=${encodeURIComponent(item.category)}`}
                                            className="hover:text-white transition"
                                        >
                                            {item.category}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-sage mb-4">
                            Contact
                        </h3>
                        <ul className="space-y-3 text-sm text-mint/80">
                            <li className="flex items-start gap-2.5">
                                <Mail className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                                <span>support@florabio.academy</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                                <Phone className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                                <span>+880 1700-000000</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                                <MapPin className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                                <span>Sylhet, Bangladesh</span>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="mt-12 pt-6 border-t border-sage/20 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-mint/65">
                    <p>&copy; {year} FloraBio Biology Academy. All rights reserved.</p>
                    <div className="flex items-center gap-6">
                        <Link to="/about" className="hover:text-white transition">Privacy Policy</Link>
                        <Link to="/about" className="hover:text-white transition">Terms &amp; Conditions</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default PublicFooter;
