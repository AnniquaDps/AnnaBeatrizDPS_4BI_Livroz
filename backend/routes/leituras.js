import { Router } from 'express';
import { pool, tx } from '../db.js';
import { exigir, id, inteiro, texto, escolha, data, hoje, confirmacao, um, linhas, rota } from '../utils/http.js';
import { leitura, visivel, criarLeitura, semTimer, avaliacao, ritmo, distribuicao, gravarPaginas, atualizarProgresso, maxHistorico } from '../services/leitura.js';
import { sessao, detalheSessao, iniciar, transicao, salvarFinalizacao, finalizar, excluirSessao, editarSessao } from '../services/sessao.js';
export const leituras = Router();
const uid = r => r.usuario.id_usuario;
const escrita = (fn, status = 200) => rota(r => tx(uid(r), c => fn(c, uid(r), r)), status);
const leituraReq = (c, u, r) => leitura(c, u, r.params.id);
const sessaoReq = (c, u, r) => sessao(c, u, r.params.id);
leituras.get('/livros/:id/leituras', rota(async (r) => { const u = uid(r), i = id(r.params.id); await um(pool, 'SELECT id_livro FROM livros WHERE id_usuario=$1 AND id_livro=$2', [u, i]); return (await linhas(pool, 'SELECT * FROM leituras WHERE id_usuario=$1 AND id_livro=$2 ORDER BY numero DESC', [u, i])).map(visivel); }));
leituras.post('/livros/:id/leituras', escrita(async (c, u, r) => { const l = await um(c, 'SELECT * FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE', [u, id(r.params.id)]); return criarLeitura(c, u, l, r.body); }, 201));
leituras.get('/leituras/:id', rota(async (r) => { const t = await um(pool, `SELECT t.*,l.total_paginas,NOT EXISTS(SELECT 1 FROM leituras x WHERE x.id_livro=t.id_livro AND x.numero>t.numero) AS atual FROM leituras t JOIN livros l USING(id_livro) WHERE t.id_usuario=$1 AND t.id_leitura=$2`, [uid(r), id(r.params.id)]); return { ...visivel(t), ritmo: await ritmo(pool, uid(r), t) }; }));
leituras.patch('/leituras/:id', escrita(async (c, u, r) => { const t = await leituraReq(c, u, r), b = r.body; await semTimer(c, u, t.id_leitura); let st = t.status; if (b.status !== undefined) {
    const novo = escolha(b.status, ['em_andamento', 'pausada', 'concluida']);
    exigir(novo === st || (t.atual && st !== 'concluida' && novo !== 'concluida'), 'Use correção de progresso para concluir/reabrir; histórico não muda status');
    if (novo !== st)
        exigir(!t.arquivado_em, 'Restaure a edição');
    st = novo;
} if (b.avaliacao !== undefined || b.resenha !== undefined)
    exigir(st === 'concluida', 'Avaliação e resenha apenas após conclusão'); const ini = b.data_inicio === undefined ? t.data_inicio : b.data_inicio === null ? null : data(b.data_inicio); let dc = t.data_conclusao, ano = t.ano_conclusao; if (b.data_conclusao !== undefined || b.ano_conclusao !== undefined) {
    exigir(st === 'concluida', 'Leitura ainda não concluída');
    if (b.data_conclusao !== undefined)
        dc = b.data_conclusao === null ? null : data(b.data_conclusao);
    if (b.ano_conclusao !== undefined) {
        ano = b.ano_conclusao === null ? null : inteiro(b.ano_conclusao, 1, Number(hoje().slice(0, 4)));
        if (b.data_conclusao === undefined)
            dc = null;
    }
    if (dc)
        ano = Number(dc.slice(0, 4));
} exigir(!ini || !dc || ini <= dc, 'Conclusão anterior ao início'); return visivel(await um(c, 'UPDATE leituras SET status=$3,data_inicio=$4,data_conclusao=$5,ano_conclusao=$6,avaliacao=$7,resenha=$8 WHERE id_usuario=$1 AND id_leitura=$2 RETURNING *', [u, t.id_leitura, st, ini, dc, ano, b.avaliacao === undefined ? t.avaliacao : avaliacao(b.avaliacao), b.resenha === undefined ? t.resenha : texto(b.resenha)])); }));
leituras.post('/leituras/:id/progresso', escrita(async (c, u, r) => { const t = await leituraReq(c, u, r), b = r.body; await semTimer(c, u, t.id_leitura); exigir(t.atual && !t.arquivado_em, 'Use a correção do histórico para leituras anteriores ou arquivadas'); const p = inteiro(b.maior_pagina, 0, t.total_paginas); if (p < t.maior_pagina) {
    confirmacao(b);
    exigir(p >= await maxHistorico(c, u, t.id_leitura), 'Corrija os registros históricos primeiro');
}
else if (p > t.maior_pagina) {
    const d = distribuicao(b.distribuicao, p - t.maior_pagina, data(b.data ?? hoje()));
    await gravarPaginas(c, u, t.id_leitura, null, 'manual', t.maior_pagina, p, d);
    if (b.data_conclusao === undefined)
        b.data_conclusao = d.at(-1).data;
} return atualizarProgresso(c, u, t, p, b); }));
leituras.get('/leituras/:id/sessoes', rota(async (r) => { const u = uid(r), i = id(r.params.id); await um(pool, 'SELECT id_leitura FROM leituras WHERE id_usuario=$1 AND id_leitura=$2', [u, i]); return linhas(pool, "SELECT * FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado='finalizada' ORDER BY inicio DESC,id_sessao DESC", [u, i]); }));
leituras.post('/leituras/:id/sessoes', escrita(async (c, u, r) => iniciar(c, u, await leituraReq(c, u, r), r.body), 201));
leituras.get('/sessoes/ativa', rota(async (r) => { const u = uid(r), s = (await linhas(pool, "SELECT id_sessao FROM sessoes_leitura WHERE id_usuario=$1 AND estado<>'finalizada'", [u]))[0]; return s ? detalheSessao(pool, u, s.id_sessao) : null; }));
leituras.get('/sessoes/:id', rota(r => detalheSessao(pool, uid(r), r.params.id)));
for (const acao of ['pausar', 'retomar', 'congelar'])
    leituras.post('/sessoes/:id/' + acao, escrita(async (c, u, r) => transicao(c, u, await sessaoReq(c, u, r), acao)));
leituras.put('/sessoes/:id/rascunho', escrita(async (c, u, r) => salvarFinalizacao(c, u, await sessaoReq(c, u, r), r.body)));
leituras.post('/sessoes/:id/finalizar', escrita(async (c, u, r) => finalizar(c, u, await sessaoReq(c, u, r), r.body)));
leituras.patch('/sessoes/:id', escrita(async (c, u, r) => { const s = await sessaoReq(c, u, r); await semTimer(c, u, s.id_leitura); return editarSessao(c, u, s, r.body); }));
leituras.delete('/sessoes/:id', escrita(async (c, u, r) => { confirmacao(r.body); const s = await sessaoReq(c, u, r); await semTimer(c, u, s.id_leitura); return excluirSessao(c, u, s, true); }));
leituras.get('/leituras/:id/paginas', rota(async (r) => { const u = uid(r), i = id(r.params.id); await um(pool, 'SELECT id_leitura FROM leituras WHERE id_usuario=$1 AND id_leitura=$2', [u, i]); return linhas(pool, `SELECT data,sum(quantidade)::int AS quantidade,jsonb_agg((to_jsonb(p)||jsonb_build_object('id_registro',p.id_registro::text,'id_usuario',p.id_usuario::text,'id_leitura',p.id_leitura::text,'id_sessao',p.id_sessao::text)) ORDER BY id_registro) AS registros FROM registros_paginas p WHERE id_usuario=$1 AND id_leitura=$2 GROUP BY data ORDER BY data DESC`, [u, i]); }));
leituras.get('/leituras/:id/paginas/grupos', rota(async (r) => { const u = uid(r), i = id(r.params.id); await um(pool, 'SELECT id_leitura FROM leituras WHERE id_usuario=$1 AND id_leitura=$2', [u, i]); return linhas(pool, `SELECT grupo,id_sessao,origem,sum(quantidade)::int AS quantidade,min(pagina_inicial) AS pagina_inicial,max(pagina_final) AS pagina_final,jsonb_agg((to_jsonb(p)||jsonb_build_object('id_registro',p.id_registro::text,'id_usuario',p.id_usuario::text,'id_leitura',p.id_leitura::text,'id_sessao',p.id_sessao::text)) ORDER BY data,id_registro) AS registros FROM registros_paginas p WHERE id_usuario=$1 AND id_leitura=$2 GROUP BY grupo,id_sessao,origem ORDER BY max(data) DESC`, [u, i]); }));
async function grupo(c, u, r) { const g = r.params.grupo; exigir(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(g), 'Grupo inválido'); const a = await linhas(c, 'SELECT * FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND grupo=$3 ORDER BY pagina_inicial,id_registro FOR UPDATE', [u, id(r.params.id), g]); exigir(a.length, 'Grupo não encontrado', 404); return a; }
leituras.patch('/leituras/:id/paginas/:grupo', escrita(async (c, u, r) => { const t = await leituraReq(c, u, r), a = await grupo(c, u, r), b = r.body; await semTimer(c, u, t.id_leitura); const inicial = a[0].pagina_inicial, antigo = Math.max(...a.map(x => x.pagina_final)), f = inteiro(b.pagina_final ?? antigo, inicial, t.total_paginas); if (a[0].id_sessao) {
    const s = await sessao(c, u, a[0].id_sessao);
    return editarSessao(c, u, s, { ...b, pagina_final: f });
} let proposta = b.distribuicao; if (proposta === undefined && a.length > 1) {
    if (f !== antigo)
        exigir(false, 'Informe a nova distribuição completa ao alterar o total de um grupo com vários dias');
    if (b.data === undefined)
        proposta = a.map(x => ({ data: x.data, quantidade: x.quantidade }));
    else
        exigir(false, 'Informe a distribuição completa ao alterar datas de um grupo com vários dias');
} const dist = distribuicao(proposta, f - inicial, b.data ?? a[0].data); await c.query('DELETE FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND grupo=$3', [u, t.id_leitura, r.params.grupo]); const rows = await gravarPaginas(c, u, t.id_leitura, null, a[0].origem, inicial, f, dist, r.params.grupo); const max = await maxHistorico(c, u, t.id_leitura); await atualizarProgresso(c, u, t, antigo === t.maior_pagina && f < antigo ? Math.max(max, f) : Math.max(t.maior_pagina, f), b); return rows; }));
leituras.delete('/leituras/:id/paginas/:grupo', escrita(async (c, u, r) => { confirmacao(r.body); exigir(typeof r.body.corrigir_progresso === 'boolean', 'Informe se deseja corrigir o progresso'); const t = await leituraReq(c, u, r), a = await grupo(c, u, r); await semTimer(c, u, t.id_leitura); if (a[0].id_sessao) {
    exigir(r.body.confirmar_exclusao_sessao === true, 'A exclusão também remove a sessão vinculada', 409);
    await excluirSessao(c, u, await sessao(c, u, a[0].id_sessao), false);
}
else
    await c.query('DELETE FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND grupo=$3', [u, t.id_leitura, r.params.grupo]); if (r.body.corrigir_progresso) {
    const max = await maxHistorico(c, u, t.id_leitura);
    const fim = Math.max(...a.map(x => x.pagina_final));
    const p = fim >= t.maior_pagina ? Math.max(max, Math.min(t.maior_pagina, a[0].pagina_inicial)) : t.maior_pagina;
    await atualizarProgresso(c, u, t, p, r.body);
} return { grupo: r.params.grupo, id_sessao: a[0].id_sessao }; }));
