const mysql = require('mysql2');
require('dotenv').config(); // Load variables from .env

// Use a connection pool for better concurrency and to support transactions per-connection
const pool = mysql.createPool({
    connectionLimit: 10,
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

pool.getConnection((err, connection) => {
    if (err) {
        console.error('Error acquiring initial MySQL connection from pool:', err);
        return;
    }
    console.log('Connected to MySQL database (pool)');
    connection.release();
});

module.exports = pool;
