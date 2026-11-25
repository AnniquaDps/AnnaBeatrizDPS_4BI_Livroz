import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { env, validarAmbiente } from './config/env.js';
import { pool } from './db.js';
import { autenticar } from './middlewares/auth.js';
import { erros } from './middlewares/erros.js';
import { exigir } from './utils/http.js';
import { auth } from './routes/auth.js';
import { catalogo } from './routes/catalogo.js';
import { leituras } from './routes/leituras.js';
import { emprestimos } from './routes/emprestimos.js';
import { objetivos } from './routes/objetivos.js';
export function criarApp() { const app = express(); app.disable('x-powered-by'); app.use(cors({ origin(origin, cb) { const permitidos = (env.CORS_ORIGIN || 'http://localhost:3000').split(',').map(x => x.trim()); cb(null, !origin || permitidos.includes(origin)); }, allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'] })); app.use(express.json({ limit: '256kb' })); app.use((req, res, next) => { req.body ??= {}; exigir(typeof req.body === 'object' && !Array.isArray(req.body), 'Corpo JSON deve ser objeto', 400); next(); }); app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); if (req.path.startsWith('/api'))
    res.set('Cache-Control', 'no-store'); next(); }); app.get('/api/saude', async (req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); }); app.use('/api/auth', auth); app.use('/api', autenticar, catalogo, leituras, emprestimos, objetivos); app.use(express.static(fileURLToPath(new URL('../frontend/', import.meta.url)))); app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' })); app.use(erros); return app; }
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    validarAmbiente();
    await pool.query('SELECT 1');
    const server = criarApp().listen(Number(env.PORT || 3000), () => console.log('LIVROZ iniciado'));
    for (const sinal of ['SIGINT', 'SIGTERM'])
        process.on(sinal, () => server.close(async () => { await pool.end(); process.exit(0); }));
}
