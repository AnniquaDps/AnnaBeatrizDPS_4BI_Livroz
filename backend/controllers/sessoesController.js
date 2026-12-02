const { pool } = require('../db.js');

function falha(mensagem, status = 400) {
    throw Object.assign(new Error(mensagem), { statusValidacao: status });
}
function idValido(id) {
    return typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
}
function pagina(valor, total) {
    if (!Number.isInteger(valor) || valor < 0 || valor > 2147483647 || (total != null && valor > total)) falha('Informe uma página válida dentro do total do livro.');
    return valor;
}
function nota(valor) {
    if (valor == null) return null;
    if (typeof valor !== 'string' || valor.includes('\0')) falha('Anotação inválida.');
    return valor.trim() || null;
}
// O relógio é calculado no servidor, inclusive após fechar o navegador.
const consulta = `SELECT s.*, l.id_livro::text, l.titulo, l.total_paginas, r.numero,
    d.payload AS rascunho, d.versao::text AS versao,
    COALESCE((SELECT floor(sum(EXTRACT(EPOCH FROM (COALESCE(g.fim,clock_timestamp())-g.inicio))))::bigint
        FROM segmentos_sessao g WHERE g.id_usuario=s.id_usuario AND g.id_sessao=s.id_sessao),s.duracao_segundos) AS segundos
    FROM sessoes_leitura s JOIN leituras r USING(id_usuario,id_leitura)
    JOIN livros l USING(id_usuario,id_livro)
    LEFT JOIN rascunhos_finalizacao_sessao d USING(id_usuario,id_sessao)`;
async function aberta(req,res,next) {
    try {
        const {rows}=await pool.query(consulta+" WHERE s.id_usuario=$1 AND s.estado<>'finalizada'",[req.session.id_usuario]);
        res.set('Cache-Control','no-store').json(rows[0] || null);
    } catch(e) { next(e); }
}
async function listar(req,res,next) {
    try {
        const {id,idLeitura}=req.params, u=req.session.id_usuario;
        if(!idValido(id)||!idValido(idLeitura)) falha('ID inválido.');
        const r=await pool.query('SELECT 1 FROM leituras WHERE id_usuario=$1 AND id_livro=$2 AND id_leitura=$3',[u,id,idLeitura]);
        if(!r.rowCount) falha('Leitura não encontrada.',404);
        const {rows}=await pool.query(consulta+" WHERE s.id_usuario=$1 AND l.id_livro=$2 AND s.id_leitura=$3 AND s.estado='finalizada' ORDER BY s.inicio DESC,s.id_sessao DESC",[u,id,idLeitura]);
        res.json(rows);
    } catch(e) { if(e.statusValidacao) return res.status(e.statusValidacao).json({mensagem:e.message}); next(e); }
}
async function transacao(req,res,next,operacao) {
    let c;
    try {
        c=await pool.connect(); await c.query('BEGIN');
        const resultado=await operacao(c,req.session.id_usuario,req.body || {});
        await c.query('COMMIT'); res.json(resultado);
    } catch(e) {
        if(c) {try {await c.query('ROLLBACK');} catch(f) {c.release(f);c=null;}}
        if(e.statusValidacao) return res.status(e.statusValidacao).json({mensagem:e.message});
        if(['23505','23514','23P01','40P01','P0001'].includes(e.code)) return res.status(409).json({mensagem:'Conflito na sessão. Atualize a página e confira se já existe uma sessão aberta.'});
        next(e);
    } finally {if(c)c.release();}
}
async function bloquearLivro(c,u,id) {
    const {rows}=await c.query('SELECT * FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE',[u,id]);
    if(!rows.length) falha('Livro não encontrado.',404);
    if(rows[0].arquivado_em || rows[0].destino!=='estante') falha('O livro deve estar ativo na Estante.',409);
    return rows[0];
}
async function iniciar(req,res,next) {
    return transacao(req,res,next,async(c,u,d)=>{
        const {id,idLeitura}=req.params;
        if(!idValido(id)||!idValido(idLeitura)) falha('ID inválido.');
        const l=await bloquearLivro(c,u,id);
        const {rows}=await c.query('SELECT * FROM leituras WHERE id_usuario=$1 AND id_livro=$2 AND id_leitura=$3 FOR UPDATE',[u,id,idLeitura]);
        const r=rows[0];
        if(!r || r.status!=='em_andamento') falha('Inicie ou retome a leitura antes de usar o cronômetro.',409);
        const p=pagina(d.pagina_inicial,l.total_paginas);
        const existente=await c.query("SELECT 1 FROM sessoes_leitura WHERE id_usuario=$1 AND estado<>'finalizada'",[u]);
        if(existente.rowCount) falha('Já existe uma sessão aberta. Finalize-a primeiro.',409);
        const s=(await c.query("INSERT INTO sessoes_leitura(id_usuario,id_leitura,estado,inicio,pagina_inicial,progresso_anterior) VALUES($1,$2,'ativa',now(),$3,$4) RETURNING id_sessao",[u,idLeitura,p,r.maior_pagina])).rows[0];
        await c.query('INSERT INTO segmentos_sessao(id_usuario,id_sessao,inicio) VALUES($1,$2,now())',[u,s.id_sessao]);
        return {mensagem:'Sessão iniciada.',id_sessao:s.id_sessao};
    });
}
async function alterar(req,res,next) {
    return transacao(req,res,next,async(c,u,d)=>{
        const id=req.params.idSessao;
        if(!idValido(id)) falha('ID inválido.');
        const ref=(await c.query('SELECT r.id_livro FROM sessoes_leitura s JOIN leituras r USING(id_usuario,id_leitura) WHERE s.id_usuario=$1 AND s.id_sessao=$2',[u,id])).rows[0];
        if(!ref) falha('Sessão não encontrada.',404);
        const l=await bloquearLivro(c,u,ref.id_livro);
        const s=(await c.query('SELECT * FROM sessoes_leitura WHERE id_usuario=$1 AND id_sessao=$2 FOR UPDATE',[u,id])).rows[0];
        const r=(await c.query('SELECT * FROM leituras WHERE id_usuario=$1 AND id_leitura=$2 FOR UPDATE',[u,s.id_leitura])).rows[0];
        if(s.estado==='finalizada'||r.status!=='em_andamento') falha('Sessão encerrada ou leitura incompatível.',409);
        if(d.acao==='pausar' && s.estado==='ativa' || d.acao==='encerrar' && ['ativa','pausada'].includes(s.estado)) {
            await c.query('UPDATE segmentos_sessao SET fim=clock_timestamp() WHERE id_usuario=$1 AND id_sessao=$2 AND fim IS NULL',[u,id]);
            const estado=d.acao==='pausar'?'pausada':'finalizando';
            await c.query(`UPDATE sessoes_leitura SET estado=$3, fim=CASE WHEN $3='finalizando' THEN clock_timestamp() ELSE NULL END,
                duracao_segundos=COALESCE((SELECT floor(sum(EXTRACT(EPOCH FROM fim-inicio)))::bigint FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2),0)
                WHERE id_usuario=$1 AND id_sessao=$2`,[u,id,estado]);
            if(estado==='finalizando') await c.query('INSERT INTO rascunhos_finalizacao_sessao(id_usuario,id_sessao,payload) VALUES($1,$2,$3)',[u,id,JSON.stringify({pagina_final:s.pagina_inicial,nota:''})]);
        } else if(d.acao==='retomar' && s.estado==='pausada') {
            await c.query('INSERT INTO segmentos_sessao(id_usuario,id_sessao,inicio) VALUES($1,$2,clock_timestamp())',[u,id]);
            await c.query("UPDATE sessoes_leitura SET estado='ativa' WHERE id_usuario=$1 AND id_sessao=$2",[u,id]);
        } else if(['rascunho','finalizar'].includes(d.acao) && s.estado==='finalizando') {
            const p=pagina(d.pagina_final,l.total_paginas), n=nota(d.nota);
            const draft=(await c.query('SELECT versao::text FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2 FOR UPDATE',[u,id])).rows[0];
            if(!draft || d.versao!==draft.versao) falha('Rascunho alterado em outra aba. Recarregue a página.',409);
            if(d.acao==='rascunho') {
                await c.query('UPDATE rascunhos_finalizacao_sessao SET payload=$3,versao=versao+1 WHERE id_usuario=$1 AND id_sessao=$2',[u,id,JSON.stringify({pagina_final:p,nota:n})]);
            } else {
                // Só páginas novas efetivamente percorridas; saltos e releituras não contam.
                const base=Math.max(s.pagina_inicial,s.progresso_anterior,r.maior_pagina);
                const quantidade=Math.max(0,p-base);
                const dia=(await c.query("SELECT ($1::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date::text AS dia",[s.fim])).rows[0].dia;
                if(quantidade) await c.query("INSERT INTO registros_paginas(id_usuario,id_leitura,id_sessao,data,quantidade,origem,pagina_inicial,pagina_final) VALUES($1,$2,$3,$4,$5,'sessao',$6,$7)",[u,s.id_leitura,id,dia,quantidade,base,p]);
                const maior=Math.max(r.maior_pagina,p);
                const concluiu=l.total_paginas!=null && maior===l.total_paginas;
                const ultima=(await c.query('SELECT max(data)::text AS dia FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2',[u,s.id_leitura])).rows[0].dia;
                const fim=concluiu?(ultima && ultima>dia?ultima:dia):null;
                await c.query('UPDATE leituras SET maior_pagina=$3,status=$4,data_conclusao=$5,ano_conclusao=$6 WHERE id_usuario=$1 AND id_leitura=$2',[u,s.id_leitura,maior,concluiu?'concluida':'em_andamento',fim,fim?Number(fim.slice(0,4)):null]);
                await c.query("UPDATE sessoes_leitura SET estado='finalizada',pagina_final=$3,nota=$4 WHERE id_usuario=$1 AND id_sessao=$2",[u,id,p,n]);
                await c.query('DELETE FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2',[u,id]);
                return {mensagem:concluiu?'Sessão salva. Leitura concluída!':'Sessão salva.',concluiu};
            }
        } else falha('Ação incompatível com o estado da sessão.',409);
        return {mensagem:'Sessão atualizada.'};
    });
}
module.exports={aberta,listar,iniciar,alterar};
