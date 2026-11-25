import { createHmac, timingSafeEqual, scryptSync, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { pool } from '../db.js';
import { exigir, id } from '../utils/http.js';
const assinar = s => createHmac('sha256', env.AUTH_SECRET).update(s).digest('base64url');
export function senhaHash(s) { const salt = randomBytes(16).toString('hex'); return 'scrypt$' + salt + '$' + scryptSync(s, salt, 64).toString('hex'); }
export function verificarSenha(s, h) { const [tipo, salt, hash] = h.split('$'); if (tipo !== 'scrypt' || !salt || !hash || !/^[a-f0-9]{128}$/.test(hash))
    return false; return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(s, salt, 64)); }
export function token(u) { const p = Buffer.from(JSON.stringify({ sub: String(u), exp: Math.floor(Date.now() / 1000) + 28800 })).toString('base64url'); return p + '.' + assinar(p); }
export async function autenticar(req, res, next) {
    const raw = req.get('authorization') || '';
    const parts = raw.startsWith('Bearer ') ? raw.slice(7).split('.') : [];
    exigir(parts.length === 2 && parts[0].length < 512, 'Autenticação necessária', 401);
    const [p, s] = parts;
    const a = Buffer.from(assinar(p)), b = Buffer.from(s);
    exigir(a.length === b.length && timingSafeEqual(a, b), 'Token inválido', 401);
    let payload;
    try {
        payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    }
    catch {
        exigir(false, 'Token inválido', 401);
    }
    exigir(Number.isInteger(payload.exp) && payload.exp > Date.now() / 1000, 'Token expirado', 401);
    const u = (await pool.query('SELECT id_usuario,nome,email FROM usuarios WHERE id_usuario=$1', [id(payload.sub)])).rows[0];
    exigir(u, 'Conta inexistente', 401);
    req.usuario = u;
    next();
}
