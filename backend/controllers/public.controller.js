const { COURSE_LEVELS } = require('../models/course.model');
const {
    listPublicCourses,
    getPublicCourseById,
    listPublicTeachers,
    listPublicCategories,
    getPublicStats
} = require('../models/public.model');

const LEVEL_LOOKUP = new Map(COURSE_LEVELS.map((lvl) => [lvl.toLowerCase(), lvl]));

const MAX_INT = 2147483647;
const MAX_LIMIT = 50;

const parsePositiveInt = (raw) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const str = String(raw).trim();
    if (!/^\d+$/.test(str)) return null;
    const num = Number(str);
    return Number.isSafeInteger(num) && num >= 1 && num <= MAX_INT ? num : null;
};

const parsePagination = (query = {}, defaultLimit = 12) => {
    const page = parsePositiveInt(query.page) || 1;
    const requestedLimit = parsePositiveInt(query.limit);
    const limit = requestedLimit ? Math.min(requestedLimit, MAX_LIMIT) : defaultLimit;
    const search =
        typeof query.search === 'string' && query.search.trim().length > 0
            ? query.search.trim().slice(0, 100)
            : null;
    return { page, limit, offset: (page - 1) * limit, search };
};

const getCourses = async (req, res) => {
    try {
        const { page, limit, offset, search } = parsePagination(req.query, 12);
        const teacherId = req.query.teacherId ? parsePositiveInt(req.query.teacherId) : null;
        const rawLevel = String(req.query.level || '').trim().toLowerCase();
        const level = rawLevel ? (LEVEL_LOOKUP.get(rawLevel) || null) : null;
        const category =
            typeof req.query.category === 'string' && req.query.category.trim().length > 0
                ? req.query.category.trim().slice(0, 100)
                : null;
        const rawPrice = String(req.query.price || '').trim().toLowerCase();
        const priceType = rawPrice === 'free' || rawPrice === 'paid' ? rawPrice : null;
        const allowedSorts = new Set(['newest', 'price_asc', 'price_desc', 'name_asc', 'name_desc']);
        const rawSort = String(req.query.sort || 'newest').trim().toLowerCase();
        const sort = allowedSorts.has(rawSort) ? rawSort : 'newest';

        const { items, total } = await listPublicCourses({
            search,
            level,
            category,
            teacherId,
            priceType,
            sort,
            limit,
            offset
        });

        return res.status(200).json({
            success: true,
            message: 'Published courses retrieved successfully.',
            data: {
                items,
                pagination: {
                    total,
                    page,
                    limit,
                    total_pages: total === 0 ? 0 : Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error('Public list courses error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

const getCourseDetails = async (req, res) => {
    try {
        const courseId = parsePositiveInt(req.params.courseId);
        if (!courseId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid course ID.'
            });
        }

        const course = await getPublicCourseById(courseId);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Course details retrieved successfully.',
            data: course
        });
    } catch (error) {
        console.error('Public course details error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

const getTeachers = async (req, res) => {
    try {
        const { page, limit, offset, search } = parsePagination(req.query, 12);
        const { items, total } = await listPublicTeachers({ search, limit, offset });

        return res.status(200).json({
            success: true,
            message: 'Teachers retrieved successfully.',
            data: {
                items,
                pagination: {
                    total,
                    page,
                    limit,
                    total_pages: total === 0 ? 0 : Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error('Public list teachers error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

const getStats = async (req, res) => {
    try {
        const stats = await getPublicStats();
        return res.status(200).json({
            success: true,
            message: 'Platform statistics retrieved successfully.',
            data: stats
        });
    } catch (error) {
        console.error('Public stats error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

const getCategories = async (req, res) => {
    try {
        const categories = await listPublicCategories();
        return res.status(200).json({
            success: true,
            message: 'Categories retrieved successfully.',
            data: categories
        });
    } catch (error) {
        console.error('Public categories error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

module.exports = {
    getCourses,
    getCourseDetails,
    getTeachers,
    getCategories,
    getStats
};
