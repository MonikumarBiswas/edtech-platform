
require('dotenv').config();

const app = require('./app');

const {
    testConnection,
    closeDatabase
} = require('./config/db');

const PORT = Number(process.env.PORT || 5000);

let server;
let isShuttingDown = false;


// Start server
const startServer = async () => {

    try {

        // Validate database connectivity first
        await testConnection();

        server = app.listen(PORT, () => {
            console.log(`LMS Backend running on port ${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
        });

        server.on('error', (error) => {
            console.error('HTTP Server Error:', error.message);
            process.exitCode = 1;
            shutdown('SERVER_ERROR');
        });

    } catch (error) {

        console.error('Server startup failed:', error.message);

        await closeDatabase().catch(() => {});

        process.exitCode = 1;
    }
};


// Graceful shutdown
const shutdown = async (signal) => {

    if (isShuttingDown) return;

    isShuttingDown = true;

    console.log(`\n${signal} received. Shutting down server...`);

    try {

        if (server) {
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        }

        await closeDatabase();

        console.log('Server shutdown completed.');

    } catch (error) {

        console.error('Shutdown error:', error.message);
        process.exitCode = 1;
    }
};


// Handle termination signals
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer();
