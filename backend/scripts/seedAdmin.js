/**
 * Idempotent one-time bootstrap script for the first ADMIN account.
 *
 * Usage:
 *   SEED_ADMIN_NAME="Super Admin" \
 *   SEED_ADMIN_EMAIL="admin@example.com" \
 *   SEED_ADMIN_PASSWORD="StrongPassword123!" \
 *   node scripts/seedAdmin.js
 *
 * (Or set those variables in backend/.env and run: node scripts/seedAdmin.js)
 */

const path = require('node:path');
const dotenv = require('dotenv');
const bcrypt = require('bcrypt');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool, closeDatabase } = require('../config/db');
const {
    ensureRoleExists,
    findUserByEmailSimple,
    insertVerifiedUserAccount,
    assignUserRole,
    createAuditLog
} = require('../models/dashboard.model');

const DEFAULT_ROLES = ['ADMIN', 'TEACHER', 'STUDENT'];

const getSeedConfig = () => {
    const name = process.env.SEED_ADMIN_NAME?.trim();
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD;
    const phone = process.env.SEED_ADMIN_PHONE?.trim() || null;

    if (!name || !email || !password) {
        throw new Error(
            'Missing required env vars: SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD.'
        );
    }

    if (name.length > 100) {
        throw new Error('SEED_ADMIN_NAME must not exceed 100 characters.');
    }

    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('SEED_ADMIN_EMAIL must be a valid email address.');
    }

    if (phone && phone.length > 20) {
        throw new Error('SEED_ADMIN_PHONE must not exceed 20 characters.');
    }

    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
        throw new Error('SEED_ADMIN_PASSWORD must be 8 characters minimum and at most 72 bytes.');
    }

    return { name, email, password, phone };
};

const seedInitialAdmin = async () => {
    const config = getSeedConfig();
    const passwordHash = await bcrypt.hash(config.password, 12);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const roleIds = {};
        for (const roleName of DEFAULT_ROLES) {
            roleIds[roleName] = await ensureRoleExists(roleName, connection);
        }

        const existingUser = await findUserByEmailSimple(config.email, connection);

        if (existingUser) {
            await assignUserRole(existingUser.user_id, roleIds.ADMIN, connection);
            await connection.commit();
            console.log(
                `Admin email already exists (user_id=${existingUser.user_id}). Ensured ADMIN role without modifying password.`
            );
            return;
        }

        const adminUserId = await insertVerifiedUserAccount(
            {
                name: config.name,
                email: config.email,
                password_hash: passwordHash,
                phone: config.phone,
                status: 'active'
            },
            connection
        );

        await assignUserRole(adminUserId, roleIds.ADMIN, connection);

        await createAuditLog(
            {
                userId: adminUserId,
                action: 'ADMIN_SEEDED',
                entityType: 'USER',
                entityId: adminUserId,
                oldValue: null,
                newValue: {
                    email: config.email,
                    name: config.name,
                    role: 'ADMIN'
                },
                ipAddress: null
            },
            connection
        );

        await connection.commit();
        console.log(`Initial ADMIN account created successfully (user_id=${adminUserId}).`);
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

seedInitialAdmin()
    .catch((error) => {
        console.error('Seed admin failed:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeDatabase().catch(() => {});
    });
