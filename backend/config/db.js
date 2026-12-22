
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

// Validate required database environment variables
const requiredEnv = [
    'DATABASE_HOST',
    'DATABASE_USER',
    'DATABASE_NAME'
];

for (const key of requiredEnv) {
    if (!process.env[key]) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
}

const pool = mysql.createPool({
    host: process.env.DATABASE_HOST,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD || '',
    database: process.env.DATABASE_NAME,
    port: Number(process.env.DATABASE_PORT || 3306),

    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    maxIdle: Number(process.env.DB_MAX_IDLE || 10),
    idleTimeout: 60000,
    queueLimit: 50,

    connectTimeout: 10000,

    enableKeepAlive: true,
    keepAliveInitialDelay: 0,

    charset: 'utf8mb4',

    timezone: 'Z',

    // Enable certificate verification when configured for
    // a database server that requires TLS.
    ssl: process.env.DB_SSL === 'true'
        ? {
            rejectUnauthorized: true
        }
        : undefined
});

const testConnection = async () => {
    let connection;

    try {
        connection = await pool.getConnection();

        await connection.query('SELECT 1');

        console.log('MySQL Database Connected Successfully!');
    } catch (error) {
        console.error('Database Connection Failed:', error.message);
        throw error;
    } finally {
        connection?.release();
    }
};

const closeDatabase = async () => {
    await pool.end();
    console.log('MySQL connection pool closed.');
};

module.exports = {
    pool,
    testConnection,
    closeDatabase
};
