const { pool } = require('../db.js');

const periodos = ['hoje', 'semana', 'mes', 'ano', 'todos'];

async function resumo(req, res, next) {
    const periodo = req.query.periodo ?? 'todos';
    if (!periodos.includes(periodo)) {
        return res.status(400).json({ mensagem: 'Período inválido.' });
    }

    try {
        // Uma consulta: todos os indicadores usam o mesmo retrato do banco.
        const { rows } = await pool.query(`
            WITH calendario AS (
                SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje
            ), limites AS (
                SELECT hoje,
                    CASE $2::text
                        WHEN 'hoje' THEN hoje
                        WHEN 'semana' THEN date_trunc('week', hoje::timestamp)::date
                        WHEN 'mes' THEN date_trunc('month', hoje::timestamp)::date
                        WHEN 'ano' THEN date_trunc('year', hoje::timestamp)::date
                    END AS inicio,
                    CASE $2::text
                        WHEN 'hoje' THEN hoje + 1
                        WHEN 'semana' THEN (date_trunc('week', hoje::timestamp) + interval '1 week')::date
                        WHEN 'mes' THEN (date_trunc('month', hoje::timestamp) + interval '1 month')::date
                        WHEN 'ano' THEN (date_trunc('year', hoje::timestamp) + interval '1 year')::date
                    END AS fim_exclusivo
                FROM calendario
            ), paginas AS (
                SELECT data, sum(quantidade) AS quantidade
                FROM registros_paginas
                WHERE id_usuario = $1
                GROUP BY data
            ), tempos AS (
                SELECT data, id_sessao, segundos
                FROM v_tempo_diario
                WHERE id_usuario = $1 AND segundos > 0
            ), dias AS (
                SELECT data FROM paginas
                UNION
                SELECT data FROM tempos
            ), dias_validos AS (
                SELECT data FROM dias CROSS JOIN limites WHERE data <= hoje
            ), sequencias AS (
                SELECT data, data - (row_number() OVER (ORDER BY data))::int AS grupo
                FROM dias_validos
            ), blocos AS (
                SELECT count(*) AS dias, max(data) AS ultimo_dia
                FROM sequencias GROUP BY grupo
            ), concluidas AS (
                SELECT r.id_livro, r.numero
                FROM leituras r CROSS JOIN limites l
                WHERE r.id_usuario = $1 AND r.status = 'concluida'
                AND (
                    $2 = 'todos'
                    OR (r.data_conclusao >= l.inicio
                        AND r.data_conclusao < l.fim_exclusivo
                        AND r.data_conclusao <= l.hoje)
                    OR (r.data_conclusao IS NULL AND r.ano_conclusao IS NOT NULL
                        AND $2 = 'ano'
                        AND r.ano_conclusao = extract(year FROM l.hoje))
                )
            )
            SELECT l.hoje::text AS hoje, l.inicio::text AS inicio,
                (l.fim_exclusivo - 1)::text AS fim,
                (SELECT count(DISTINCT id_livro) FROM concluidas) AS livros_concluidos,
                (SELECT count(*) FROM concluidas) AS leituras_concluidas,
                (SELECT count(*) FROM concluidas WHERE numero > 1) AS releituras_concluidas,
                (SELECT coalesce(sum(quantidade), 0) FROM paginas
                    WHERE data <= l.hoje AND (l.inicio IS NULL OR data >= l.inicio)
                    AND (l.fim_exclusivo IS NULL OR data < l.fim_exclusivo)) AS paginas_lidas,
                (SELECT floor(coalesce(sum(segundos), 0)) FROM tempos
                    WHERE data <= l.hoje AND (l.inicio IS NULL OR data >= l.inicio)
                    AND (l.fim_exclusivo IS NULL OR data < l.fim_exclusivo)) AS segundos_leitura,
                (SELECT count(DISTINCT id_sessao) FROM tempos
                    WHERE data <= l.hoje AND (l.inicio IS NULL OR data >= l.inicio)
                    AND (l.fim_exclusivo IS NULL OR data < l.fim_exclusivo)) AS sessoes,
                (SELECT count(*) FROM dias_validos
                    WHERE (l.inicio IS NULL OR data >= l.inicio)
                    AND (l.fim_exclusivo IS NULL OR data < l.fim_exclusivo)) AS dias_leitura,
                (SELECT coalesce(max(dias), 0) FROM blocos
                    WHERE ultimo_dia >= l.hoje - 1) AS sequencia_atual,
                (SELECT coalesce(max(dias), 0) FROM blocos) AS sequencia_maxima
            FROM limites l
        `, [req.session.id_usuario, periodo]);

        const dados = rows[0];
        // pg devolve bigint e numeric como strings; os contadores da interface são números.
        for (const campo of ['livros_concluidos', 'leituras_concluidas', 'releituras_concluidas',
            'paginas_lidas', 'segundos_leitura', 'sessoes', 'dias_leitura',
            'sequencia_atual', 'sequencia_maxima']) {
            dados[campo] = Number(dados[campo]);
        }
        res.set('Cache-Control', 'no-store');
        res.json({ periodo, ...dados });
    } catch (erro) {
        next(erro);
    }
}

// Evolução e calendário: somente registros reais, sem duplicar páginas ou tempo.
async function evolucao(req, res, next) {
    const periodo = req.query.periodo ?? 'mes';
    const mes = req.query.mes ?? null;
    if (!periodos.includes(periodo) || (mes !== null &&
        (typeof mes !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)))) {
        return res.status(400).json({ mensagem: 'Período ou mês inválido.' });
    }
    try {
        const { rows } = await pool.query(`
            WITH hoje AS (
                SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS data
            ), limites AS (
                SELECT data AS hoje,
                    coalesce(($3::text || '-01')::date, date_trunc('month', data::timestamp)::date) AS mes,
                    CASE $2::text WHEN 'hoje' THEN data
                        WHEN 'semana' THEN date_trunc('week', data::timestamp)::date
                        WHEN 'mes' THEN date_trunc('month', data::timestamp)::date
                        WHEN 'ano' THEN date_trunc('year', data::timestamp)::date END AS inicio
                FROM hoje
            ), atividade AS (
                SELECT data, sum(quantidade)::numeric AS paginas, 0::numeric AS segundos
                FROM registros_paginas WHERE id_usuario = $1 GROUP BY data
                UNION ALL
                SELECT data, 0::numeric, sum(segundos)
                FROM v_tempo_diario WHERE id_usuario = $1 AND segundos > 0 GROUP BY data
            ), diario AS (
                SELECT a.data, sum(paginas) AS paginas, sum(segundos) AS segundos
                FROM atividade a CROSS JOIN limites l
                WHERE a.data <= l.hoje AND (
                    l.inicio IS NULL OR a.data >= l.inicio OR
                    (a.data >= l.mes AND a.data < l.mes + interval '1 month'))
                GROUP BY a.data
            ), serie AS (
                SELECT CASE $2::text WHEN 'ano' THEN to_char(d.data,'YYYY-MM')
                    WHEN 'todos' THEN to_char(d.data,'YYYY') ELSE d.data::text END AS chave,
                    sum(d.paginas) AS paginas, sum(d.segundos) AS segundos
                FROM diario d CROSS JOIN limites l
                WHERE l.inicio IS NULL OR d.data >= l.inicio
                GROUP BY 1
            )
            SELECT l.hoje::text AS hoje, l.inicio::text AS inicio, to_char(l.mes,'YYYY-MM') AS mes,
                coalesce((SELECT json_agg(s ORDER BY chave) FROM serie s), '[]'::json) AS serie,
                coalesce((SELECT json_agg(json_build_object('data', d.data::text,
                    'paginas', d.paginas, 'segundos', d.segundos) ORDER BY d.data)
                    FROM diario d WHERE d.data >= l.mes AND d.data < l.mes + interval '1 month'), '[]'::json) AS calendario
            FROM limites l
        `, [req.session.id_usuario, periodo, mes]);
        const dados = rows[0];
        if (dados.mes > dados.hoje.slice(0, 7)) {
            return res.status(400).json({ mensagem: 'Não é possível consultar meses futuros.' });
        }
        // Preenche períodos sem atividade; no histórico total, mostra anos com registros.
        const mapa = new Map(dados.serie.map(r => [r.chave, r]));
        if (periodo !== 'todos') {
            const inicio = new Date(dados.inicio + 'T00:00:00Z');
            const hoje = new Date(dados.hoje + 'T00:00:00Z');
            for (let dia = inicio; dia <= hoje;) {
                const chave = dia.toISOString().slice(0, periodo === 'ano' ? 7 : 10);
                if (!mapa.has(chave)) mapa.set(chave, { chave, paginas: 0, segundos: 0 });
                if (periodo === 'ano') dia.setUTCMonth(dia.getUTCMonth() + 1);
                else dia.setUTCDate(dia.getUTCDate() + 1);
            }
        }
        dados.serie = [...mapa.values()].sort((a,b) => a.chave.localeCompare(b.chave));
        res.set('Cache-Control', 'no-store');
        res.json({ periodo, ...dados });
    } catch (erro) { next(erro); }
}

// Preferências: edições únicas para rankings e avaliações por ciclo.
async function preferencias(req, res, next) {
    const periodo = req.query.periodo ?? 'todos';
    if (!periodos.includes(periodo)) {
        return res.status(400).json({ mensagem: 'Período inválido.' });
    }
    try {
        const { rows } = await pool.query(`
            WITH calendario AS (
                SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje
            ), limites AS (
                SELECT hoje, CASE $2::text
                    WHEN 'hoje' THEN hoje
                    WHEN 'semana' THEN date_trunc('week', hoje::timestamp)::date
                    WHEN 'mes' THEN date_trunc('month', hoje::timestamp)::date
                    WHEN 'ano' THEN date_trunc('year', hoje::timestamp)::date
                END AS inicio FROM calendario
            ), concluidas AS (
                SELECT r.id_usuario, r.id_livro, r.avaliacao
                FROM leituras r CROSS JOIN limites l
                WHERE r.id_usuario = $1 AND r.status = 'concluida'
                    AND ($2 = 'todos'
                        OR r.data_conclusao BETWEEN l.inicio AND l.hoje
                        OR ($2 = 'ano' AND r.data_conclusao IS NULL
                            AND r.ano_conclusao = extract(year FROM l.hoje)))
            ), edicoes AS (
                SELECT DISTINCT b.id_usuario, b.id_livro, b.id_obra, b.formato
                FROM concluidas c JOIN livros b
                    ON b.id_usuario = c.id_usuario AND b.id_livro = c.id_livro
            ), ranking_autores AS (
                SELECT a.id_autor, a.nome, count(DISTINCT e.id_livro)::int AS livros
                FROM edicoes e JOIN obra_autores oa
                    ON oa.id_usuario = e.id_usuario AND oa.id_obra = e.id_obra
                JOIN autores a ON a.id_usuario = oa.id_usuario AND a.id_autor = oa.id_autor
                GROUP BY a.id_autor, a.nome
            ), ranking_categorias AS (
                SELECT c.id_categoria, c.nome, count(DISTINCT e.id_livro)::int AS livros
                FROM edicoes e JOIN obra_categorias oc
                    ON oc.id_usuario = e.id_usuario AND oc.id_obra = e.id_obra
                JOIN categorias c ON c.id_usuario = oc.id_usuario AND c.id_categoria = oc.id_categoria
                GROUP BY c.id_categoria, c.nome
            ), notas AS (
                SELECT n::numeric / 2 AS nota,
                    (SELECT count(*)::int FROM concluidas c WHERE c.avaliacao = n::numeric / 2) AS quantidade
                FROM generate_series(1, 10) AS serie(n)
            )
            SELECT
                (SELECT count(*)::int FROM edicoes) AS livros_concluidos,
                (SELECT count(*)::int FROM concluidas) AS leituras_concluidas,
                coalesce((SELECT json_agg(a ORDER BY livros DESC, nome, id_autor)
                    FROM ranking_autores a), '[]'::json) AS autores,
                coalesce((SELECT json_agg(c ORDER BY livros DESC, nome, id_categoria)
                    FROM ranking_categorias c), '[]'::json) AS categorias,
                (SELECT count(*)::int FROM edicoes e WHERE NOT EXISTS (
                    SELECT 1 FROM obra_autores oa WHERE oa.id_usuario=e.id_usuario AND oa.id_obra=e.id_obra
                )) AS sem_autor,
                (SELECT count(*)::int FROM edicoes e WHERE NOT EXISTS (
                    SELECT 1 FROM obra_categorias oc WHERE oc.id_usuario=e.id_usuario AND oc.id_obra=e.id_obra
                )) AS sem_categoria,
                (SELECT count(*)::int FROM edicoes WHERE formato='fisico') AS fisicos,
                (SELECT count(*)::int FROM edicoes WHERE formato='virtual') AS virtuais,
                (SELECT round(avg(avaliacao), 2) FROM concluidas) AS media_avaliacoes,
                (SELECT count(avaliacao)::int FROM concluidas) AS avaliadas,
                (SELECT count(*)::int FROM concluidas WHERE avaliacao IS NULL) AS sem_avaliacao,
                (SELECT json_agg(n ORDER BY nota DESC) FROM notas n) AS notas
        `, [req.session.id_usuario, periodo]);
        const dados = rows[0];
        // A média permanece nula quando não há nenhuma avaliação.
        if (dados.media_avaliacoes !== null) dados.media_avaliacoes = Number(dados.media_avaliacoes);
        res.set('Cache-Control', 'no-store');
        res.json({ periodo, ...dados });
    } catch (erro) {
        next(erro);
    }
}

module.exports = { resumo, evolucao, preferencias };
