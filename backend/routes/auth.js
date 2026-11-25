import { Router } from 'express';
import { pool, tx } from '../db.js';
import { senhaHash, verificarSenha, token, autenticar } from '../middlewares/auth.js';
import { exigir, texto, rota, um } from '../utils/http.js';
export const auth = Router();
const tentativas = new Map();
auth.post('/login', (req, res, next) => { const k = req.ip; const agora = Date.now(); for (const [chave, v] of tentativas)
    if (v.fim < agora)
        tentativas.delete(chave); const t = tentativas.get(k) || { n: 0, fim: agora + 60000 }; t.n++; tentativas.set(k, t); exigir(t.n <= 10, 'Muitas tentativas', 429); next(); }, rota(async (req) => {
    const email = texto(req.body.email, true, 254).toLowerCase(), senha = texto(req.body.senha, true, 256);
    const u = (await pool.query('SELECT * FROM usuarios WHERE lower(email)=$1', [email])).rows[0];
    exigir(u && verificarSenha(senha, u.senha_hash), 'Credenciais inválidas', 401);
    return { token: token(u.id_usuario), usuario: { id_usuario: u.id_usuario, nome: u.nome, email: u.email } };
}));
auth.post('/cadastro', rota(async (req) => { const nome = texto(req.body.nome, true, 200), email = texto(req.body.email, true, 254).toLowerCase(), senha = req.body.senha; exigir(/^\S+@\S+\.\S+$/.test(email), 'E-mail inválido'); exigir(typeof senha === 'string' && senha.length >= 10 && senha.length <= 256 && senha === senha.trim(), 'Senha deve ter de 10 a 256 caracteres, sem espaços externos'); const u = await tx(null, c => um(c, 'INSERT INTO usuarios(nome,email,senha_hash) VALUES($1,$2,$3) RETURNING id_usuario,nome,email', [nome, email, senhaHash(senha)])); return { usuario: u, token: token(u.id_usuario) }; }, 201));
auth.get('/me', autenticar, rota(req => req.usuario));
