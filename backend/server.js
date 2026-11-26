const express = require('express');
const app = express();

const {pool} = require('./db.js');

const dotenv = require('dotenv').config()


const PORT = process.env.PORT || 3043;
app.listen(PORT, async () => {
    try {
        await pool.connect();
        console.log(`Server running on http://localhost:${PORT}`);
    } catch (error) {
        console.error('Error connecting to the database:', error);
    }
})