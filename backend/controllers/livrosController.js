const { pool } = require('../db.js');
const { randomUUID } = require('crypto');
const capas = require('../utils/capas.js');

function invalido(mensagem, status = 400) {
    throw Object.assign(new Error(mensagem), { statusValidacao: status });
}
function objeto(valor) {
    return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}
function texto(valor, campo, obrigatorio = false) {
    if (valor != null && typeof valor !== 'string') invalido(`${campo} inválido.`);
    const resultado = valor?.trim() || null;
    if (obrigatorio && !resultado) invalido(`Informe ${campo}.`);
    if (resultado?.includes('\0')) invalido(`${campo} inválido.`);
    return resultado;
}
function inteiro(valor, campo) {
    if (valor == null) return null;
    if (!Number.isInteger(valor) || valor <= 0 || valor > 2147483647) invalido(`${campo} deve ser um inteiro positivo.`);
    return valor;
}
function ids(valor, campo) {
    if (!Array.isArray(valor) || !valor.every(idValido)) invalido(`${campo}: selecione registros válidos.`);
    return [...new Set(valor)];
}
function idValido(valor) {
    return typeof valor === 'string' && /^[1-9]\d{0,18}$/.test(valor) && BigInt(valor) <= 9223372036854775807n;
}
function validar(d) {
    if (!objeto(d)) invalido('Dados inválidos.');
    const titulo = texto(d.titulo, 'o título', true);
    if (!['fisico', 'virtual'].includes(d.formato)) invalido('Formato inválido.');
    if (!['estante', 'ceu'].includes(d.destino)) invalido('Destino inválido.');
    if (d.google_books_id != null) invalido('Cadastro manual não aceita Google Books ID.');
    let obra = null;
    if (d.id_obra == null) {
        if (!objeto(d.obra)) invalido('Informe a nova obra.');
        obra = { titulo: texto(d.obra.titulo, 'o título da obra', true), descricao: texto(d.obra.descricao, 'Descrição da obra'), autores: ids(d.obra.ids_autores, 'Autores'), categorias: ids(d.obra.ids_categorias, 'Categorias') };
    } else if (!idValido(d.id_obra) || d.obra != null) invalido('Obra existente inválida.');
    if (!Array.isArray(d.exemplares)) invalido('Lista de exemplares inválida.');
    const exige = d.formato === 'fisico' && d.destino === 'estante';
    if (exige && !d.exemplares.length) invalido('Cadastre pelo menos um exemplar físico.');
    if (!exige && d.exemplares.length) invalido('Este livro não deve receber exemplares neste cadastro.');
    const exemplares = d.exemplares.map(e => {
        if (!objeto(e)) invalido('Exemplar inválido.');
        return { nota: texto(e.nota, 'Anotação') };
    });
    if (d.id_editora != null && !idValido(d.id_editora)) invalido('Editora inválida.');
    let capa = texto(d.capa_url, 'Capa');
    if (capa) {
        try { const url = new URL(capa); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); capa = url.href; }
        catch { invalido('A capa deve ter uma URL HTTP ou HTTPS válida.'); }
    }
    return { titulo, obra, id_obra: d.id_obra ?? null, formato: d.formato, destino: d.destino,
        quero_ler: false, quero_comprar: false, exemplares, capa_url: capa,
        id_editora: d.id_editora ?? null, isbn: texto(d.isbn, 'ISBN'), idioma: texto(d.idioma, 'Idioma'),
        edicao: texto(d.edicao, 'Edição'), descricao: texto(d.descricao, 'Descrição'),
        ano_publicacao: inteiro(d.ano_publicacao, 'Ano'), total_paginas: inteiro(d.total_paginas, 'Total de páginas') };
}

// Os nomes de tabelas/colunas são fixos no código, nunca vêm do navegador.
async function verificarId(cliente, tipo, usuario, id) {
    const tabelas = { autor: ['autores', 'id_autor'], categoria: ['categorias', 'id_categoria'], editora: ['editoras', 'id_editora'] };
    const [tabela, coluna] = tabelas[tipo];
    const { rowCount } = await cliente.query(`SELECT ${coluna} FROM ${tabela} WHERE id_usuario = $1 AND ${coluna} = $2`, [usuario, id]);
    if (!rowCount) invalido('Registro do catálogo não encontrado na sua conta.', 404);
    return id;
}

async function cadastrar(req, res, next) {
    let cliente, arquivo;
    let confirmado = false;
    try {
        const d = validar(req.body);
        if (req.file && d.capa_url) invalido('Escolha uma URL ou um arquivo, não ambos.');
        const imagem = await capas.prepararCapa(req.file);
        const usuario = req.session.id_usuario;
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        let idObra = d.id_obra;
        if (idObra) {
            const resultado = await cliente.query('SELECT id_obra FROM obras WHERE id_obra = $1 AND id_usuario = $2', [idObra, usuario]);
            if (!resultado.rowCount) invalido('Obra não encontrada.', 404);
        } else {
            const { rows } = await cliente.query('INSERT INTO obras (id_usuario, titulo, descricao) VALUES ($1, $2, $3) RETURNING id_obra', [usuario, d.obra.titulo, d.obra.descricao]);
            idObra = rows[0].id_obra;
            for (const selecionado of d.obra.autores.sort()) {
                const id = await verificarId(cliente, 'autor', usuario, selecionado);
                await cliente.query('INSERT INTO obra_autores (id_usuario, id_obra, id_autor) VALUES ($1, $2, $3)', [usuario, idObra, id]);
            }
            for (const selecionado of d.obra.categorias.sort()) {
                const id = await verificarId(cliente, 'categoria', usuario, selecionado);
                await cliente.query('INSERT INTO obra_categorias (id_usuario, id_obra, id_categoria) VALUES ($1, $2, $3)', [usuario, idObra, id]);
            }
        }
        const idEditora = d.id_editora ? await verificarId(cliente, 'editora', usuario, d.id_editora) : null;
        const { rows } = await cliente.query(`INSERT INTO livros
            (id_usuario, id_obra, id_editora, titulo, isbn, capa_url, idioma, ano_publicacao, edicao, descricao, formato, destino, total_paginas, quero_ler, quero_comprar)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id_livro`,
            [usuario, idObra, idEditora, d.titulo, d.isbn, d.capa_url, d.idioma, d.ano_publicacao, d.edicao, d.descricao, d.formato, d.destino, d.total_paginas, d.quero_ler, d.quero_comprar]);
        const idLivro = rows[0].id_livro;
        if (imagem) {
            arquivo = await capas.salvarCapa(idLivro, imagem);
            await cliente.query('UPDATE livros SET capa_url = $1 WHERE id_livro = $2 AND id_usuario = $3', [arquivo.url, idLivro, usuario]);
        }
        for (const exemplar of d.exemplares) {
            await cliente.query('INSERT INTO exemplares (id_usuario, id_livro, codigo, nota) VALUES ($1,$2,$3,$4)', [usuario, idLivro, randomUUID(), exemplar.nota]);
        }
        await cliente.query('COMMIT');
        confirmado = true;
        res.status(201).json({ id_livro: String(idLivro) });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente = null; }
        }
        if (!confirmado) await capas.removerCapa(arquivo);
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        if (['23505', '23503', '23514', 'P0001'].includes(erro.code)) return res.status(409).json({ mensagem: 'Cadastro incompatível com as regras do banco.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
// Uma edição por linha, independentemente do número de autores ou exemplares.
async function listar(req, res, next) {
    try {
        const { destino, arquivados } = req.query;
        if (destino !== undefined && !['estante', 'ceu'].includes(destino)) {
            return res.status(400).json({ mensagem: 'Destino inválido.' });
        }
        if (arquivados !== undefined && !['true', 'false'].includes(arquivados)) {
            return res.status(400).json({ mensagem: 'Filtro de arquivados inválido.' });
        }
        const somenteArquivados = arquivados === 'true';
        if (!somenteArquivados && destino === undefined) {
            return res.status(400).json({ mensagem: 'Informe o destino.' });
        }
        const parametros = [req.session.id_usuario];
        // Estes trechos SQL são constantes, não texto recebido do navegador.
        let filtro = somenteArquivados ? 'l.arquivado_em IS NOT NULL' : 'l.arquivado_em IS NULL';
        if (destino !== undefined) {
            parametros.push(destino);
            filtro += ' AND l.destino = $2';
        }
        const { rows } = await pool.query(`
            SELECT l.id_livro::text AS id_livro, l.titulo, l.capa_url,
                   l.formato, l.destino, l.total_paginas, l.criado_em,
                   l.arquivado_em, l.motivo_arquivamento,
                   ARRAY(
                       SELECT a.nome
                       FROM obra_autores oa
                       JOIN autores a ON a.id_autor = oa.id_autor
                                     AND a.id_usuario = oa.id_usuario
                       WHERE oa.id_obra = l.id_obra
                         AND oa.id_usuario = l.id_usuario
                       ORDER BY a.nome, a.id_autor
                   ) AS autores,
                   (
                       SELECT json_build_object(
                           'numero', le.numero,
                           'status', le.status,
                           'maior_pagina', le.maior_pagina
                       )
                       FROM leituras le
                       WHERE le.id_livro = l.id_livro
                         AND le.id_usuario = l.id_usuario
                       ORDER BY le.numero DESC
                       LIMIT 1
                   ) AS leitura_atual
            FROM livros l
            WHERE l.id_usuario = $1 AND ${filtro}
            ORDER BY l.criado_em DESC, l.id_livro DESC
        `, parametros);
        res.json(rows);
    } catch (erro) {
        next(erro);
    }
}

async function exibirCapa(req, res, next) {
    try {
        const nome = req.params.arquivo;
        const partes = /^([1-9]\d{0,18})-[0-9a-f-]{36}\.webp$/.exec(nome);
        if (!partes || !idValido(partes[1])) return res.sendStatus(404);
        const { rowCount } = await pool.query('SELECT 1 FROM livros WHERE id_livro = $1 AND id_usuario = $2 AND capa_url = $3', [partes[1], req.session.id_usuario, capas.urlArquivo(nome)]);
        if (!rowCount) return res.sendStatus(404);
        res.set('Cache-Control', 'private, no-store');
        res.set('X-Content-Type-Options', 'nosniff');
        res.sendFile(nome, { root: capas.pasta, cacheControl: false }, erro => {
            if (erro && !res.headersSent) { if (erro.status === 404) res.sendStatus(404); else next(erro); }
        });
    } catch (erro) { next(erro); }
}
// Consulta individual: todos os relacionamentos são limitados à conta autenticada.
async function buscarPorId(req, res, next) {
    try {
        const id = req.params.id;
        if (!idValido(id)) invalido('ID inválido.');
        const { rows } = await pool.query(`
            SELECT l.*, ed.nome AS editora,
                json_build_object('id_obra', o.id_obra::text, 'titulo', o.titulo, 'descricao', o.descricao) AS obra,
                ARRAY(SELECT a.nome FROM obra_autores oa JOIN autores a USING (id_usuario, id_autor)
                    WHERE oa.id_usuario=l.id_usuario AND oa.id_obra=l.id_obra ORDER BY a.nome, a.id_autor) AS autores,
                ARRAY(SELECT c.nome FROM obra_categorias oc JOIN categorias c USING (id_usuario, id_categoria)
                    WHERE oc.id_usuario=l.id_usuario AND oc.id_obra=l.id_obra ORDER BY c.nome, c.id_categoria) AS categorias,
                COALESCE((SELECT json_agg(json_build_object(
                    'id_exemplar', e.id_exemplar::text, 'codigo', e.codigo, 'nota', e.nota,
                    'data_baixa', e.data_baixa, 'motivo_baixa', e.motivo_baixa, 'nota_baixa', e.nota_baixa,
                    'estado', CASE WHEN e.data_baixa IS NOT NULL THEN 'baixado' WHEN em.id_emprestimo IS NOT NULL THEN 'emprestado' ELSE 'disponivel' END,
                    'emprestimo', CASE WHEN em.id_emprestimo IS NOT NULL THEN json_build_object('pessoa', p.nome, 'data_prevista', em.data_prevista) END
                ) ORDER BY e.id_exemplar) FROM exemplares e
                    LEFT JOIN emprestimos em ON em.id_usuario=e.id_usuario AND em.id_exemplar=e.id_exemplar AND em.data_devolucao IS NULL AND em.cancelado_em IS NULL
                    LEFT JOIN pessoas_emprestimo p ON p.id_usuario=em.id_usuario AND p.id_pessoa=em.id_pessoa
                    WHERE e.id_usuario=l.id_usuario AND e.id_livro=l.id_livro), '[]'::json) AS exemplares,
                COALESCE((SELECT json_agg(json_build_object('id_leitura', r.id_leitura::text, 'numero', r.numero,
                    'status', r.status, 'maior_pagina', r.maior_pagina, 'data_inicio', r.data_inicio,
                    'data_conclusao', r.data_conclusao, 'ano_conclusao', r.ano_conclusao,
                    'avaliacao', CASE WHEN r.status='concluida' THEN r.avaliacao END, 'resenha', CASE WHEN r.status='concluida' THEN r.resenha END) ORDER BY r.numero DESC)
                    FROM leituras r WHERE r.id_usuario=l.id_usuario AND r.id_livro=l.id_livro), '[]'::json) AS leituras
            FROM livros l JOIN obras o USING (id_usuario, id_obra)
            LEFT JOIN editoras ed ON ed.id_usuario=l.id_usuario AND ed.id_editora=l.id_editora
            WHERE l.id_usuario=$1 AND l.id_livro=$2`, [req.session.id_usuario, id]);
        if (!rows.length) invalido('Livro não encontrado.', 404);
        res.json(rows[0]);
    } catch (erro) {
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        next(erro);
    }
}

async function editar(req, res, next) {
    let cliente, arquivoNovo, confirmado = false;
    try {
        const id = req.params.id, usuario = req.session.id_usuario, d = req.body;
        if (!idValido(id) || !objeto(d)) invalido('Dados inválidos.');
        const titulo = texto(d.titulo, 'o título', true);
        const paginas = inteiro(d.total_paginas, 'Total de páginas');
        const ano = inteiro(d.ano_publicacao, 'Ano');
        if (d.id_editora != null && !idValido(d.id_editora)) invalido('Editora inválida.');
        const acao = d.acao_capa;
        if (!['manter','url','arquivo','remover'].includes(acao)) invalido('Escolha uma ação para a capa.');
        if ((acao === 'arquivo') !== Boolean(req.file)) invalido('Envie o arquivo somente na opção de upload.');
        let url = null;
        if (acao === 'url') {
            try {
                const u = new URL(texto(d.capa_url, 'URL da capa', true));
                if (!['http:', 'https:'].includes(u.protocol) || u.pathname.startsWith('/api/livros/capas/')) throw new Error();
                url = u.href;
            } catch { invalido('Informe uma URL externa HTTP ou HTTPS válida.'); }
        }
        const imagem = await capas.prepararCapa(req.file);
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        const atual = await cliente.query('SELECT capa_url, total_paginas FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE', [usuario,id]);
        if (!atual.rowCount) invalido('Livro não encontrado.',404);
        const anterior = atual.rows[0].capa_url;
        // Não alteramos a paginação de uma edição que já possui histórico de leitura.
        if (paginas !== atual.rows[0].total_paginas) {
            const leitura = await cliente.query('SELECT 1 FROM leituras WHERE id_usuario=$1 AND id_livro=$2 LIMIT 1', [usuario,id]);
            if (leitura.rowCount) invalido('Não é possível alterar o total de páginas de um livro com histórico de leitura.',409);
        }
        const editora = d.id_editora ? await verificarId(cliente,'editora',usuario,d.id_editora) : null;
        if (acao === 'manter') url = anterior;
        if (acao === 'arquivo') { arquivoNovo = await capas.salvarCapa(id, imagem); url = arquivoNovo.url; }
        await cliente.query(`UPDATE livros SET titulo=$1, id_editora=$2, isbn=$3, idioma=$4, edicao=$5,
            ano_publicacao=$6, total_paginas=$7, descricao=$8, capa_url=$9 WHERE id_usuario=$10 AND id_livro=$11`,
            [titulo,editora,texto(d.isbn,'ISBN'),texto(d.idioma,'Idioma'),texto(d.edicao,'Edição'),ano,paginas,texto(d.descricao,'Descrição'),url,usuario,id]);
        await cliente.query('COMMIT');
        confirmado = true;
        // Só removemos a capa antiga depois de confirmar a atualização no banco.
        if (anterior && anterior !== url) {
            const nome = anterior.split('/').pop();
            if (nome.startsWith(id+'-') && /^[1-9]\d{0,18}-[0-9a-f-]{36}\.webp$/.test(nome) && anterior === capas.urlArquivo(nome)) {
                try {
                    const referencias = await cliente.query('SELECT 1 FROM livros WHERE capa_url=$1 LIMIT 1',[anterior]);
                    if (!referencias.rowCount) await capas.removerCapa({ caminho: require('node:path').join(capas.pasta,nome) });
                } catch (erro) { console.error('Limpeza de capa antiga:',erro.message); }
            }
        }
        res.json({ mensagem: 'Livro atualizado.', id_livro:id });
    } catch (erro) {
        if (cliente && !confirmado) { try { await cliente.query('ROLLBACK'); } catch (falha) { cliente.release(falha); cliente=null; } }
        if (!confirmado) await capas.removerCapa(arquivoNovo);
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        if (['23505','23503','23514','P0001'].includes(erro.code)) return res.status(409).json({ mensagem:'Alteração incompatível com as regras do banco.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
// Movimenta a mesma edição, sem apagar exemplares ou histórico.
async function mover(req, res, next) {
    let cliente;
    try {
        const id = req.params.id;
        const usuario = req.session.id_usuario;
        const d = req.body;
        if (!idValido(id) || !objeto(d)) invalido('Dados inválidos.');
        if (!['estante', 'ceu'].includes(d.destino)) invalido('Destino inválido.');
        if (!Array.isArray(d.exemplares)) invalido('Lista de exemplares inválida.');
        const exemplares = d.exemplares.map(e => {
            if (!objeto(e)) invalido('Exemplar inválido.');
            return { nota: texto(e.nota, 'Anotação') };
        });

        cliente = await pool.connect();
        await cliente.query('BEGIN');
        // Bloqueia a edição enquanto verificamos e alteramos seu destino.
        const { rows } = await cliente.query(`SELECT formato, destino, arquivado_em
            FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE`, [usuario, id]);
        if (!rows.length) invalido('Livro não encontrado.', 404);
        const livro = rows[0];
        if (livro.arquivado_em) invalido('Restaure o livro antes de movimentá-lo.', 409);
        if (livro.destino === d.destino) invalido('O livro já está nesse destino.', 409);

        const ativos = await cliente.query(`SELECT 1 FROM exemplares
            WHERE id_usuario=$1 AND id_livro=$2 AND data_baixa IS NULL LIMIT 1`, [usuario, id]);
        if (d.destino === 'ceu') {
            const leituras = await cliente.query(`SELECT 1 FROM leituras
                WHERE id_usuario=$1 AND id_livro=$2 LIMIT 1`, [usuario, id]);
            if (leituras.rowCount) invalido('Livros com histórico de leitura não podem retornar ao Céu.', 409);
            if (ativos.rowCount) invalido('Livros com exemplares ativos não podem retornar ao Céu.', 409);
        }
        const precisaExemplar = d.destino === 'estante' && livro.formato === 'fisico' && !ativos.rowCount;
        if (precisaExemplar && !exemplares.length) invalido('Cadastre pelo menos um exemplar físico.');
        if (!precisaExemplar && exemplares.length) invalido('Não é necessário cadastrar exemplares nesta movimentação.');

        await cliente.query(`UPDATE livros SET destino=$1, quero_ler=false, quero_comprar=false
            WHERE id_usuario=$2 AND id_livro=$3`, [d.destino, usuario, id]);
        for (const exemplar of exemplares) {
            await cliente.query(`INSERT INTO exemplares (id_usuario, id_livro, codigo, nota)
                VALUES ($1,$2,$3,$4)`, [usuario, id, randomUUID(), exemplar.nota]);
        }
        await cliente.query('COMMIT');
        res.json({ mensagem: 'Livro movimentado com sucesso.', id_livro: id, destino: d.destino });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente = null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        if (['23505','23503','23514','P0001'].includes(erro.code)) return res.status(409).json({ mensagem: 'Movimentação incompatível com as regras do banco.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
// As operações de exemplares usam a mesma conexão até o COMMIT.
async function bloquearLivroFisico(cliente, usuario, id) {
    const { rows } = await cliente.query(`SELECT formato, destino, arquivado_em
        FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE`, [usuario, id]);
    if (!rows.length) invalido('Livro não encontrado.', 404);
    const livro = rows[0];
    if (livro.formato !== 'fisico' || livro.destino !== 'estante' || livro.arquivado_em) {
        invalido('A operação exige um livro físico ativo da Estante.', 409);
    }
}

async function adicionarExemplar(req, res, next) {
    let cliente;
    try {
        const id = req.params.id, usuario = req.session.id_usuario;
        if (!idValido(id) || !objeto(req.body)) invalido('Dados inválidos.');
        const nota = texto(req.body.nota, 'Anotação');
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        await bloquearLivroFisico(cliente, usuario, id);
        const { rows } = await cliente.query(`INSERT INTO exemplares
            (id_usuario, id_livro, codigo, nota) VALUES ($1,$2,$3,$4)
            RETURNING id_exemplar, codigo, nota`, [usuario, id, randomUUID(), nota]);
        await cliente.query('COMMIT');
        res.status(201).json({ mensagem: 'Exemplar cadastrado.', ...rows[0] });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente = null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        if (['23505','23503','23514','P0001','40P01'].includes(erro.code)) return res.status(409).json({ mensagem: 'Não foi possível adicionar o exemplar. Atualize a ficha e tente novamente.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}

async function baixarExemplar(req, res, next) {
    let cliente;
    try {
        const { id, idExemplar } = req.params, usuario = req.session.id_usuario;
        const d = req.body;
        if (!idValido(id) || !idValido(idExemplar) || !objeto(d)) invalido('Dados inválidos.');
        if (typeof d.data_baixa !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.data_baixa) || d.data_baixa.startsWith('0000')) invalido('Informe uma data válida.');
        const data = new Date(d.data_baixa + 'T00:00:00Z');
        if (Number.isNaN(data.getTime()) || data.toISOString().slice(0,10) !== d.data_baixa) invalido('Informe uma data válida.');
        if (!['doacao','venda','perda','dano','outro'].includes(d.motivo_baixa)) invalido('Motivo de baixa inválido.');
        const nota = texto(d.nota_baixa, 'Anotação da baixa');
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        await bloquearLivroFisico(cliente, usuario, id);
        const exemplar = await cliente.query(`SELECT data_baixa FROM exemplares
            WHERE id_usuario=$1 AND id_livro=$2 AND id_exemplar=$3 FOR UPDATE`, [usuario,id,idExemplar]);
        if (!exemplar.rowCount) invalido('Exemplar não encontrado.',404);
        if (exemplar.rows[0].data_baixa) invalido('Este exemplar já recebeu baixa.',409);
        const ativos = await cliente.query('SELECT count(*)::int AS n FROM exemplares WHERE id_usuario=$1 AND id_livro=$2 AND data_baixa IS NULL',[usuario,id]);
        if (ativos.rows[0].n===1) {
            const aberta = await cliente.query(`SELECT 1 FROM sessoes_leitura s JOIN leituras r USING(id_usuario,id_leitura)
            WHERE r.id_usuario=$1 AND r.id_livro=$2 AND s.estado<>'finalizada' LIMIT 1`, [usuario,id]);
        if (aberta.rowCount) invalido('Finalize a sessão de leitura antes de arquivar o livro.',409);
        }
        const futura = await cliente.query('SELECT $1::date > CURRENT_DATE AS futura',[d.data_baixa]);
        if (futura.rows[0].futura) invalido('A data da baixa não pode ser futura.');
        const emprestimo = await cliente.query(`SELECT 1 FROM emprestimos
            WHERE id_usuario=$1 AND id_exemplar=$2 AND cancelado_em IS NULL
            AND (data_devolucao IS NULL OR data_devolucao > $3::date) LIMIT 1`, [usuario,idExemplar,d.data_baixa]);
        if (emprestimo.rowCount) invalido('Há empréstimo aberto ou devolução posterior à data da baixa.',409);
        await cliente.query(`UPDATE exemplares SET data_baixa=$1, motivo_baixa=$2, nota_baixa=$3
            WHERE id_usuario=$4 AND id_livro=$5 AND id_exemplar=$6`, [d.data_baixa,d.motivo_baixa,nota,usuario,id,idExemplar]);
        // O trigger exemplar_baixa arquiva o livro quando não resta exemplar ativo.
        const { rows } = await cliente.query(`SELECT arquivado_em, motivo_arquivamento FROM livros
            WHERE id_usuario=$1 AND id_livro=$2`, [usuario,id]);
        await cliente.query('COMMIT');
        res.json({ mensagem: rows[0].arquivado_em ? 'Exemplar baixado. Livro arquivado automaticamente.' : 'Exemplar baixado.', id_exemplar:idExemplar, ...rows[0] });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente = null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem: erro.message });
        if (['23505','23503','23514','P0001','40P01'].includes(erro.code)) return res.status(409).json({ mensagem: 'Baixa incompatível com as regras do banco. Atualize a ficha e confira os empréstimos.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
// Altera somente a anotação de um exemplar ativo.
async function editarExemplar(req, res, next) {
    let cliente;
    try {
        const { id, idExemplar } = req.params;
        const usuario = req.session.id_usuario;
        if (!idValido(id) || !idValido(idExemplar) || !objeto(req.body) || !Object.hasOwn(req.body, 'nota')) invalido('Dados inválidos.');
        const nota = texto(req.body.nota, 'Anotação');
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        await bloquearLivroFisico(cliente, usuario, id);
        const { rows } = await cliente.query(`SELECT data_baixa FROM exemplares
            WHERE id_usuario=$1 AND id_livro=$2 AND id_exemplar=$3 FOR UPDATE`, [usuario,id,idExemplar]);
        if (!rows.length) invalido('Exemplar não encontrado.',404);
        if (rows[0].data_baixa) invalido('A anotação de um exemplar baixado é preservada.',409);
        await cliente.query(`UPDATE exemplares SET nota=$1
            WHERE id_usuario=$2 AND id_livro=$3 AND id_exemplar=$4`, [nota,usuario,id,idExemplar]);
        await cliente.query('COMMIT');
        res.json({ mensagem:'Anotação atualizada.', id_exemplar:idExemplar, nota });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente=null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem:erro.message });
        if (['23505','23503','23514','P0001','40P01'].includes(erro.code)) return res.status(409).json({ mensagem:'Não foi possível editar o exemplar. Atualize a ficha.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}

async function arquivar(req, res, next) {
    let cliente;
    try {
        const id = req.params.id, usuario = req.session.id_usuario;
        if (!idValido(id) || !objeto(req.body)) invalido('Dados inválidos.');
        const motivo = texto(req.body.motivo_arquivamento, 'o motivo do arquivamento', true);
        if (motivo === 'sem_exemplares_ativos') invalido('Este motivo é reservado ao arquivamento automático.');
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        const { rows } = await cliente.query(`SELECT arquivado_em FROM livros
            WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE`, [usuario,id]);
        if (!rows.length) invalido('Livro não encontrado.',404);
        if (rows[0].arquivado_em) invalido('O livro já está arquivado.',409);
        const aberta = await cliente.query(`SELECT 1 FROM sessoes_leitura s JOIN leituras r USING(id_usuario,id_leitura)
            WHERE r.id_usuario=$1 AND r.id_livro=$2 AND s.estado<>'finalizada' LIMIT 1`, [usuario,id]);
        if (aberta.rowCount) invalido('Finalize a sessão de leitura antes de arquivar o livro.',409);
        const abertos = await cliente.query(`SELECT 1 FROM emprestimos ep
            JOIN exemplares e ON e.id_exemplar=ep.id_exemplar AND e.id_usuario=ep.id_usuario
            WHERE e.id_usuario=$1 AND e.id_livro=$2 AND ep.data_devolucao IS NULL
            AND ep.cancelado_em IS NULL LIMIT 1`, [usuario,id]);
        if (abertos.rowCount) invalido('Registre a devolução dos empréstimos abertos antes de arquivar.',409);
        const resultado = await cliente.query(`UPDATE livros SET arquivado_em=now(), motivo_arquivamento=$1
            WHERE id_usuario=$2 AND id_livro=$3 RETURNING arquivado_em, motivo_arquivamento, destino`, [motivo,usuario,id]);
        await cliente.query('COMMIT');
        res.json({ mensagem:'Livro arquivado.', id_livro:id, ...resultado.rows[0] });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente=null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem:erro.message });
        if (['23505','23503','23514','P0001','40P01'].includes(erro.code)) return res.status(409).json({ mensagem:'Não foi possível arquivar. Atualize a ficha.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}

async function restaurar(req, res, next) {
    let cliente;
    try {
        const id = req.params.id, usuario = req.session.id_usuario;
        const d = req.body;
        if (!idValido(id) || !objeto(d) || !Array.isArray(d.exemplares)) invalido('Dados inválidos.');
        const exemplares = d.exemplares.map(e => {
            if (!objeto(e)) invalido('Exemplar inválido.');
            return { nota:texto(e.nota,'Anotação') };
        });
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        const { rows } = await cliente.query(`SELECT formato,destino,arquivado_em FROM livros
            WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE`, [usuario,id]);
        if (!rows.length) invalido('Livro não encontrado.',404);
        const livro = rows[0];
        if (!livro.arquivado_em) invalido('O livro não está arquivado.',409);
        const ativos = await cliente.query(`SELECT 1 FROM exemplares
            WHERE id_usuario=$1 AND id_livro=$2 AND data_baixa IS NULL LIMIT 1`, [usuario,id]);
        const precisa = livro.formato==='fisico' && livro.destino==='estante' && !ativos.rowCount;
        if (precisa && !exemplares.length) invalido('Cadastre pelo menos um novo exemplar.');
        if (!precisa && exemplares.length) invalido('Não é necessário cadastrar exemplares nesta restauração.');
        for (const e of exemplares) {
            await cliente.query(`INSERT INTO exemplares (id_usuario,id_livro,codigo,nota)
                VALUES ($1,$2,$3,$4)`, [usuario,id,randomUUID(),e.nota]);
        }
        await cliente.query(`UPDATE livros SET arquivado_em=NULL, motivo_arquivamento=NULL
            WHERE id_usuario=$1 AND id_livro=$2`, [usuario,id]);
        await cliente.query('COMMIT');
        res.json({ mensagem:'Livro restaurado.', id_livro:id, destino:livro.destino });
    } catch (erro) {
        if (cliente) {
            try { await cliente.query('ROLLBACK'); }
            catch (falha) { cliente.release(falha); cliente=null; }
        }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({ mensagem:erro.message });
        if (['23505','23503','23514','P0001','40P01'].includes(erro.code)) return res.status(409).json({ mensagem:'Não foi possível restaurar. Atualize a ficha.' });
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
// ETAPA 9.1 — ciclos e progresso manual de leitura.
function dataLeitura(valor, hoje, campo) {
    if (valor == null || valor === '') return null;
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor < '0001-01-01') invalido(`${campo} inválida.`);
    const d = new Date(valor + 'T00:00:00Z');
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10) !== valor || valor > hoje) invalido(`${campo} inválida ou futura.`);
    return valor;
}
function conclusaoLeitura(d, hoje, inicio) {
    const data = dataLeitura(d.data_conclusao, hoje, 'Data de conclusão');
    const ano = inteiro(d.ano_conclusao, 'Ano de conclusão');
    if (ano && (ano > Number(hoje.slice(0,4)) || (inicio && ano < Number(inicio.slice(0,4))))) invalido('Ano de conclusão incompatível.');
    if (data && inicio && data < inicio) invalido('A conclusão não pode anteceder o início.');
    if (data && ano && Number(data.slice(0,4)) !== ano) invalido('Data e ano de conclusão incompatíveis.');
    return [data, data ? Number(data.slice(0,4)) : ano];
}
async function transacaoLeitura(req, res, next, operacao) {
    let cliente;
    try {
        const id = req.params.id, usuario = req.session.id_usuario;
        if (!idValido(id) || !objeto(req.body)) invalido('Dados inválidos.');
        cliente = await pool.connect();
        await cliente.query('BEGIN');
        const { rows } = await cliente.query(`SELECT *, (now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS hoje FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE`, [usuario,id]);
        if (!rows.length) invalido('Livro não encontrado.',404);
        const livro = rows[0];
        if (livro.arquivado_em || livro.destino !== 'estante') invalido('Somente livros ativos da Estante permitem alterações de leitura.',409);
        const resultado = await operacao(cliente, usuario, id, livro, req.body);
        await cliente.query('COMMIT');
        res.status(resultado.status || 200).json(resultado.dados);
    } catch (erro) {
        if (cliente) { try { await cliente.query('ROLLBACK'); } catch (falha) { cliente.release(falha); cliente=null; } }
        if (erro.statusValidacao) return res.status(erro.statusValidacao).json({mensagem:erro.message});
        if (['23505','23514','23503','40P01'].includes(erro.code)) return res.status(409).json({mensagem:'Conflito ao salvar a leitura. Atualize a ficha.'});
        next(erro);
    } finally { if (cliente) cliente.release(); }
}
async function iniciarLeitura(req,res,next) {
    return transacaoLeitura(req,res,next,async (c,u,id,l,d)=>{
        if (!['iniciar','ja_lido'].includes(d.tipo)) invalido('Tipo de leitura inválido.');
        const anterior = (await c.query('SELECT numero,status FROM leituras WHERE id_usuario=$1 AND id_livro=$2 ORDER BY numero DESC LIMIT 1',[u,id])).rows[0];
        if (anterior && anterior.status !== 'concluida') invalido('Conclua o ciclo atual antes de iniciar outro.',409);
        if (anterior && d.confirmar_releitura !== true) invalido('Confirme a criação de um novo ciclo.');
        const historica = d.tipo === 'ja_lido';
        const inicio = dataLeitura(d.data_inicio,l.hoje,'Data de início') || (historica ? null : l.hoje);
        const [fim,ano] = historica ? conclusaoLeitura(d,l.hoje,inicio) : [null,null];
        const {rows} = await c.query(`INSERT INTO leituras(id_usuario,id_livro,numero,status,maior_pagina,data_inicio,data_conclusao,ano_conclusao)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id_leitura::text,numero,status`,[u,id,(anterior?.numero||0)+1,historica?'concluida':'em_andamento',historica?(l.total_paginas||0):0,inicio,fim,ano]);
        return {status:201,dados:{mensagem:historica?'Leitura anterior registrada sem criar páginas ou sessões.':'Leitura iniciada.',...rows[0]}};
    });
}
async function alterarLeitura(req,res,next) {
    return transacaoLeitura(req,res,next,async (c,u,id,l,d)=>{
        const leituraId=req.params.idLeitura;
        if (!idValido(leituraId)) invalido('ID de leitura inválido.');
        const {rows}=await c.query(`SELECT *,data_inicio::text AS inicio FROM leituras WHERE id_usuario=$1 AND id_livro=$2 AND id_leitura=$3 FOR UPDATE`,[u,id,leituraId]);
        if (!rows.length) invalido('Leitura não encontrada.',404);
        const r=rows[0];
        if (d.acao==='avaliar') {
            if (r.status!=='concluida') invalido('Conclua a leitura antes de avaliar.',409);
            const nota=d.avaliacao;
            if (nota!=null && (typeof nota!=='number'||!Number.isFinite(nota)||nota<0.5||nota>5||!Number.isInteger(nota*2))) invalido('Avaliação deve ser de 0,5 a 5, em meios pontos.');
            await c.query('UPDATE leituras SET avaliacao=$1,resenha=$2 WHERE id_usuario=$3 AND id_leitura=$4',[nota??null,texto(d.resenha,'Resenha'),u,leituraId]);
            return {dados:{mensagem:'Avaliação e resenha salvas.'}};
        }
        const atual=(await c.query('SELECT id_leitura::text FROM leituras WHERE id_usuario=$1 AND id_livro=$2 ORDER BY numero DESC LIMIT 1',[u,id])).rows[0];
        if (atual.id_leitura!==leituraId) invalido('Apenas o ciclo mais recente pode mudar de estado ou progresso.',409);
        const sessao=await c.query("SELECT 1 FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado<>'finalizada' LIMIT 1",[u,leituraId]);
        if (sessao.rowCount) invalido('Finalize a sessão aberta antes de alterar esta leitura.',409);
        let estado=r.status, pagina=r.maior_pagina, fim=null, ano=null, mensagem;
        if (d.acao==='pausar' && estado==='em_andamento') { estado='pausada'; mensagem='Leitura pausada.'; }
        else if (d.acao==='retomar' && estado==='pausada') { estado='em_andamento'; mensagem='Leitura retomada.'; }
        else if (d.acao==='reabrir' && estado==='concluida' && d.confirmar===true) { estado='em_andamento'; mensagem='Leitura reaberta. Progresso preservado.'; }
        else if (d.acao==='concluir' && estado!=='concluida') {
            [fim,ano]=conclusaoLeitura(d,l.hoje,r.inicio);
            if (!fim && !ano) {fim=l.hoje;ano=Number(fim.slice(0,4));}
            const ultima=(await c.query('SELECT max(data)::text AS dia FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2',[u,leituraId])).rows[0].dia;
            if (ultima && ((fim && fim<ultima)||(!fim&&ano<Number(ultima.slice(0,4))))) invalido('Conclusão anterior ao último registro de páginas.');
            estado='concluida'; mensagem='Leitura concluída sem acrescentar páginas não registradas.';
        } else if (d.acao==='progresso' && estado==='em_andamento') {
            pagina=inteiro(d.pagina_final,'Página final');
            if (!pagina || pagina<=r.maior_pagina || (l.total_paginas && pagina>l.total_paginas)) invalido('Informe uma página maior que o progresso atual e dentro do total do livro.');
            const dia=dataLeitura(d.data,l.hoje,'Data do registro')||l.hoje;
            if (r.inicio && dia<r.inicio) invalido('Registro anterior ao início da leitura.');
            await c.query(`INSERT INTO registros_paginas(id_usuario,id_leitura,data,quantidade,origem,pagina_inicial,pagina_final) VALUES($1,$2,$3,$4,'manual',$5,$6)`,[u,leituraId,dia,pagina-r.maior_pagina,r.maior_pagina,pagina]);
            mensagem='Progresso registrado.';
            if (l.total_paginas && pagina===l.total_paginas) {
                estado='concluida';
                fim=(await c.query('SELECT max(data)::text AS dia FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2',[u,leituraId])).rows[0].dia;
                ano=Number(fim.slice(0,4)); mensagem='Progresso registrado. Leitura concluída!';
            }
        } else invalido('Ação incompatível com o estado da leitura.',409);
        await c.query('UPDATE leituras SET status=$1,maior_pagina=$2,data_conclusao=$3,ano_conclusao=$4 WHERE id_usuario=$5 AND id_leitura=$6',[estado,pagina,fim,ano,u,leituraId]);
        return {dados:{mensagem,status:estado,maior_pagina:pagina}};
    });
}

module.exports = { cadastrar, listar, exibirCapa, buscarPorId, editar, mover, adicionarExemplar, baixarExemplar, editarExemplar, arquivar, restaurar, iniciarLeitura, alterarLeitura };
