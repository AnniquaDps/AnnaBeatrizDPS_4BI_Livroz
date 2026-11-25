import { Router } from 'express';
import axios from 'axios';
import { pool, tx } from '../db.js';
import { env } from '../config/env.js';
import { exigir, id, inteiro, texto, escolha, booleano, data, hoje, confirmacao, um, linhas, rota } from '../utils/http.js';
import { criarLeitura, atualizarProgresso, leitura } from '../services/leitura.js';
export const catalogo = Router();
const uid = r => r.usuario.id_usuario;
const escrita = (fn, status = 200) => rota(r => tx(uid(r), c => fn(c, uid(r), r)), status);
const livro = (c, u, i) => um(c, 'SELECT * FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE', [u, id(i)]);
const exemplar = (c, u, i) => um(c, 'SELECT * FROM exemplares WHERE id_usuario=$1 AND id_exemplar=$2 FOR UPDATE', [u, id(i)]);
const obra = (c, u, i) => um(c, 'SELECT * FROM obras WHERE id_usuario=$1 AND id_obra=$2', [u, id(i)]);
const aberto = (c, u, l) => c.query('SELECT 1 FROM emprestimos e JOIN exemplares x USING(id_exemplar) WHERE e.id_usuario=$1 AND x.id_livro=$2 AND e.data_devolucao IS NULL AND e.cancelado_em IS NULL', [u, l]).then(r => r.rowCount > 0);
const timer = (c, u, l) => c.query("SELECT 1 FROM sessoes_leitura s JOIN leituras t USING(id_leitura) WHERE s.id_usuario=$1 AND t.id_livro=$2 AND s.estado<>'finalizada'", [u, l]).then(r => r.rowCount > 0);
const detalhesObra = `SELECT o.*, ARRAY(SELECT a.nome FROM obra_autores oa JOIN autores a USING(id_autor) WHERE oa.id_obra=o.id_obra ORDER BY a.nome) AS autores, ARRAY(SELECT a.id_autor FROM obra_autores oa JOIN autores a USING(id_autor) WHERE oa.id_obra=o.id_obra ORDER BY a.nome) AS ids_autores, ARRAY(SELECT k.nome FROM obra_categorias oc JOIN categorias k USING(id_categoria) WHERE oc.id_obra=o.id_obra ORDER BY k.nome) AS categorias, ARRAY(SELECT k.id_categoria FROM obra_categorias oc JOIN categorias k USING(id_categoria) WHERE oc.id_obra=o.id_obra ORDER BY k.nome) AS ids_categorias FROM obras o`;
const detalhesLivro = `SELECT l.*, e.nome AS editora, o.titulo AS titulo_obra, ARRAY(SELECT a.nome FROM obra_autores oa JOIN autores a USING(id_autor) WHERE oa.id_obra=l.id_obra ORDER BY a.nome) AS autores, ARRAY(SELECT k.nome FROM obra_categorias oc JOIN categorias k USING(id_categoria) WHERE oc.id_obra=l.id_obra ORDER BY k.nome) AS categorias, (SELECT count(*)::int FROM leituras t WHERE t.id_livro=l.id_livro) AS total_leituras, EXISTS(SELECT 1 FROM leituras t WHERE t.id_livro=l.id_livro AND t.status='concluida') AS ja_lido, (SELECT (to_jsonb(t)-'avaliacao'-'resenha')||jsonb_build_object('id_leitura',t.id_leitura::text,'id_livro',t.id_livro::text,'id_usuario',t.id_usuario::text) FROM leituras t WHERE t.id_livro=l.id_livro ORDER BY numero DESC LIMIT 1) AS leitura_atual FROM livros l JOIN obras o USING(id_obra) LEFT JOIN editoras e USING(id_editora)`;
const dLivro = (c, u, i) => um(c, detalhesLivro + ' WHERE l.id_usuario=$1 AND l.id_livro=$2', [u, id(i)]);
const taxonomias = [['autores', 'id_autor'], ['categorias', 'id_categoria'], ['editoras', 'id_editora']];
for (const [t, k] of taxonomias) {
    catalogo.get('/' + t, rota(r => linhas(pool, `SELECT * FROM ${t} WHERE id_usuario=$1 ORDER BY nome`, [uid(r)])));
    catalogo.post('/' + t, escrita((c, u, r) => um(c, `INSERT INTO ${t}(id_usuario,nome) VALUES($1,$2) RETURNING *`, [u, texto(r.body.nome, true, 300)]), 201));
    catalogo.patch('/' + t + '/:id', escrita((c, u, r) => um(c, `UPDATE ${t} SET nome=$3 WHERE id_usuario=$1 AND ${k}=$2 RETURNING *`, [u, id(r.params.id), texto(r.body.nome, true, 300)])));
    catalogo.delete('/' + t + '/:id', escrita((c, u, r) => um(c, `DELETE FROM ${t} WHERE id_usuario=$1 AND ${k}=$2 RETURNING ${k}`, [u, id(r.params.id)])));
}
async function obterTaxonomia(c, u, t, k, nome) { const n = texto(nome, true, 300); const existe = (await c.query(`SELECT ${k} FROM ${t} WHERE id_usuario=$1 AND lower(nome)=lower($2) ORDER BY ${k} LIMIT 1`, [u, n])).rows[0]; return existe ? existe[k] : (await um(c, `INSERT INTO ${t}(id_usuario,nome) VALUES($1,$2) RETURNING ${k}`, [u, n]))[k]; }
async function prepararObra(c, u, b) { const o = { ...b }; for (const [nomes, ids, t, k] of [['nomes_autores', 'ids_autores', 'autores', 'id_autor'], ['nomes_categorias', 'ids_categorias', 'categorias', 'id_categoria']]) {
    if (o[nomes] === undefined)
        continue;
    exigir(Array.isArray(o[nomes]) && o[nomes].length <= 100, 'Lista de nomes inválida');
    const encontrados = [];
    for (const n of o[nomes])
        encontrados.push(await obterTaxonomia(c, u, t, k, n));
    o[ids] = [...(o[ids] ?? []), ...encontrados];
} return o; }
async function vinculos(c, u, o, b) { b = await prepararObra(c, u, b); for (const [campo, t, k, rel] of [['ids_autores', 'autores', 'id_autor', 'obra_autores'], ['ids_categorias', 'categorias', 'id_categoria', 'obra_categorias']]) {
    if (b[campo] === undefined)
        continue;
    exigir(Array.isArray(b[campo]) && b[campo].length <= 100, 'Lista inválida');
    const ids = [...new Set(b[campo].map(id))];
    await c.query(`DELETE FROM ${rel} WHERE id_usuario=$1 AND id_obra=$2`, [u, o]);
    for (const i of ids) {
        await um(c, `SELECT ${k} FROM ${t} WHERE id_usuario=$1 AND ${k}=$2`, [u, i]);
        await c.query(`INSERT INTO ${rel}(id_usuario,id_obra,${k}) VALUES($1,$2,$3)`, [u, o, i]);
    }
} }
async function novaObra(c, u, b) { const o = await um(c, 'INSERT INTO obras(id_usuario,titulo,descricao) VALUES($1,$2,$3) RETURNING *', [u, texto(b.titulo, true, 500), texto(b.descricao)]); await vinculos(c, u, o.id_obra, b); return o; }
catalogo.get('/obras', rota(r => linhas(pool, detalhesObra + ' WHERE o.id_usuario=$1 ORDER BY o.titulo', [uid(r)])));
catalogo.get('/obras/:id', rota(r => um(pool, detalhesObra + ' WHERE o.id_usuario=$1 AND o.id_obra=$2', [uid(r), id(r.params.id)])));
catalogo.post('/obras', escrita(async (c, u, r) => { const o = await novaObra(c, u, r.body); return um(c, detalhesObra + ' WHERE o.id_usuario=$1 AND o.id_obra=$2', [u, o.id_obra]); }, 201));
catalogo.patch('/obras/:id', escrita(async (c, u, r) => { const o = await obra(c, u, r.params.id), b = r.body; await c.query('UPDATE obras SET titulo=$3,descricao=$4 WHERE id_usuario=$1 AND id_obra=$2', [u, o.id_obra, b.titulo === undefined ? o.titulo : texto(b.titulo, true, 500), b.descricao === undefined ? o.descricao : texto(b.descricao)]); await vinculos(c, u, o.id_obra, b); return um(c, detalhesObra + ' WHERE o.id_usuario=$1 AND o.id_obra=$2', [u, o.id_obra]); }));
catalogo.delete('/obras/:id', escrita(async (c, u, r) => { const o = await obra(c, u, r.params.id); await c.query('DELETE FROM obra_autores WHERE id_usuario=$1 AND id_obra=$2', [u, o.id_obra]); await c.query('DELETE FROM obra_categorias WHERE id_usuario=$1 AND id_obra=$2', [u, o.id_obra]); return um(c, 'DELETE FROM obras WHERE id_usuario=$1 AND id_obra=$2 RETURNING id_obra', [u, o.id_obra]); }));
function capa(v) { const s = texto(v, false, 2048); if (!s)
    return null; let a; try {
    a = new URL(s);
}
catch {
    exigir(false, 'URL da capa inválida');
} exigir(['https:', 'http:'].includes(a.protocol) && !a.username && !a.password, 'URL da capa inválida'); return a.href; }
catalogo.get('/google-books', rota(async (r) => { const q = texto(r.query.q, true, 300); try {
    const { data: v } = await axios.get('https://www.googleapis.com/books/v1/volumes', { params: { q, maxResults: 20, key: env.GOOGLE_BOOKS_API_KEY || undefined }, timeout: 8000, maxContentLength: 2000000 });
    const resultados = (v.items || []).map(x => { const a = x.volumeInfo || {}; return { google_books_id: x.id, titulo: a.title || '', autores: a.authors || [], categorias: a.categories || [], editora: a.publisher || null, isbn: a.industryIdentifiers?.find(i => i.type === 'ISBN_13')?.identifier || a.industryIdentifiers?.find(i => i.type === 'ISBN_10')?.identifier || null, total_paginas: a.pageCount || null, idioma: a.language || null, ano_publicacao: /^\d{4}/.test(a.publishedDate || '') ? Number(a.publishedDate.slice(0, 4)) : null, descricao: a.description || null, capa_url: (a.imageLinks?.thumbnail || a.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:') || null }; });
    return { resultados, cadastro_manual: true, indisponivel: false };
}
catch {
    return { resultados: [], cadastro_manual: true, indisponivel: true, mensagem: 'Google Books indisponível; utilize o cadastro manual.' };
} }));
const meta = ['titulo', 'isbn', 'capa_url', 'google_books_id', 'idioma', 'ano_publicacao', 'edicao', 'descricao', 'id_editora', 'total_paginas', 'formato', 'quero_ler', 'quero_comprar'];
function metadados(b) { return { titulo: texto(b.titulo, true, 500), isbn: texto(b.isbn, false, 40), capa_url: capa(b.capa_url), google_books_id: texto(b.google_books_id, false, 100), idioma: texto(b.idioma, false, 40), ano_publicacao: b.ano_publicacao == null ? null : inteiro(b.ano_publicacao, 1, 9999), edicao: texto(b.edicao, false, 100), descricao: texto(b.descricao), id_editora: b.id_editora == null ? null : id(b.id_editora), total_paginas: inteiro(b.total_paginas, 1), formato: escolha(b.formato, ['fisico', 'virtual']), quero_ler: booleano(b.quero_ler ?? false), quero_comprar: booleano(b.quero_comprar ?? false) }; }
async function novoExemplar(c, u, l, b) { exigir(l.formato === 'fisico' && l.destino === 'estante', 'Exemplar exige edição física na Estante'); return um(c, 'INSERT INTO exemplares(id_usuario,id_livro,codigo,nota) VALUES($1,$2,$3,$4) RETURNING *', [u, l.id_livro, texto(b.codigo, true, 100), texto(b.nota)]); }
async function exemplaresNovos(c, u, l, arr) { exigir(Array.isArray(arr) && arr.length <= 100, 'Exemplares inválidos'); for (const b of arr)
    await novoExemplar(c, u, l, b); }
catalogo.get('/livros', rota(async (r) => { const q = texto(r.query.q ?? '', false, 300), dest = r.query.destino ? escolha(r.query.destino, ['estante', 'ceu']) : null, arq = r.query.arquivados === 'true'; const ordem = new Map([['titulo', 'l.titulo'], ['cadastro', 'l.criado_em DESC'], ['autor', 'autores']]).get(r.query.ordem || 'titulo'); exigir(ordem, 'Ordenação inválida'); return linhas(pool, detalhesLivro + ` WHERE l.id_usuario=$1 AND ($2::text IS NULL OR l.destino=$2) AND (l.arquivado_em IS NOT NULL)=$3 AND (strpos(lower(l.titulo),lower($4))>0 OR $4='' OR EXISTS(SELECT 1 FROM obra_autores oa JOIN autores a USING(id_autor) WHERE oa.id_obra=l.id_obra AND strpos(lower(a.nome),lower($4))>0)) ORDER BY ${ordem},l.id_livro`, [uid(r), dest, arq, q]); }));
catalogo.get('/livros/:id', rota(r => dLivro(pool, uid(r), r.params.id)));
catalogo.post('/livros', escrita(async (c, u, r) => { const b = { ...r.body }; if (b.editora && !b.nome_editora)
    b.nome_editora = b.editora; if (b.nome_editora && !b.id_editora)
    b.id_editora = await obterTaxonomia(c, u, 'editoras', 'id_editora', b.nome_editora); const m = metadados(b), dest = escolha(b.destino, ['estante', 'ceu']); const o = b.id_obra ? await obra(c, u, b.id_obra) : await novaObra(c, u, b.obra || { titulo: m.titulo, nomes_autores: b.autores, nomes_categorias: b.categorias }); const vals = meta.map(k => m[k]); const l = await um(c, `INSERT INTO livros(id_usuario,id_obra,destino,${meta.join(',')}) VALUES(${Array.from({ length: vals.length + 3 }, (_, i) => '$' + (i + 1)).join(',')}) RETURNING *`, [u, o.id_obra, dest, ...vals]); await exemplaresNovos(c, u, l, b.exemplares ?? []); if (b.leitura)
    await criarLeitura(c, u, l, b.leitura); return dLivro(c, u, l.id_livro); }, 201));
async function editarLivro(c, u, l, b) { b = { ...b }; if (b.nome_editora !== undefined && b.id_editora === undefined)
    b.id_editora = b.nome_editora ? await obterTaxonomia(c, u, 'editoras', 'id_editora', b.nome_editora) : null; const m = metadados({ ...l, ...b }); exigir(b.destino === undefined && b.id_obra === undefined, 'Use a operação específica para destino; obra não pode ser trocada'); const p = await um(c, 'SELECT greatest(coalesce((SELECT max(maior_pagina) FROM leituras WHERE id_livro=$1),0),coalesce((SELECT max(greatest(s.pagina_inicial,s.pagina_final)) FROM sessoes_leitura s JOIN leituras t USING(id_leitura) WHERE t.id_livro=$1),0),coalesce((SELECT max(greatest(r.pagina_inicial,r.pagina_final)) FROM registros_paginas r JOIN leituras t USING(id_leitura) WHERE t.id_livro=$1),0)) AS maximo', [l.id_livro]); exigir(m.total_paginas >= p.maximo, 'Total inferior ao histórico'); if (m.total_paginas !== l.total_paginas) {
    const x = await c.query("SELECT 1 FROM leituras WHERE id_livro=$1 AND status='concluida'", [l.id_livro]);
    exigir(!x.rowCount, 'Total de edição com leitura concluída não pode ser alterado; cadastre outra edição');
} if (m.formato !== l.formato) {
    exigir(!(await timer(c, u, l.id_livro)), 'Finalize a sessão primeiro');
    if (m.formato === 'virtual')
        exigir(!(await c.query('SELECT 1 FROM exemplares WHERE id_livro=$1', [l.id_livro])).rowCount, 'Edição com exemplares não pode se tornar virtual');
} const atualizado = await um(c, `UPDATE livros SET ${meta.map((k, i) => k + '=$' + (i + 3)).join(',')} WHERE id_usuario=$1 AND id_livro=$2 RETURNING *`, [u, l.id_livro, ...meta.map(k => m[k])]); if (m.total_paginas !== l.total_paginas) {
    exigir(!(await timer(c, u, l.id_livro)), 'Finalize a sessão primeiro');
    const t = (await c.query("SELECT id_leitura FROM leituras WHERE id_livro=$1 AND status<>'concluida' AND maior_pagina=$2", [l.id_livro, m.total_paginas])).rows[0];
    if (t)
        await atualizarProgresso(c, u, await leitura(c, u, t.id_leitura), m.total_paginas);
} return atualizado; }
catalogo.patch('/livros/:id', escrita(async (c, u, r) => { const l = await livro(c, u, r.params.id); await editarLivro(c, u, l, r.body); return dLivro(c, u, l.id_livro); }));
catalogo.post('/livros/:id/mover', escrita(async (c, u, r) => { const l = await livro(c, u, r.params.id), b = r.body; exigir(!l.arquivado_em, 'Restaure a edição primeiro'); const dest = escolha(b.destino, ['estante', 'ceu']); exigir(dest !== l.destino, 'Edição já está no destino'); if (dest === 'ceu') {
    exigir(!(await aberto(c, u, l.id_livro)), 'Há empréstimo em aberto');
    exigir(!(await c.query('SELECT 1 FROM leituras WHERE id_livro=$1', [l.id_livro])).rowCount, 'Edição possui histórico de leitura');
} if (b.revisao)
    await editarLivro(c, u, l, b.revisao); const n = await um(c, "UPDATE livros SET destino=$3,quero_comprar=CASE WHEN $3='estante' THEN false ELSE quero_comprar END WHERE id_usuario=$1 AND id_livro=$2 RETURNING *", [u, l.id_livro, dest]); await exemplaresNovos(c, u, n, b.exemplares ?? []); if (b.leitura)
    await criarLeitura(c, u, n, b.leitura); return dLivro(c, u, l.id_livro); }));
catalogo.post('/livros/:id/arquivar', escrita(async (c, u, r) => { confirmacao(r.body); const l = await livro(c, u, r.params.id); exigir(!l.arquivado_em && !(await aberto(c, u, l.id_livro)) && !(await timer(c, u, l.id_livro)), 'Edição arquivada ou com atividade em aberto'); return um(c, "UPDATE livros SET arquivado_em=now(),motivo_arquivamento='manual' WHERE id_usuario=$1 AND id_livro=$2 RETURNING *", [u, l.id_livro]); }));
catalogo.post('/livros/:id/restaurar', escrita(async (c, u, r) => { confirmacao(r.body); const l = await livro(c, u, r.params.id); exigir(l.arquivado_em, 'Edição não arquivada'); const n = await um(c, 'UPDATE livros SET arquivado_em=NULL,motivo_arquivamento=NULL WHERE id_usuario=$1 AND id_livro=$2 RETURNING *', [u, l.id_livro]); await exemplaresNovos(c, u, n, r.body.exemplares ?? []); return n; }));
catalogo.get('/livros/:id/exemplares', rota(async (r) => { await dLivro(pool, uid(r), r.params.id); return linhas(pool, `SELECT x.*,e.id_emprestimo,e.data_prevista,e.atrasado,p.nome AS pessoa FROM v_exemplares x LEFT JOIN v_emprestimos e ON e.id_exemplar=x.id_exemplar AND e.estado='em_aberto' LEFT JOIN pessoas_emprestimo p ON p.id_pessoa=e.id_pessoa WHERE x.id_usuario=$1 AND x.id_livro=$2 ORDER BY x.codigo`, [uid(r), id(r.params.id)]); }));
catalogo.post('/livros/:id/exemplares', escrita(async (c, u, r) => { const l = await livro(c, u, r.params.id); exigir(!l.arquivado_em, 'Restaure a edição'); return novoExemplar(c, u, l, r.body); }, 201));
catalogo.get('/exemplares/:id', rota(r => um(pool, 'SELECT * FROM v_exemplares WHERE id_usuario=$1 AND id_exemplar=$2', [uid(r), id(r.params.id)])));
catalogo.get('/exemplares/:id/etiqueta', rota(r => um(pool, 'SELECT l.titulo,e.codigo FROM exemplares e JOIN livros l USING(id_livro) WHERE e.id_usuario=$1 AND e.id_exemplar=$2', [uid(r), id(r.params.id)])));
catalogo.patch('/exemplares/:id', escrita((c, u, r) => um(c, 'UPDATE exemplares SET nota=$3 WHERE id_usuario=$1 AND id_exemplar=$2 RETURNING *', [u, id(r.params.id), texto(r.body.nota)])));
catalogo.post('/exemplares/:id/baixar', escrita(async (c, u, r) => { confirmacao(r.body); const e = await exemplar(c, u, r.params.id); exigir(!e.data_baixa, 'Exemplar já baixado'); exigir(!(await timer(c, u, e.id_livro)) || (await um(c, 'SELECT count(*)::int AS n FROM exemplares WHERE id_livro=$1 AND data_baixa IS NULL', [e.id_livro])).n > 1, 'Finalize a sessão antes de baixar o último exemplar'); return um(c, 'UPDATE exemplares SET data_baixa=$3,motivo_baixa=$4,nota_baixa=$5 WHERE id_usuario=$1 AND id_exemplar=$2 RETURNING *', [u, e.id_exemplar, data(r.body.data_baixa ?? hoje()), escolha(r.body.motivo_baixa, ['doacao', 'venda', 'perda', 'dano', 'outro']), texto(r.body.nota_baixa)]); }));
catalogo.post('/exemplares/:id/reativar', escrita(async (c, u, r) => { confirmacao(r.body); const e = await exemplar(c, u, r.params.id); exigir(e.data_baixa, 'Exemplar não baixado'); return um(c, 'UPDATE exemplares SET data_baixa=NULL,motivo_baixa=NULL,nota_baixa=NULL WHERE id_usuario=$1 AND id_exemplar=$2 RETURNING *', [u, e.id_exemplar]); }));
catalogo.delete('/exemplares/:id', escrita(async (c, u, r) => { confirmacao(r.body); await exemplar(c, u, r.params.id); return um(c, 'DELETE FROM exemplares WHERE id_usuario=$1 AND id_exemplar=$2 RETURNING id_exemplar', [u, id(r.params.id)]); }));
