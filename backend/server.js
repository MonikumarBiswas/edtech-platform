const express = require('express');
const dotenv = require('dotenv');
const { testConnection } = require('./config/db');  //database calling
const app = require('./app');

dotenv.config();




// server connection 

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await testConnection(); // database calling 

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};

startServer();
