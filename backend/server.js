const express = require('express');
const app = express();
const { pool } = require('./db.js');
require('dotenv').config();

const cors = require('cors');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const authRoutes = require('./routes/authRoutes.js');
const PORT = process.env.PORT || 3043;
const origensPermitidas = [
    'http://127.0.0.1:5500',
    'http://localhost:5500'
]

const catalogoRoutes = require('./routes/catalogoRoutes.js');
const livrosRoutes = require('./routes/livrosRoutes.js');
const emprestimosRoutes = require('./routes/emprestimosRoutes.js');
const estatisticasRoutes = require('./routes/estatisticasRoutes.js');
const objetivosRoutes = require('./routes/objetivosRoutes.js');

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('Configure SESSION_SECRET no .env (mínimo de 32 caracteres).');
}

app.use(cors({
    origin: origensPermitidas,
    credentials: true
}));

app.use(express.json());
app.use(express.json({ limit: '16kb' }));

// CORS por si só não impede o envio de requisições de outras origens.
app.use((req, res, next) => {
    const origem = req.get('Origin');

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        origem &&
        !origensPermitidas.includes(origem)) {

        return res.status(403).json({
            mensagem: 'Origem não permitida.'
        });
    }

    next();
});
app.use(session({
    store: new PgSession({ pool, createTableIfMissing: true }),
    name: 'livroz.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false, // Desenvolvimento local por HTTP.
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

app.use('/api/auth', authRoutes);

// Novas rotas serão registradas aqui, antes do tratamento de erros.

app.use('/api/auth', authRoutes);
app.use('/api/catalogo', catalogoRoutes);
app.use('/api/livros', livrosRoutes);
app.use('/api/emprestimos', emprestimosRoutes);
app.use('/api/estatisticas', estatisticasRoutes);
app.use('/api/objetivos', objetivosRoutes);

app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    if (erro.type === 'entity.parse.failed') {
        return res.status(400).json({ mensagem: 'JSON inválido.' });
    }
    if (erro.type === 'entity.too.large') {
        return res.status(413).json({ mensagem: 'Requisição muito grande.' });
    }
    console.error('Erro interno:', erro.message);
    res.status(500).json({ mensagem: 'Erro interno do servidor.' });
});

async function iniciar() {
    try {
        await pool.query('SELECT 1');
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Error connecting to the database:', error.message);
        process.exitCode = 1;
        await pool.end();
    }
}
iniciar();
