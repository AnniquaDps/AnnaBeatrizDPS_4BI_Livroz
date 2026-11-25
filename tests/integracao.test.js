import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
// Execute exclusivamente em banco de testes com schema.sql já aplicado.
if (!process.env.TEST_DATABASE_URL)
    throw new Error('Defina TEST_DATABASE_URL para um banco descartável');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.AUTH_SECRET = 'segredo-de-teste-isolado-com-mais-de-32-caracteres';
const { criarApp } = await import('../backend/server.js');
const { pool } = await import('../backend/db.js');
const servidor = criarApp().listen(0, '127.0.0.1');
await new Promise((resolve, reject) => { servidor.once('listening', resolve); servidor.once('error', reject); });
const base = `http://127.0.0.1:${servidor.address().port}/api`;
const prefix = randomUUID();
const senha = 'senha-de-teste-123';
async function req(method, path, body, token, status = 200) {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const j = await r.json();
    assert.equal(r.status, status, method + ' ' + path + ' ' + JSON.stringify(j));
    return j;
}
async function conta(s) { return req('POST', '/auth/cadastro', { nome: s, email: prefix + s + '@example.invalid', senha }, null, 201); }
function livro(extra = {}) { return { titulo: 'Livro de teste', formato: 'virtual', destino: 'estante', total_paginas: 100, ...extra }; }
try {
    await test('catálogo, isolamento, transações, cronômetro e histórico', async () => {
        const a = await conta('a'), b = await conta('b'), t = a.token;
        await req('GET', '/livros', undefined, null, 401);
        const login = await req('POST', '/auth/login', { email: a.usuario.email, senha });
        assert.equal(login.usuario.id_usuario, a.usuario.id_usuario);
        await req('POST', '/auth/login', { email: a.usuario.email, senha: 'errada' }, null, 401);
        const o = await req('POST', '/obras', { titulo: 'Obra de teste', nomes_autores: ['Autora de teste'], nomes_categorias: ['Ficção'] }, t, 201);
        await req('GET', '/obras/' + o.id_obra, undefined, b.token, 404);
        const antes = await req('GET', '/obras', undefined, t);
        await req('POST', '/livros', livro({ formato: 'fisico' }), t, 409);
        assert.equal((await req('GET', '/obras', undefined, t)).length, antes.length, 'rollback também remove obra criada');
        const cod = prefix + '-1';
        const fisico = await req('POST', '/livros', livro({ formato: 'fisico', id_obra: o.id_obra, exemplares: [{ codigo: cod }] }), t, 201);
        await req('GET', '/livros/' + fisico.id_livro, undefined, b.token, 404);
        const [ex] = await req('GET', '/livros/' + fisico.id_livro + '/exemplares', undefined, t);
        await req('DELETE', '/exemplares/' + ex.id_exemplar, { confirmar: true }, t, 409);
        await req('POST', '/exemplares/' + ex.id_exemplar + '/baixar', { confirmar: true, motivo_baixa: 'doacao' }, t);
        assert.equal((await req('GET', '/livros/' + fisico.id_livro, undefined, t)).motivo_arquivamento, 'sem_exemplares_ativos');
        await req('POST', '/livros/' + fisico.id_livro + '/restaurar', { confirmar: true }, t, 409);
        await req('POST', '/livros/' + fisico.id_livro + '/restaurar', { confirmar: true, exemplares: [{ codigo: prefix + '-2' }] }, t);
        const v = await req('POST', '/livros', livro({ id_obra: o.id_obra, leitura: { status: 'em_andamento', maior_pagina: 10 } }), t, 201);
        await req('POST', '/livros/' + v.id_livro + '/exemplares', { codigo: prefix + '-3' }, t, 422);
        const leitura = v.leitura_atual.id_leitura;
        const iniciar = () => fetch(base + '/leituras/' + leitura + '/sessoes', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' });
        const concorrentes = await Promise.all([iniciar(), iniciar()]);
        assert.deepEqual(concorrentes.map(r => r.status).sort(), [201, 409]);
        const s = await concorrentes.find(r => r.status === 201).json();
        const si = s.id_sessao;
        await req('POST', '/sessoes/' + si + '/pausar', {}, t);
        await req('POST', '/sessoes/' + si + '/retomar', {}, t);
        await req('PATCH', '/leituras/' + leitura, { status: 'pausada' }, t, 409);
        const congelada = await req('POST', '/sessoes/' + si + '/congelar', {}, t);
        const rasc = await req('PUT', '/sessoes/' + si + '/rascunho', { versao: congelada.rascunho.versao, payload: { pagina_final: 30, nota: 'teste' } }, t);
        await req('PUT', '/sessoes/' + si + '/rascunho', { versao: congelada.rascunho.versao, payload: { pagina_final: 31 } }, t, 409);
        assert.equal((await req('GET', '/sessoes/ativa', undefined, t)).rascunho.payload.pagina_final, 30);
        await req('POST', '/sessoes/' + si + '/finalizar', { versao: rasc.versao }, t);
        assert.equal((await req('GET', '/leituras/' + leitura, undefined, t)).maior_pagina, 30);
        assert.equal(await req('GET', '/sessoes/ativa', undefined, t), null);
        const grupos = await req('GET', '/leituras/' + leitura + '/paginas/grupos', undefined, t);
        assert.equal(grupos.reduce((n, g) => n + g.quantidade, 0), 30);
        await req('DELETE', '/sessoes/' + si, { confirmar: true }, t);
        const preservados = await req('GET', '/leituras/' + leitura + '/paginas/grupos', undefined, t);
        assert.equal(preservados.reduce((n, g) => n + g.quantidade, 0), 30);
        assert(preservados.every(g => g.id_sessao === null));
        const s2 = await req('POST', '/leituras/' + leitura + '/sessoes', {}, t, 201);
        const f2 = await req('POST', '/sessoes/' + s2.id_sessao + '/congelar', {}, t);
        await req('POST', '/sessoes/' + s2.id_sessao + '/finalizar', { versao: f2.rascunho.versao, payload: { pagina_final: 40 } }, t);
        const g2 = (await req('GET', '/leituras/' + leitura + '/paginas/grupos', undefined, t)).find(g => g.id_sessao === s2.id_sessao);
        await req('DELETE', '/leituras/' + leitura + '/paginas/' + g2.grupo, { confirmar: true, corrigir_progresso: true, confirmar_exclusao_sessao: true }, t);
        await req('GET', '/sessoes/' + s2.id_sessao, undefined, t, 404);
        await req('POST', '/leituras/' + leitura + '/progresso', { maior_pagina: 100 }, t);
        await req('PATCH', '/leituras/' + leitura, { avaliacao: 4.5, resenha: 'Ótimo' }, t);
        const ult = (await req('GET', '/leituras/' + leitura + '/paginas/grupos', undefined, t)).find(g => g.pagina_final === 100);
        await req('PATCH', '/leituras/' + leitura + '/paginas/' + ult.grupo, { pagina_final: 90 }, t, 409);
        await req('PATCH', '/leituras/' + leitura + '/paginas/' + ult.grupo, { pagina_final: 90, confirmar: true }, t);
        const reaberta = await req('GET', '/leituras/' + leitura, undefined, t);
        assert.equal(reaberta.status, 'em_andamento');
        assert.equal(reaberta.avaliacao, null);
        await req('POST', '/leituras/' + leitura + '/progresso', { maior_pagina: 100 }, t);
        assert.equal(Number((await req('GET', '/leituras/' + leitura, undefined, t)).avaliacao), 4.5);
        const reler = await req('POST', '/livros/' + v.id_livro + '/leituras', { confirmar: true }, t, 201);
        assert.equal(reler.numero, 2);
        assert.equal(reler.maior_pagina, 0);
    });
}
finally {
    await new Promise(resolve => servidor.close(resolve));
    await pool.end();
}
