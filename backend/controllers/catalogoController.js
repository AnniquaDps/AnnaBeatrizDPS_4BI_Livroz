const { pool } = require('../db.js');

async function listarObras(req, res, next) {
    try {
        const { rows } = await pool.query(`
            SELECT o.id_obra, o.titulo,
                COALESCE(array_agg(a.nome ORDER BY a.nome)
                    FILTER (WHERE a.id_autor IS NOT NULL), ARRAY[]::text[]) AS autores
            FROM obras o
            LEFT JOIN obra_autores oa ON oa.id_obra = o.id_obra
                AND oa.id_usuario = o.id_usuario
            LEFT JOIN autores a ON a.id_autor = oa.id_autor
                AND a.id_usuario = oa.id_usuario
            WHERE o.id_usuario = $1
            GROUP BY o.id_obra, o.titulo
            ORDER BY o.titulo, o.id_obra
        `, [req.session.id_usuario]);
        res.json(rows);
    } catch (erro) { next(erro); }
}
// Tipos fixos: não interpolamos nomes de tabelas fornecidos pelo usuário.
const tipos = {
    autores: ['autores', 'id_autor'],
    categorias: ['categorias', 'id_categoria'],
    editoras: ['editoras', 'id_editora']
};
function listar(tipo) {
    const [tabela, id] = tipos[tipo];
    return async (req, res, next) => {
        try {
            const { rows } = await pool.query(`SELECT ${id} AS id, nome FROM ${tabela}
                WHERE id_usuario = $1 ORDER BY nome, ${id}`, [req.session.id_usuario]);
            res.json(rows);
        } catch (erro) { next(erro); }
    };
}
function cadastrar(tipo) {
    const [tabela, id] = tipos[tipo];
    return async (req, res, next) => {
        const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim().replace(/\s+/g, ' ') : '';
        if (!nome || nome.includes('\0') || nome.length > 250) return res.status(400).json({ mensagem: 'Informe um nome válido (até 250 caracteres).' });
        let cliente;
        try {
            cliente = await pool.connect();
            await cliente.query('BEGIN');
            // Serializa cadastros deste tipo, inclusive diferenças de caixa.
            await cliente.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [String(req.session.id_usuario), tabela]);
            const existente = await cliente.query(`SELECT ${id} AS id, nome FROM ${tabela}
                WHERE id_usuario = $1 AND lower(btrim(nome)) = lower($2) ORDER BY ${id} LIMIT 1`, [req.session.id_usuario, nome]);
            let registro = existente.rows[0];
            if (!registro) {
                const { rows } = await cliente.query(`INSERT INTO ${tabela} (id_usuario, nome) VALUES ($1,$2)
                    ON CONFLICT (id_usuario, nome) DO UPDATE SET nome = EXCLUDED.nome RETURNING ${id} AS id, nome`, [req.session.id_usuario, nome]);
                registro = rows[0];
            }
            await cliente.query('COMMIT');
            res.status(existente.rowCount ? 200 : 201).json(registro);
        } catch (erro) {
            if (cliente) { try { await cliente.query('ROLLBACK'); } catch (falha) { cliente.release(falha); cliente = null; } }
            next(erro);
        } finally { if (cliente) cliente.release(); }
    };
}
module.exports = { listarObras, listar, cadastrar };
