const { pool } = require('../db.js');

function falha(mensagem, status = 400) {
    throw Object.assign(new Error(mensagem), { statusValidacao: status });
}
function idValido(id) {
    return typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
}
function erro(e, res, next) {
    if (e.statusValidacao) return res.status(e.statusValidacao).json({ mensagem: e.message });
    if (['23503','23514','23505','40P01'].includes(e.code)) return res.status(409).json({ mensagem: 'Conflito no histórico. Atualize a página.' });
    next(e);
}
function parametros(req) {
    const { id, idLeitura } = req.params;
    if (!idValido(id) || !idValido(idLeitura)) falha('Identificador inválido.');
    return [req.session.id_usuario, id, idLeitura];
}
async function consultar(req, res, next) {
    let c;
    try {
        const p = parametros(req);
        c = await pool.connect();
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const leitura = (await c.query(`SELECT l.titulo,l.arquivado_em,l.destino,l.total_paginas,r.numero,r.status,r.maior_pagina,
            r.data_inicio::text,r.data_conclusao::text,r.ano_conclusao,
            EXISTS(SELECT 1 FROM sessoes_leitura s WHERE s.id_usuario=r.id_usuario AND s.id_leitura=r.id_leitura AND s.estado<>'finalizada') AS sessao_aberta
            FROM livros l JOIN leituras r USING(id_usuario,id_livro)
            WHERE l.id_usuario=$1 AND l.id_livro=$2 AND r.id_leitura=$3`, p)).rows[0];
        if (!leitura) falha('Leitura não encontrada.',404);
        const registros = (await c.query(`SELECT id_registro::text,grupo::text,data::text,quantidade,origem,id_sessao::text,pagina_inicial,pagina_final
            FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 ORDER BY data DESC,id_registro DESC`, [p[0],p[2]])).rows;
        const sessoes = (await c.query(`SELECT id_sessao::text,inicio,fim,duracao_segundos,pagina_inicial,pagina_final,nota,elegivel_ritmo
            FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado='finalizada' ORDER BY inicio DESC,id_sessao DESC`, [p[0],p[2]])).rows;
        await c.query('COMMIT');
        res.set('Cache-Control','no-store').json({ leitura, registros, sessoes });
    } catch(e) { if(c) {try {await c.query('ROLLBACK');} catch(f){c.release(f);c=null;}} erro(e,res,next); }
    finally { if(c)c.release(); }
}
async function transacao(req,res,next,fn) {
    let c;
    try {
        const [u,id,rid] = parametros(req);
        c = await pool.connect(); await c.query('BEGIN');
        const l = (await c.query('SELECT * FROM livros WHERE id_usuario=$1 AND id_livro=$2 FOR UPDATE',[u,id])).rows[0];
        if(!l) falha('Livro não encontrado.',404);
        if(l.arquivado_em || l.destino!=='estante') falha('Restaure o livro para editar o histórico.',409);
        const r = (await c.query(`SELECT *,data_inicio::text AS inicio,data_conclusao::text AS conclusao,
            (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date::text AS hoje
            FROM leituras WHERE id_usuario=$1 AND id_livro=$2 AND id_leitura=$3 FOR UPDATE`,[u,id,rid])).rows[0];
        if(!r) falha('Leitura não encontrada.',404);
        if((await c.query("SELECT 1 FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND estado<>'finalizada'",[u,rid])).rowCount) falha('Finalize a sessão aberta deste ciclo antes de corrigir o histórico.',409);
        const resultado=await fn(c,u,rid,r,req.body || {});
        await c.query('COMMIT'); res.json(resultado);
    } catch(e) {if(c){try{await c.query('ROLLBACK');}catch(f){c.release(f);c=null;}} erro(e,res,next);}
    finally {if(c)c.release();}
}
async function distribuir(req,res,next) {
    return transacao(req,res,next,async(c,u,rid,r,d)=>{
        const grupo=req.params.grupo;
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupo)) falha('Grupo inválido.');
        const rows=(await c.query(`SELECT * FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND grupo=$3 ORDER BY pagina_inicial,id_registro FOR UPDATE`,[u,rid,grupo])).rows;
        if(!rows.length) falha('Registro não encontrado.',404);
        if(rows.some(x=>x.origem!=='manual'||x.id_sessao!=null)) falha('Nesta etapa, apenas registros manuais podem ser redistribuídos.');
        const total=rows.reduce((s,x)=>s+x.quantidade,0);
        let p=rows[0].pagina_inicial;
        if(p==null || rows.some(x=>{const ok=x.pagina_inicial===p && x.pagina_final===p+x.quantidade;p=x.pagina_final;return !ok;})) falha('Este grupo possui lacunas ou limites desconhecidos. A correção estrutural será necessária.',409);
        if(!Array.isArray(d.distribuicao)||!d.distribuicao.length||d.distribuicao.length>366) falha('Informe de 1 a 366 datas.');
        const dias=new Set(); let soma=0;
        for(const x of d.distribuicao) {
            if(!x || typeof x.data!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.data)||x.data<'0001-01-01') falha('Data inválida.');
            const dt=new Date(x.data+'T00:00:00Z');
            if(!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==x.data) falha('Data inválida.');
            if(x.data>r.hoje || (r.inicio&&x.data<r.inicio) || (r.conclusao&&x.data>r.conclusao) || (r.ano_conclusao&&Number(x.data.slice(0,4))>r.ano_conclusao)) falha('Data fora do período da leitura.');
            if(dias.has(x.data)||!Number.isInteger(x.quantidade)||x.quantidade<1||x.quantidade>total) falha('Use datas distintas e quantidades positivas.');
            dias.add(x.data); soma+=x.quantidade;
        }
        if(soma!==total) falha('A soma deve ser exatamente '+total+' páginas.');
        // Mantém o grupo, a quantidade e o intervalo original. Só muda a distribuição diária.
        await c.query('DELETE FROM registros_paginas WHERE id_usuario=$1 AND id_leitura=$2 AND grupo=$3',[u,rid,grupo]);
        p=rows[0].pagina_inicial;
        for(const x of [...d.distribuicao].sort((a,b)=>a.data.localeCompare(b.data))) {
            await c.query(`INSERT INTO registros_paginas(id_usuario,id_leitura,grupo,data,quantidade,origem,pagina_inicial,pagina_final)
                VALUES($1,$2,$3,$4,$5,'manual',$6,$7)`,[u,rid,grupo,x.data,x.quantidade,p,p+x.quantidade]);
            p+=x.quantidade;
        }
        return {mensagem:'Distribuição salva. O progresso foi preservado.'};
    });
}
async function corrigirSessao(req,res,next) {
    return transacao(req,res,next,async(c,u,rid,r,d)=>{
        const sid=req.params.idSessao;
        if(!idValido(sid)) falha('Sessão inválida.');
        const s=(await c.query('SELECT * FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND id_sessao=$3 FOR UPDATE',[u,rid,sid])).rows[0];
        if(!s) falha('Sessão não encontrada.',404);
        if(s.estado!=='finalizada') falha('Finalize a sessão primeiro.',409);
        if(d.acao==='nota') {
            if(typeof d.nota!=='string'||d.nota.includes('\0')) falha('Anotação inválida.');
            await c.query('UPDATE sessoes_leitura SET nota=$4 WHERE id_usuario=$1 AND id_leitura=$2 AND id_sessao=$3',[u,rid,sid,d.nota.trim()||null]);
            return {mensagem:'Anotação salva.'};
        }
        if(d.acao!=='excluir'||d.confirmar!==true) falha('Confirme a exclusão da sessão.');
        // A origem continua sendo sessão, mas o vínculo é removido. Páginas e progresso permanecem.
        await c.query('UPDATE registros_paginas SET id_sessao=NULL,atualizado_em=now() WHERE id_usuario=$1 AND id_leitura=$2 AND id_sessao=$3',[u,rid,sid]);
        await c.query('DELETE FROM rascunhos_finalizacao_sessao WHERE id_usuario=$1 AND id_sessao=$2',[u,sid]);
        await c.query('DELETE FROM segmentos_sessao WHERE id_usuario=$1 AND id_sessao=$2',[u,sid]);
        await c.query('DELETE FROM sessoes_leitura WHERE id_usuario=$1 AND id_leitura=$2 AND id_sessao=$3',[u,rid,sid]);
        return {mensagem:'Sessão excluída. As páginas e o progresso foram preservados.'};
    });
}
module.exports={consultar,distribuir,corrigirSessao};
