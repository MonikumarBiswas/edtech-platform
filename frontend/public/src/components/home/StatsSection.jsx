import React from 'react';
import { BookOpen, FileText, GraduationCap, Users } from 'lucide-react';

const StatsSection = ({ stats = null, loading = false }) => {
    // Only render genuine metrics returned by GET /api/public/stats
    const items = stats
        ? [
              { label: 'Published Courses', value: stats.total_courses, icon: BookOpen },
              { label: 'Active Students', value: stats.total_students, icon: Users },
              { label: 'Active Teachers', value: stats.total_teachers, icon: GraduationCap },
              { label: 'Learning Materials', value: stats.total_materials, icon: FileText }
          ].filter((item) => typeof item.value === 'number')
        : [];

    if (!loading && items.length === 0) return null;

    return (
        <section className="py-14 bg-forest text-cream">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                    {loading
                        ? [1, 2, 3, 4].map((n) => (
                              <div key={n} className="p-5 rounded-2xl bg-white/5 border border-sage/20 space-y-2">
                                  <div className="skeleton h-8 w-20 rounded bg-white/10" />
                                  <div className="skeleton h-3 w-28 rounded bg-white/10" />
                              </div>
                          ))
                        : items.map(({ label, value, icon: Icon }) => (
                              <div
                                  key={label}
                                  className="p-5 rounded-2xl bg-white/5 border border-sage/25 flex items-center gap-4"
                              >
                                  <span className="w-12 h-12 rounded-xl bg-mint/15 border border-sage/30 flex items-center justify-center text-mint shrink-0">
                                      <Icon className="w-6 h-6" />
                                  </span>
                                  <div>
                                      <div className="font-display text-3xl font-semibold text-cream tabular">
                                          {value}
                                      </div>
                                      <div className="text-xs text-mint/75 mt-0.5">{label}</div>
                                  </div>
                              </div>
                          ))}
                </div>
            </div>
        </section>
    );
};

export default StatsSection;
