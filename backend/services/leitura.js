import { randomUUID } from 'node:crypto';
import { exigir, id, inteiro, texto, escolha, data, hoje, confirmacao, um, linhas } from '../utils/http.js';
export const visivel = t => ({ ...t, avaliacao: t.status === 'concluida' ? t.avaliacao : null, resenha: t.status === 'concluida' ? t.resenha : null });
export async function leitura(c, u, i) { return um(c, `SELECT t.*,l.total_paginas,l.destino,l.arquivado_em, NOT EXISTS(SELECT 1 FROM leituras x WHERE x.id_livro=t.id_livro AND x.numero>t.numero) AS atual FROM leituras t JOIN livros l USING(id_livro) WHERE t.id_usuario=$1 AND t.id_leitura=$2 FOR UPDATE OF t,l`, [u, id(i)]); }
export async function semTimer(c, u, t) { exigir(!(await c.query("SELECT 1 FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado<>'finalizada'", [u, t])).rowCount, 'Finalize a sessão antes de alterar a leitura', 409); }
export function distribuicao(v, total, padrao) { if (total === 0) {
    exigir(v === undefined || (Array.isArray(v) && v.length === 0), 'Não há páginas novas para distribuir');
    return [];
} const a = v ?? [{ data: padrao, quantidade: total }]; exigir(Array.isArray(a) && a.length > 0 && a.length <= 3660, 'Distribuição inválida'); const m = new Map(); for (const x of a) {
    const d = data(x.data), n = inteiro(x.quantidade, 1);
    m.set(d, (m.get(d) || 0) + n);
} exigir([...m.values()].reduce((a, b) => a + b, 0) === total, 'A distribuição deve corresponder ao total de páginas'); return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([data, quantidade]) => ({ data, quantidade })); }
export async function gravarPaginas(c, u, t, s, origem, inicial, final, dist, grupo = randomUUID()) { let p = inicial; const out = []; if (final > inicial) {
    const x = await c.query('SELECT grupo FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND pagina_inicial<$4 AND pagina_final>$3 LIMIT 1', [u, t, inicial, final]);
    exigir(!x.rowCount, 'Faixa de páginas já contabilizada em outro grupo; corrija o grupo conflitante primeiro', 409);
} for (const x of dist) {
    const f = p + x.quantidade;
    out.push(await um(c, `INSERT INTO registros_paginas(id_usuario,id_leitura,id_sessao,grupo,data,quantidade,origem,pagina_inicial,pagina_final) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [u, t, s, grupo, x.data, x.quantidade, origem, p, f]));
    p = f;
} exigir(p === final, 'Distribuição inconsistente'); return out; }
export function avaliacao(v) { if (v == null)
    return null; exigir(typeof v === 'number' && v >= 0.5 && v <= 5 && Number.isInteger(v * 2), 'Avaliação deve variar de 0,5 a 5 em meias estrelas'); return v; }
export async function atualizarProgresso(c, u, t, p, b = {}) { inteiro(p, 0, t.total_paginas); let status = t.status, dc = t.data_conclusao, ano = t.ano_conclusao; if (p === t.total_paginas) {
    if (status !== 'concluida') {
        status = 'concluida';
        dc = data(b.data_conclusao ?? hoje());
        ano = Number(dc.slice(0, 4));
    }
}
else if (status === 'concluida') {
    if (!t.atual) {
        p = t.total_paginas;
    }
    else {
        confirmacao(b);
        status = 'em_andamento';
        dc = null;
        ano = null;
    }
} const primeiro = (await um(c, 'SELECT min(data) AS data FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2', [u, t.id_leitura])).data; const ini = t.data_inicio && primeiro && primeiro < t.data_inicio ? primeiro : t.data_inicio; exigir(!dc || !ini || dc >= ini, 'Conclusão anterior ao início'); const r = await um(c, 'UPDATE leituras SET maior_pagina=$3,status=$4,data_conclusao=$5,ano_conclusao=$6,data_inicio=$7 WHERE id_usuario=$1 AND id_leitura=$2 RETURNING *', [u, t.id_leitura, p, status, dc, ano, ini]); if (t.atual)
    await c.query('UPDATE livros SET quero_ler=false WHERE id_usuario=$1 AND id_livro=$2', [u, t.id_livro]); return visivel(r); }
export async function criarLeitura(c, u, l, b) { exigir(l.destino === 'estante' && !l.arquivado_em, 'Leitura exige edição ativa na Estante'); const anterior = (await c.query('SELECT * FROM leituras WHERE id_livro=$1 ORDER BY numero DESC LIMIT 1', [l.id_livro])).rows[0]; if (anterior) {
    confirmacao(b);
    exigir(anterior.status === 'concluida', 'Conclua a leitura atual antes de reler', 409);
} const status = escolha(b.status ?? 'em_andamento', ['em_andamento', 'pausada', 'concluida']); if (anterior)
    exigir(status === 'em_andamento' && (b.maior_pagina ?? 0) === 0, 'Releitura começa em andamento na página zero'); const p = status === 'concluida' ? l.total_paginas : inteiro(b.maior_pagina ?? 0, 0, l.total_paginas); const st = p === l.total_paginas ? 'concluida' : status; const dist = status !== 'concluida' && p > 0 ? distribuicao(b.distribuicao, p, hoje()) : []; const inicio = b.data_inicio === null ? null : b.data_inicio !== undefined ? data(b.data_inicio) : status === 'concluida' ? null : dist[0]?.data ?? hoje(); const dc = st === 'concluida' ? (b.data_conclusao ? data(b.data_conclusao) : b.ano_conclusao || b.data_conclusao === null ? null : dist.at(-1)?.data ?? hoje()) : null; const ano = st === 'concluida' ? (dc ? Number(dc.slice(0, 4)) : b.ano_conclusao == null ? null : inteiro(b.ano_conclusao, 1, Number(hoje().slice(0, 4)))) : null; exigir(!inicio || !dc || inicio <= dc, 'Conclusão anterior ao início'); const t = await um(c, 'INSERT INTO leituras(id_usuario,id_livro,numero,status,maior_pagina,data_inicio,data_conclusao,ano_conclusao,avaliacao,resenha) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *', [u, l.id_livro, (anterior?.numero ?? 0) + 1, st, p, inicio, dc, ano, st === 'concluida' ? avaliacao(b.avaliacao) : null, st === 'concluida' ? texto(b.resenha) : null]); if (status !== 'concluida' && p > 0)
    await gravarPaginas(c, u, t.id_leitura, null, 'manual', 0, p, dist); await c.query('UPDATE livros SET quero_ler=false WHERE id_usuario=$1 AND id_livro=$2', [u, l.id_livro]); return visivel(t); }
export async function ritmo(c, u, t) { const r = await um(c, `SELECT coalesce(sum(pagina_final-pagina_inicial) FILTER(WHERE elegivel_ritmo),0)::float AS paginas,coalesce(sum(duracao_segundos) FILTER(WHERE elegivel_ritmo),0)::float AS segundos FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2`, [u, t.id_leitura]); const porHora = r.segundos ? r.paginas / r.segundos * 3600 : null; return { paginas_por_hora: porHora, segundos_restantes: porHora ? Math.ceil((t.total_paginas - t.maior_pagina) * 3600 / porHora) : null }; }
export async function maxHistorico(c, u, t) { return (await um(c, `SELECT greatest(coalesce((SELECT max(pagina_final) FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2),0),coalesce((SELECT max(pagina_final) FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado='finalizada'),0)) AS p`, [u, t])).p; }
