const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { enviarCodigoCadastro } = require('../utils/email.js');
const { pool } = require('../db.js');

// Hash auxiliar para manter uma comparação bcrypt mesmo quando não há conta.
const hashAuxiliar = '$2b$10$UM8XXIILUDZ/rz2nrlO0xOUahFyYeq4wgMd29CFz1y3sXgHkeOvEi';

async function login(req, res, next) {
    const { email, senha } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
        typeof senha !== 'string' || !senha || Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(400).json({ mensagem: 'Informe e-mail e senha válidos.' });
    }

    try {
        const resultado = await pool.query(
            'SELECT id_usuario, nome, email, senha_hash FROM usuarios WHERE email = $1',
            [email.trim().toLowerCase()]
        );
        const usuario = resultado.rows[0];
        // Contas de demonstração desabilitadas não possuem hash bcrypt válido.
        const hashValido = usuario && /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(usuario.senha_hash);
        const senhaCorreta = await bcrypt.compare(senha, hashValido ? usuario.senha_hash : hashAuxiliar);
        if (!hashValido || !senhaCorreta) {
            return res.status(401).json({ mensagem: 'E-mail ou senha incorretos.' });
        }

        // Gera um novo identificador de sessão após autenticar.
        req.session.regenerate((erro) => {
            if (erro) return next(erro);
            req.session.id_usuario = usuario.id_usuario;
            req.session.save((erro) => {
                if (erro) return next(erro);
                res.status(200).json({ mensagem: 'Login realizado com sucesso.' });
            });
        });
    } catch (erro) {
        next(erro);
    }
}

function logout(req, res, next) {
    req.session.destroy((erro) => {
        if (erro) return next(erro);
        res.clearCookie('livroz.sid', { path: '/', httpOnly: true, sameSite: 'lax', secure: false });
        res.sendStatus(204);
    });
}

async function me(req, res, next) {
    try {
        const resultado = await pool.query(
            'SELECT id_usuario, nome, email FROM usuarios WHERE id_usuario = $1',
            [req.session.id_usuario]
        );
        if (!resultado.rows.length) {
            return req.session.destroy((erro) => {
                if (erro) return next(erro);
                res.clearCookie('livroz.sid', { path: '/', httpOnly: true, sameSite: 'lax', secure: false });
                res.status(401).json({ mensagem: 'Sessão inválida.' });
            });
        }
        res.json(resultado.rows[0]);
    } catch (erro) {
        next(erro);
    }
}


// Cadastro: estado persistido na sessão; limites em memória para um único Node.
const MINUTO = 60000;
const sessoesOcupadas = new Set();
const enviosPorEmail = new Map();

function salvarSessao(req) {
    return new Promise((resolve, reject) => {
        req.session.save(erro => erro ? reject(erro) : resolve());
    });
}

// Consulta o estado mais recente após obter o bloqueio local.
function lerPendente(req) {
    return new Promise((resolve, reject) => {
        req.sessionStore.get(req.sessionID, (erro, sessao) => {
            if (erro) return reject(erro);
            resolve(sessao && sessao.cadastroPendente);
        });
    });
}

function comBloqueio(funcao) {
    return async (req, res, next) => {
        const sid = req.sessionID;
        if (req.session.id_usuario) {
            return res.status(409).json({ mensagem: 'Saia da conta antes de cadastrar outra.' });
        }
        if (sessoesOcupadas.has(sid)) {
            return res.status(429).json({ mensagem: 'Aguarde a solicitação anterior.' });
        }
        sessoesOcupadas.add(sid);
        try {
            const pendente = await lerPendente(req);
            // Não reutilizar um estado antigo carregado por uma requisição concorrente.
            if (pendente) req.session.cadastroPendente = pendente;
            else delete req.session.cadastroPendente;
            await funcao(req, res);
        } catch (erro) {
            next(erro);
        } finally {
            sessoesOcupadas.delete(sid);
        }
    };
}

function hashCodigo(sid, nonce, codigo) {
    return crypto.createHmac('sha256', process.env.SESSION_SECRET)
        .update(JSON.stringify([sid, nonce, codigo])).digest('hex');
}

function reservarEnvio(email) {
    const agora = Date.now();
    for (const [chave, limite] of enviosPorEmail) {
        if (limite.ate <= agora) enviosPorEmail.delete(chave);
    }
    // Aliases contam juntos para limitar envios, sem mudar o e-mail de login.
    const chave = email.split('@')[0].split('+')[0].replace(/\./g, '');
    let limite = enviosPorEmail.get(chave);
    if (!limite) {
        limite = { total: 0, ate: agora + 60 * MINUTO, ultimo: 0 };
        enviosPorEmail.set(chave, limite);
    }
    if (limite.total >= 5 || agora - limite.ultimo < MINUTO) return false;
    limite.total++;
    limite.ultimo = agora;
    return true;
}

async function emitirCodigo(req, res, dados) {
    if (!reservarEnvio(dados.email)) {
        return res.status(429).json({ mensagem: 'Limite de envios atingido. Aguarde antes de tentar novamente.' });
    }
    const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const nonce = crypto.randomBytes(16).toString('hex');
    try {
        await enviarCodigoCadastro(dados.email, codigo);
    } catch (erro) {
        // Não registrar código, senha ou credenciais SMTP.
        console.error('Falha no envio do código de cadastro:', {
            codigo: erro.code,
            mensagem: erro.message,
            comando: erro.command,
            resposta: erro.response,
            codigoResposta: erro.responseCode,
            causa: erro.cause?.message
});
        return res.status(503).json({ mensagem: 'Não foi possível enviar o e-mail. Tente novamente mais tarde.' });
    }
    const agora = Date.now();
    const fim = Math.min(agora + 10 * MINUTO, dados.limiteAbsoluto);
    if (fim <= agora) {
        return res.status(410).json({ mensagem: 'Cadastro expirado. Comece novamente.' });
    }
    req.session.cadastroPendente = {
        nome: dados.nome, email: dados.email, senha_hash: dados.senha_hash,
        limiteAbsoluto: dados.limiteAbsoluto, nonce,
        codigoHash: hashCodigo(req.sessionID, nonce, codigo),
        expiraEm: fim, reenviarEm: agora + MINUTO, tentativas: 0
    };
    await salvarSessao(req);
    res.status(200).json({
        expira_em_segundos: Math.ceil((fim - agora) / 1000),
        reenvio_em_segundos: 60
    });
}

const solicitarCodigo = comBloqueio(async (req, res) => {
    const { nome, email, senha } = req.body || {};
    if (typeof nome !== 'string' || !nome.trim() || nome.trim().length > 200 ||
        typeof email !== 'string' || email.length > 254 ||
        !/^[a-z0-9.]+(?:\+[a-z0-9._+-]+)?@gmail\.com$/i.test(email.trim()) ||
        typeof senha !== 'string' || senha.length < 8 || Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(400).json({ mensagem: 'Informe nome, Gmail e senha válidos.' });
    }
    const anterior = req.session.cadastroPendente;
    if (anterior && Date.now() < anterior.reenviarEm) {
        return res.status(429).json({ mensagem: 'Aguarde 60 segundos entre os envios.' });
    }
    const senha_hash = await bcrypt.hash(senha, 10);
    await emitirCodigo(req, res, {
        nome: nome.trim(), email: email.trim().toLowerCase(), senha_hash,
        limiteAbsoluto: Date.now() + 30 * MINUTO
    });
});

const reenviarCodigo = comBloqueio(async (req, res) => {
    const dados = req.session.cadastroPendente;
    if (!dados || Date.now() >= dados.limiteAbsoluto) {
        delete req.session.cadastroPendente;
        await salvarSessao(req);
        return res.status(410).json({ mensagem: 'Cadastro expirado. Comece novamente.' });
    }
    if (Date.now() < dados.reenviarEm) {
        return res.status(429).json({ mensagem: 'Aguarde 60 segundos entre os envios.' });
    }
    await emitirCodigo(req, res, dados);
});

const confirmarCadastro = comBloqueio(async (req, res) => {
    const { codigo } = req.body || {};
    if (typeof codigo !== 'string' || !/^\d{6}$/.test(codigo)) {
        return res.status(400).json({ mensagem: 'Informe os seis dígitos do código.' });
    }
    const dados = req.session.cadastroPendente;
    if (!dados || Date.now() >= dados.expiraEm) {
        return res.status(410).json({ mensagem: 'Código expirado. Solicite um novo código.' });
    }
    if (dados.tentativas >= 5) {
        return res.status(429).json({ mensagem: 'Limite de tentativas atingido. Solicite outro código.' });
    }
    const recebido = Buffer.from(hashCodigo(req.sessionID, dados.nonce, codigo), 'hex');
    const esperado = Buffer.from(dados.codigoHash, 'hex');
    if (!crypto.timingSafeEqual(recebido, esperado)) {
        dados.tentativas++;
        await salvarSessao(req);
        return res.status(dados.tentativas >= 5 ? 429 : 400).json({
            mensagem: dados.tentativas >= 5 ? 'Limite de tentativas atingido. Solicite outro código.' : 'Código incorreto.'
        });
    }
    // Consumir antes de inserir: se o banco falhar, é necessário solicitar novo código.
    delete req.session.cadastroPendente;
    await salvarSessao(req);
    const resultado = await pool.query(
        `INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING RETURNING id_usuario`,
        [dados.nome, dados.email, dados.senha_hash]
    );
    if (!resultado.rowCount) {
        return res.status(409).json({ mensagem: 'Este e-mail já possui uma conta. Faça login ou recupere sua senha.' });
    }
    res.status(201).json({ mensagem: 'Conta criada com sucesso.' });
});

module.exports = { login, logout, me, solicitarCodigo, reenviarCodigo, confirmarCadastro };
