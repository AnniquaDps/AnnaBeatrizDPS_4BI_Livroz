import { exigir, id, inteiro, texto, data, hoje, um, linhas, campos } from '../utils/http.js';
import { leitura, distribuicao, gravarPaginas, atualizarProgresso, maxHistorico } from './leitura.js';
const fuso = 'America/Sao_Paulo';
const formatoDia = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit'
});
export const diaLocal = v => formatoDia.format(new Date(v));
const diferencaDias = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
const deslocarDia = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export async function sessao(c, u, i) {
    return um(c, 'SELECT * FROM sessoes_leitura WHERE id_usuario=$1 AND id_sessao=$2 FOR UPDATE', [u, id(i)]);
}
export async function detalheSessao(c, u, i) {
    const s = await um(c, `SELECT s.*, (s.duracao_segundos+coalesce((SELECT greatest(0,floor(extract(epoch FROM clock_timestamp()-g.inicio)))::bigint FROM segmentos_sessao g WHERE g.id_sessao=s.id_sessao AND g.fim IS NULL),0))::text AS segundos_atuais FROM sessoes_leitura s WHERE s.id_usuario=$1 AND s.id_sessao=$2`, [u, id(i)]);
    const limite = Number(process.env.SESSAO_LONGA_SEGUNDOS || 14400);
    return {
        ...s,
        aviso_sessao_longa: s.estado !== 'finalizada' && Number(s.segundos_atuais) >= limite,
        segmentos: await linhas(c, 'SELECT * FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2 ORDER BY inicio', [u, s.id_sessao]),
        rascunho: (await linhas(c, 'SELECT * FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]))[0] ?? null
    };
}
export async function fecharSegmento(c, u, s) {
    await um(c, 'UPDATE segmentos_sessao SET fim=greatest(inicio,clock_timestamp()) WHERE id_usuario=$1 AND id_sessao=$2 AND fim IS NULL RETURNING id_segmento', [u, s]);
    await c.query(`UPDATE sessoes_leitura SET duracao_segundos=(SELECT coalesce(floor(sum(extract(epoch FROM fim-inicio))),0)::bigint FROM segmentos_sessao WHERE id_sessao=$2) WHERE id_usuario=$1 AND id_sessao=$2`, [u, s]);
}
export async function iniciar(c, u, t, b) {
    exigir(t.atual && t.status === 'em_andamento' && t.destino === 'estante' && !t.arquivado_em, 'A leitura deve estar em andamento');
    const p = inteiro(b.pagina_inicial ?? t.maior_pagina, 0, t.total_paginas);
    const s = await um(c, "INSERT INTO sessoes_leitura(id_usuario,id_leitura,estado,inicio,pagina_inicial,progresso_anterior) VALUES($1,$2,'ativa',clock_timestamp(),$3,$4) RETURNING *", [u, t.id_leitura, p, t.maior_pagina]);
    // Reutiliza o instante do banco sem conversão para milissegundos no Node.
    await c.query('INSERT INTO segmentos_sessao(id_usuario,id_sessao,inicio) SELECT id_usuario,id_sessao,inicio FROM sessoes_leitura WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    return detalheSessao(c, u, s.id_sessao);
}
export async function transicao(c, u, s, acao) {
    if (acao === 'pausar') {
        exigir(s.estado === 'ativa', 'Sessão não está ativa');
        await fecharSegmento(c, u, s.id_sessao);
        await c.query("UPDATE sessoes_leitura SET estado='pausada' WHERE id_usuario=$1 AND id_sessao=$2", [u, s.id_sessao]);
    }
    else if (acao === 'retomar') {
        exigir(s.estado === 'pausada', 'Sessão não está pausada');
        await c.query('INSERT INTO segmentos_sessao(id_usuario,id_sessao,inicio) VALUES($1,$2,clock_timestamp())', [u, s.id_sessao]);
        await c.query("UPDATE sessoes_leitura SET estado='ativa' WHERE id_usuario=$1 AND id_sessao=$2", [u, s.id_sessao]);
    }
    else {
        exigir(acao === 'congelar', 'Ação inválida');
        if (s.estado === 'finalizando')
            return detalheSessao(c, u, s.id_sessao);
        exigir(['ativa', 'pausada'].includes(s.estado), 'Sessão já finalizada');
        if (s.estado === 'ativa')
            await fecharSegmento(c, u, s.id_sessao);
        await c.query("UPDATE sessoes_leitura SET estado='finalizando',fim=greatest(inicio,clock_timestamp()) WHERE id_usuario=$1 AND id_sessao=$2", [u, s.id_sessao]);
        await c.query('INSERT INTO rascunhos_finalizacao_sessao(id_usuario,id_sessao,payload) VALUES($1,$2,$3)', [u, s.id_sessao, { pagina_inicial: s.pagina_inicial, pagina_final: s.pagina_inicial, nota: null, data: diaLocal(s.inicio) }]);
    }
    return detalheSessao(c, u, s.id_sessao);
}
async function rascunhoBloqueado(c, u, s, b) {
    exigir(s.estado === 'finalizando', 'Congele o cronômetro antes de salvar');
    const r = await um(c, 'SELECT * FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2 FOR UPDATE', [u, s.id_sessao]);
    exigir(String(b.versao) === r.versao, 'Rascunho alterado em outra aba', 409);
    const patch = b.payload ?? {};
    campos(patch, ['pagina_inicial', 'pagina_final', 'nota', 'data', 'distribuicao']);
    return { r, p: { ...r.payload, ...patch } };
}
export async function salvarFinalizacao(c, u, s, b) {
    const { p } = await rascunhoBloqueado(c, u, s, b);
    const t = await leitura(c, u, s.id_leitura);
    // Campos temporariamente vazios podem ser recuperados; finalizar exige valores válidos.
    for (const k of ['pagina_inicial', 'pagina_final'])
        if (p[k] !== null && p[k] !== '')
            inteiro(p[k], 0, t.total_paginas);
    texto(p.nota);
    if (p.data != null && p.data !== '')
        data(p.data);
    if (p.distribuicao !== undefined)
        exigir(Array.isArray(p.distribuicao) && p.distribuicao.length <= 3660, 'Distribuição inválida');
    return um(c, 'UPDATE rascunhos_finalizacao_sessao SET payload=$3,versao=versao+1 WHERE id_usuario=$1 AND id_sessao=$2 RETURNING *', [u, s.id_sessao, p]);
}
function validarDatasSessao(dist, inicio, fim) {
    const a = diaLocal(inicio), z = diaLocal(fim);
    exigir(dist.every(x => x.data >= a && x.data <= z), 'Datas das páginas devem pertencer ao intervalo da sessão; corrija a data da sessão para transferi-las');
}
export async function finalizar(c, u, s, b) {
    if (s.estado === 'finalizada')
        return detalheSessao(c, u, s.id_sessao);
    const { p } = await rascunhoBloqueado(c, u, s, b);
    const t = await leitura(c, u, s.id_leitura);
    const a = inteiro(p.pagina_inicial, 0, t.total_paginas), f = inteiro(p.pagina_final, 0, t.total_paginas);
    const base = Math.max(a, s.progresso_anterior), n = Math.max(0, f - base);
    const dia = data(p.data ?? diaLocal(s.inicio));
    const dist = distribuicao(p.distribuicao, n, dia);
    validarDatasSessao(dist, s.inicio, s.fim);
    await c.query("UPDATE sessoes_leitura SET estado='finalizada',pagina_inicial=$3,pagina_final=$4,nota=$5 WHERE id_usuario=$1 AND id_sessao=$2", [u, s.id_sessao, a, f, texto(p.nota)]);
    if (n)
        await gravarPaginas(c, u, t.id_leitura, s.id_sessao, 'sessao', base, f, dist);
    await atualizarProgresso(c, u, t, Math.max(t.maior_pagina, f), { data_conclusao: dist.at(-1)?.data ?? diaLocal(s.fim) });
    await c.query('DELETE FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    return detalheSessao(c, u, s.id_sessao);
}
export async function excluirSessao(c, u, s, manter = true) {
    exigir(s.estado === 'finalizada', 'Finalize a sessão antes de excluir');
    if (manter)
        await c.query('UPDATE registros_paginas SET id_sessao=NULL,atualizado_em=now() WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    else
        await c.query('DELETE FROM registros_paginas WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    await c.query('DELETE FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    await c.query('DELETE FROM sessoes_leitura WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
    return { id_sessao: s.id_sessao };
}
function instante(v) {
    exigir(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && /(Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v)) && Date.parse(v) <= Date.now(), 'Instante inválido ou futuro');
    return new Date(v);
}
// Ajusta apenas o tempo ativo, preservando o intervalo de cada pausa.
export function ajustarDuracao(segmentos, duracao) {
    inteiro(duracao);
    exigir(segmentos.length > 0, 'Sessão sem segmentos');
    const total = segmentos.reduce((n, g) => n + (g.fim - g.inicio), 0);
    let cursor = +segmentos[0].inicio, restante = duracao * 1000;
    return segmentos.map((g, i) => {
        if (i)
            cursor += Math.max(0, g.inicio - segmentos[i - 1].fim);
        const n = i === segmentos.length - 1 ? restante : total === 0 ? 0 : Math.floor((g.fim - g.inicio) / total * duracao * 1000);
        const inicio = new Date(cursor), fim = new Date(cursor + n);
        cursor += n;
        restante -= n;
        return { inicio, fim };
    });
}
async function deslocarSegmentos(c, segmentos, delta) {
    const novos = [];
    for (const g of segmentos) {
        novos.push(await um(c, `SELECT (($1::timestamptz AT TIME ZONE 'America/Sao_Paulo')+$3::integer*interval '1 day') AT TIME ZONE 'America/Sao_Paulo' AS inicio, (($2::timestamptz AT TIME ZONE 'America/Sao_Paulo')+$3::integer*interval '1 day') AT TIME ZONE 'America/Sao_Paulo' AS fim`, [g.inicio, g.fim, delta]));
    }
    return novos;
}
export async function editarSessao(c, u, s, b) {
    exigir(s.estado === 'finalizada', 'Sessão ainda não finalizada');
    const t = await leitura(c, u, s.id_leitura);
    const a = inteiro(b.pagina_inicial ?? s.pagina_inicial, 0, t.total_paginas), f = inteiro(b.pagina_final ?? s.pagina_final, 0, t.total_paginas);
    const seg = await linhas(c, 'SELECT * FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2 ORDER BY inicio', [u, s.id_sessao]);
    const antigos = await linhas(c, 'SELECT * FROM registros_paginas WHERE id_usuario=$1 AND id_sessao=$2 ORDER BY data,id_registro', [u, s.id_sessao]);
    let novos = seg.map(g => ({ inicio: new Date(g.inicio), fim: new Date(g.fim) }));
    exigir(novos.length > 0, 'Sessão sem segmentos');
    exigir(b.segmentos === undefined || b.duracao_segundos === undefined, 'Informe duração ou segmentos, não ambos');
    let mudouTempo = false;
    if (b.segmentos !== undefined) {
        exigir(Array.isArray(b.segmentos) && b.segmentos.length > 0 && b.segmentos.length <= 1000, 'Segmentos inválidos');
        novos = b.segmentos.map(g => ({ inicio: instante(g.inicio), fim: instante(g.fim) })).sort((x, y) => x.inicio - y.inicio);
        mudouTempo = true;
    }
    else if (b.duracao_segundos !== undefined) {
        novos = ajustarDuracao(novos, b.duracao_segundos);
        mudouTempo = true;
    }
    // Alteração de data pelo histórico de páginas também move a sessão inteira.
    if (b.data !== undefined && b.segmentos === undefined) {
        const delta = diferencaDias(data(b.data), antigos[0]?.data ?? diaLocal(s.inicio));
        if (delta) {
            novos = await deslocarSegmentos(c, novos, delta);
            mudouTempo = true;
        }
    }
    else if (b.distribuicao?.length && b.segmentos === undefined && b.data === undefined) {
        const primeiro = b.distribuicao.map(x => data(x.data)).sort()[0];
        const delta = diferencaDias(primeiro, antigos[0]?.data ?? diaLocal(s.inicio));
        if (delta) {
            novos = await deslocarSegmentos(c, novos, delta);
            mudouTempo = true;
        }
    }
    for (let i = 0; i < novos.length; i++)
        exigir(novos[i].fim >= novos[i].inicio && novos[i].fim <= new Date() && (!i || novos[i].inicio >= novos[i - 1].fim), 'Intervalos inválidos ou futuros');
    const inicio = mudouTempo ? novos[0].inicio : s.inicio, fim = mudouTempo ? novos.at(-1).fim : s.fim;
    const delta = diferencaDias(diaLocal(inicio), diaLocal(s.inicio));
    const mudouPag = a !== s.pagina_inicial || f !== s.pagina_final || b.distribuicao !== undefined || b.data !== undefined || delta !== 0;
    if (mudouPag) {
        const base = Math.max(a, s.progresso_anterior), n = Math.max(0, f - base);
        const totalAntigo = antigos.reduce((v, x) => v + x.quantidade, 0);
        let proposta = b.distribuicao;
        if (proposta === undefined && totalAntigo === n && antigos.length) {
            const deslocamento = b.data === undefined ? delta : diferencaDias(data(b.data), antigos[0].data);
            proposta = antigos.map(x => ({ data: deslocarDia(x.data, deslocamento), quantidade: x.quantidade }));
        }
        const dist = distribuicao(proposta, n, b.data ?? diaLocal(inicio));
        validarDatasSessao(dist, inicio, fim);
        await c.query('DELETE FROM registros_paginas WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
        if (n)
            await gravarPaginas(c, u, t.id_leitura, s.id_sessao, 'sessao', base, f, dist, antigos[0]?.grupo);
    }
    else {
        validarDatasSessao(antigos, inicio, fim);
    }
    if (mudouTempo) {
        await c.query('DELETE FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao]);
        for (const g of novos)
            await c.query('INSERT INTO segmentos_sessao(id_usuario,id_sessao,inicio,fim) VALUES($1,$2,$3,$4)', [u, s.id_sessao, g.inicio, g.fim]);
    }
    const dur = mudouTempo ? Math.floor(novos.reduce((n, g) => n + (g.fim - g.inicio), 0) / 1000) : s.duracao_segundos;
    if (mudouTempo) {
        await c.query('UPDATE sessoes_leitura SET pagina_inicial=$3,pagina_final=$4,nota=$5,inicio=$6,fim=$7,duracao_segundos=$8 WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao, a, f, b.nota === undefined ? s.nota : texto(b.nota), inicio, fim, dur]);
    }
    else {
        await c.query('UPDATE sessoes_leitura SET pagina_inicial=$3,pagina_final=$4,nota=$5 WHERE id_usuario=$1 AND id_sessao=$2', [u, s.id_sessao, a, f, b.nota === undefined ? s.nota : texto(b.nota)]);
    }
    if (mudouPag) {
        const max = await maxHistorico(c, u, t.id_leitura);
        const p = s.pagina_final === t.maior_pagina && f < s.pagina_final ? Math.max(max, f) : Math.max(t.maior_pagina, f);
        await atualizarProgresso(c, u, t, p, b);
    }
    return detalheSessao(c, u, s.id_sessao);
}
