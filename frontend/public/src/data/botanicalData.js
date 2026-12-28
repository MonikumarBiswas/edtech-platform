// Academic levels stored in the separate `course_levels` database table.
export const COURSE_LEVELS = [
    'HSC',
    'Honours 1st Year',
    'Honours 2nd Year',
    'Honours 3rd Year',
    'Honours 4th Year'
];

// Curated botanical & biological photography for visual identity only.
// No fake courses, stats, ratings, or testimonials are stored here.

export const HERO_SLIDES = [
    {
        id: 'botanical-garden',
        image: 'https://images.unsplash.com/photo-1466692476868-aef1dfb1e735?auto=format&fit=crop&w=1800&q=80',
        eyebrow: 'Botanical Science & Living Systems',
        headline: 'Explore the Science of Life, From Cell to Ecosystem.',
        description:
            'A refined digital biology academy bringing together structured courses, expert educators, and rigorous laboratory resources.'
    },
    {
        id: 'microscope-lab',
        image: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1800&q=80',
        eyebrow: 'Microbiology & Laboratory Mastery',
        headline: 'See Deeper With Precision Scientific Instruction.',
        description:
            'Master microscopy, cellular physiology, and modern experimental biology with curated study materials.'
    },
    {
        id: 'plant-cells',
        image: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=1800&q=80',
        eyebrow: 'Botany & Plant Morphology',
        headline: 'Understand How Green Life Shapes Our Planet.',
        description:
            'From photosynthesis to vascular anatomy, learn foundational and advanced botany at your own pace.'
    },
    {
        id: 'forest-ecosystem',
        image: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1800&q=80',
        eyebrow: 'Ecology & Biodiversity',
        headline: 'Study Ecosystems Through a Scientific Lens.',
        description:
            'Connect molecular biology to global conservation, biomes, and ecological dynamics.'
    }
];

// Dynamic categories are loaded from the backend (`course_categories` table).
// Only fallback botanical photography helpers remain here — no hardcoded category names.
export const getCategoryImage = (index = 0) => {
    const idx = Math.abs(Number(index) || 0) % COURSE_FALLBACK_IMAGES.length;
    return COURSE_FALLBACK_IMAGES[idx];
};

export const COURSE_FALLBACK_IMAGES = [
    'https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=900&q=75',
    'https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=900&q=75',
    'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=75',
    'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=900&q=75',
    'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=900&q=75',
    'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=900&q=75'
];

export const getCourseImage = (courseId) => {
    const idx = Math.abs(Number(courseId) || 0) % COURSE_FALLBACK_IMAGES.length;
    return COURSE_FALLBACK_IMAGES[idx];
};

const THUMBNAIL_STORAGE_PREFIX = 'edtech_course_thumb_';

export const getCourseThumbnail = (course) => {
    if (!course) return COURSE_FALLBACK_IMAGES[0];
    if (course.thumbnail_url) return course.thumbnail_url;
    try {
        const stored = localStorage.getItem(`${THUMBNAIL_STORAGE_PREFIX}${course.course_id}`);
        if (stored) return stored;
    } catch {
        // Ignore storage errors
    }
    return getCourseImage(course.course_id);
};

export const saveCourseThumbnail = (courseId, dataUrl) => {
    if (!courseId || !dataUrl) return;
    try {
        localStorage.setItem(`${THUMBNAIL_STORAGE_PREFIX}${courseId}`, dataUrl);
    } catch {
        // Ignore storage quota errors
    }
};

export const clearCourseThumbnail = (courseId) => {
    if (!courseId) return;
    try {
        localStorage.removeItem(`${THUMBNAIL_STORAGE_PREFIX}${courseId}`);
    } catch {
        // Ignore storage errors
    }
};

export const WHY_CHOOSE_ITEMS = [
    {
        title: 'Expert Biology Teachers',
        description: 'Learn directly from educators with academic qualifications and real scientific training.',
        image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=700&q=75'
    },
    {
        title: 'Structured Learning Path',
        description: 'Clear syllabi organized into modules and lessons so every biological concept builds naturally.',
        image: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=700&q=75'
    },
    {
        title: 'Verified Study Materials',
        description: 'Downloadable lecture PDFs, slides, and lab guides attached directly to authorized lessons.',
        image: 'https://images.unsplash.com/photo-1532187643603-ba119ca4109e?auto=format&fit=crop&w=700&q=75'
    },
    {
        title: 'Self-Paced & Accessible',
        description: 'Study across desktop, tablet, or mobile with a calm, distraction-free botanical interface.',
        image: 'https://images.unsplash.com/photo-1470058869958-2a77ade41c02?auto=format&fit=crop&w=700&q=75'
    }
];
