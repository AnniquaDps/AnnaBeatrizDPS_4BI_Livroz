const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { pool } = require('../db.js');
const { enviarCodigoRecuperacao } = require('../utils/email.js');

const MINUTO = 60000;
const ocupadas = new Set();
const envios = new Map();
const gmailValido = /^[a-z0-9.]+(?:\+[a-z0-9._+-]+)?@gmail\.com$/i;

function salvarSessao(req) {
    return new Promise((resolve, reject) => {
        req.session.save(erro => erro ? reject(erro) : resolve());
    });
}

// Evita operações simultâneas e recupera o estado mais recente do PostgreSQL.
function proteger(funcao) {
    return async (req, res, next) => {
        const sid = req.sessionID;
        if (req.session.id_usuario) {
            return res.status(409).json({ mensagem: 'Saia da conta antes de recuperar a senha.' });
        }
        if (ocupadas.has(sid)) {
            return res.status(429).json({ mensagem: 'Aguarde a solicitação anterior.' });
        }
        ocupadas.add(sid);
        try {
            const atual = await new Promise((resolve, reject) => {
                req.sessionStore.get(sid, (erro, dados) => erro ? reject(erro) : resolve(dados));
            });
            if (atual?.id_usuario) {
                return res.status(409).json({ mensagem: 'Saia da conta antes de recuperar a senha.' });
            }
            if (atual?.recuperacaoPendente) req.session.recuperacaoPendente = atual.recuperacaoPendente;
            else delete req.session.recuperacaoPendente;
            await funcao(req, res);
        } catch (erro) {
            next(erro);
        } finally {
            ocupadas.delete(sid);
        }
    };
}

function hmac(...dados) {
    return crypto.createHmac('sha256', process.env.SESSION_SECRET)
        .update(JSON.stringify(dados)).digest('hex');
}

function reservarEnvio(email) {
    const agora = Date.now();
    for (const [chave, valor] of envios) {
        if (valor.ate <= agora) envios.delete(chave);
    }
    const chave = email.split('@')[0].split('+')[0].replace(/\./g, '');
    let limite = envios.get(chave);
    if (!limite) {
        limite = { total: 0, ate: agora + 60 * MINUTO, ultimo: 0 };
        envios.set(chave, limite);
    }
    if (limite.total >= 5 || agora - limite.ultimo < MINUTO) return false;
    limite.total++;
    limite.ultimo = agora;
    return true;
}

async function emitir(req, res, email, limiteAbsoluto) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        return res.status(503).json({ mensagem: 'Envio de e-mails indisponível. Tente novamente mais tarde.' });
    }
    if (!reservarEnvio(email)) {
        return res.status(429).json({ mensagem: 'Limite de envios atingido. Aguarde antes de tentar novamente.' });
    }
    const resultado = await pool.query(
        'SELECT id_usuario, senha_hash FROM usuarios WHERE email = $1', [email]
    );
    const usuario = resultado.rows[0];
    const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const nonce = crypto.randomBytes(16).toString('hex');
    let enviado = false;
    if (usuario) {
        try {
            await enviarCodigoRecuperacao(email, codigo);
            enviado = true;
        } catch (erro) {
            // A resposta pública permanece genérica para não revelar contas.
            console.error('Falha no e-mail de recuperação:', erro.code || 'SMTP');
        }
    }
    const agora = Date.now();
    const fim = Math.min(agora + 10 * MINUTO, limiteAbsoluto);
    if (fim <= agora) {
        delete req.session.recuperacaoPendente;
        await salvarSessao(req);
        return res.status(410).json({ mensagem: 'Recuperação expirada. Comece novamente.' });
    }
    req.session.recuperacaoPendente = {
        email, limiteAbsoluto, nonce,
        id_usuario: enviado ? usuario.id_usuario : null,
        senhaVersao: enviado ? hmac('senha', usuario.senha_hash) : null,
        codigoHash: hmac('recuperacao', req.sessionID, nonce, codigo),
        expiraEm: fim, reenviarEm: agora + MINUTO,
        tentativas: 0, verificado: false
    };
    await salvarSessao(req);
    res.json({ mensagem: 'Se houver uma conta associada, um código será enviado.',
        expira_em_segundos: Math.ceil((fim - agora) / 1000), reenvio_em_segundos: 60 });
}

const solicitar = proteger(async (req, res) => {
    const { email } = req.body || {};
    if (typeof email !== 'string' || email.length > 254 || !gmailValido.test(email.trim())) {
        return res.status(400).json({ mensagem: 'Informe um Gmail válido.' });
    }
    if (Date.now() < (req.session.recuperacaoPendente?.reenviarEm || 0)) {
        return res.status(429).json({ mensagem: 'Aguarde 60 segundos entre os envios.' });
    }
    await emitir(req, res, email.trim().toLowerCase(), Date.now() + 30 * MINUTO);
});

const reenviar = proteger(async (req, res) => {
    const dados = req.session.recuperacaoPendente;
    if (!dados || dados.verificado || Date.now() >= dados.limiteAbsoluto) {
        return res.status(410).json({ mensagem: 'Recuperação expirada. Comece novamente.' });
    }
    if (Date.now() < dados.reenviarEm) {
        return res.status(429).json({ mensagem: 'Aguarde 60 segundos entre os envios.' });
    }
    await emitir(req, res, dados.email, dados.limiteAbsoluto);
});

const verificar = proteger(async (req, res) => {
    const { codigo } = req.body || {};
    const dados = req.session.recuperacaoPendente;
    if (typeof codigo !== 'string' || !/^\d{6}$/.test(codigo)) {
        return res.status(400).json({ mensagem: 'Informe os seis dígitos do código.' });
    }
    if (!dados || dados.verificado || Date.now() >= dados.expiraEm) {
        return res.status(410).json({ mensagem: 'Código expirado ou já utilizado. Comece novamente ou solicite outro código.' });
    }
    if (dados.tentativas >= 5) {
        return res.status(429).json({ mensagem: 'Limite de tentativas atingido. Solicite outro código.' });
    }
    const recebido = Buffer.from(hmac('recuperacao', req.sessionID, dados.nonce, codigo), 'hex');
    const esperado = Buffer.from(dados.codigoHash, 'hex');
    if (!crypto.timingSafeEqual(recebido, esperado) || !dados.id_usuario) {
        dados.tentativas++;
        await salvarSessao(req);
        return res.status(dados.tentativas >= 5 ? 429 : 400).json({ mensagem:
            dados.tentativas >= 5 ? 'Limite de tentativas atingido. Solicite outro código.' : 'Código incorreto.' });
    }
    // Código de uso único. Somente esta sessão recebe autorização temporária.
    dados.verificado = true;
    delete dados.codigoHash;
    delete dados.nonce;
    dados.expiraEm = Math.min(Date.now() + 10 * MINUTO, dados.limiteAbsoluto);
    await salvarSessao(req);
    res.json({ expira_em_segundos: Math.max(1, Math.ceil((dados.expiraEm - Date.now()) / 1000)) });
});

const redefinir = proteger(async (req, res) => {
    const { senha } = req.body || {};
    const dados = req.session.recuperacaoPendente;
    if (!dados?.verificado || !dados.id_usuario || Date.now() >= dados.expiraEm) {
        return res.status(403).json({ mensagem: 'Confirme um código válido antes de redefinir a senha.' });
    }
    if (typeof senha !== 'string' || [...senha].length < 8 || Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(400).json({ mensagem: 'Use pelo menos 8 caracteres e no máximo 72 bytes.' });
    }
    const novoHash = await bcrypt.hash(senha, 10);
    if (Date.now() >= dados.expiraEm) {
        return res.status(410).json({ mensagem: 'Autorização expirada. Comece novamente.' });
    }
    // Consome a autorização antes da alteração, inclusive se ocorrer falha no banco.
    delete req.session.recuperacaoPendente;
    delete req.session.cadastroPendente;
    await salvarSessao(req);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const resultado = await client.query(
            'SELECT senha_hash FROM usuarios WHERE id_usuario = $1 AND email = $2 FOR UPDATE',
            [dados.id_usuario, dados.email]
        );
        const usuario = resultado.rows[0];
        if (!usuario || hmac('senha', usuario.senha_hash) !== dados.senhaVersao) {
            await client.query('ROLLBACK');
            return res.status(409).json({ mensagem: 'A conta foi alterada. Inicie uma nova recuperação.' });
        }
        await client.query('UPDATE usuarios SET senha_hash = $1 WHERE id_usuario = $2',
            [novoHash, dados.id_usuario]);
        // Tabela padrão criada pelo connect-pg-simple, conforme server.js atual.
        await client.query(`DELETE FROM "session" WHERE sess->>'id_usuario' = $1`, [String(dados.id_usuario)]);
        await client.query('COMMIT');
        res.json({ mensagem: 'Senha redefinida com sucesso. Faça login novamente.' });
    } catch (erro) {
        await client.query('ROLLBACK');
        throw erro;
    } finally {
        client.release();
    }
});

module.exports = { solicitar, reenviar, verificar, redefinir };
