const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const { testConnection } = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    await testConnection();

    app.listen(PORT, () => {
        console.log(`Server is running on port -> ${PORT}`);
    });
};

startServer();
