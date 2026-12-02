const { pool } = require('../db.js');
const fixos = { semanal: 'week', mensal: 'month', anual: 'year' };
const erro = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });
const idValido = v => /^\d{1,18}$/.test(String(v)) && String(v) !== '0';
const dataValida = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;

async function transacao(req, res, next, fn) {
    let c;
    try {
        c = await pool.connect();
        await c.query('BEGIN');
        const u = req.session.id_usuario;
        // Serializa operações de objetivos da mesma conta, inclusive criação de ciclos.
        await c.query('SELECT id_usuario FROM usuarios WHERE id_usuario=$1 FOR UPDATE', [u]);
        const { rows: [d] } = await c.query("SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS hoje");
        const resultado = await fn(c, u, d.hoje);
        await c.query('COMMIT');
        res.set('Cache-Control','no-store');
        res.status(resultado.status || 200).json(resultado.dados);
    } catch (e) {
        if (c) await c.query('ROLLBACK').catch(() => {});
        if (e.status) res.status(e.status).json({ mensagem:e.message });
        else next(e);
    } finally { if (c) c.release(); }
}

async function limites(c, periodo, hoje) {
    const unidade = fixos[periodo];
    const { rows:[r] } = await c.query(`SELECT date_trunc($1::text,$2::date::timestamp)::date::text AS inicio,
      (date_trunc($1::text,$2::date::timestamp) + ('1 ' || $1::text)::interval - interval '1 day')::date::text AS fim`, [unidade,hoje]);
    return r;
}

async function validar(c,u,d,hoje) {
    if (typeof d.nome !== 'string' || !d.nome.trim() || d.nome.trim().length > 120) throw erro('Informe um nome de até 120 caracteres.');
    if (!['livros','paginas'].includes(d.tipo) || !Number.isInteger(d.meta) || d.meta < 1 || d.meta > 1000000000) throw erro('Tipo ou quantidade da meta inválidos.');
    if (!['semanal','mensal','anual','personalizado','sem_prazo'].includes(d.periodo)) throw erro('Período inválido.');
    if (!['primeiras','releituras','ambas'].includes(d.incluir_leituras)) throw erro('Seleção de leituras inválida.');
    if (d.tipo === 'paginas' && !['registros','livros_concluidos'].includes(d.metodo_paginas)) throw erro('Escolha o método de contagem de páginas.');
    if (typeof d.recorrente !== 'boolean' || typeof d.retroativo !== 'boolean' || (d.recorrente && !fixos[d.periodo])) throw erro('Recorrência ou retroatividade inválida.');
    let inicio, fim;
    if (fixos[d.periodo]) ({inicio,fim} = await limites(c,d.periodo,hoje));
    else {
        inicio = d.data_inicio || hoje;
        fim = d.periodo === 'sem_prazo' ? null : d.data_fim;
        if (!dataValida(inicio) || (d.periodo === 'personalizado' && (!dataValida(fim) || fim < inicio || fim < hoje))) throw erro('Informe datas válidas; o fim não pode estar no passado.');
    }
    const filtros = {};
    for (const [campo,tabela,coluna] of [['ids_autores','autores','id_autor'],['ids_categorias','categorias','id_categoria']]) {
        const valores = d[campo] ?? [];
        if (!Array.isArray(valores) || valores.length > 100 || !valores.every(idValido)) throw erro('Filtros inválidos.');
        const ids = [...new Set(valores.map(String))];
        const {rowCount} = await c.query(`SELECT ${coluna} FROM ${tabela} WHERE id_usuario=$1 AND ${coluna}=ANY($2::bigint[])`,[u,ids]);
        if (rowCount !== ids.length) throw erro('Autor ou categoria não pertence à sua conta.');
        filtros[campo] = ids;
    }
    return {...d,nome:d.nome.trim(),inicio,fim,metodo_paginas:d.tipo==='paginas'?d.metodo_paginas:null,...filtros};
}

async function gravarFiltros(c,u,id,d) {
    for (const [tabela,coluna,ids] of [['objetivo_autores','id_autor',d.ids_autores],['objetivo_categorias','id_categoria',d.ids_categorias]]) {
        await c.query(`DELETE FROM ${tabela} WHERE id_usuario=$1 AND id_objetivo=$2`,[u,id]);
        await c.query(`INSERT INTO ${tabela}(id_usuario,id_objetivo,${coluna}) SELECT $1,$2,unnest($3::bigint[])`,[u,id,ids]);
    }
}

async function novoCiclo(c,u,o,inicio,fim) {
    const {rows:[r]} = await c.query(`INSERT INTO objetivo_ciclos(id_usuario,id_objetivo,inicio,fim,meta)
      VALUES($1,$2,$3,$4,$5) RETURNING *,inicio::text AS inicio,fim::text AS fim`,[u,o.id_objetivo,inicio,fim,o.meta]);
    return r;
}

// OR dentro de cada tipo de filtro; AND entre autores e categorias.
// Livros contam ciclos concluídos, não cópias físicas.
async function calcular(c,u,o,k,hoje) {
    const {rows:[r]} = await c.query(`WITH limites AS (
      SELECT CASE WHEN o.retroativo THEN $3::date ELSE greatest($3::date,(o.criado_em AT TIME ZONE 'America/Sao_Paulo')::date) END AS inicio,
        $4::date AS fim, $5::date AS hoje, o.tipo,o.metodo_paginas,o.incluir_leituras
      FROM objetivos o WHERE o.id_usuario=$1 AND o.id_objetivo=$2
    ), elegiveis AS (
      SELECT r.*,l.total_paginas FROM leituras r JOIN livros l USING(id_usuario,id_livro) CROSS JOIN limites x
      WHERE r.id_usuario=$1
      AND (x.incluir_leituras='ambas' OR (x.incluir_leituras='primeiras' AND r.numero=1) OR (x.incluir_leituras='releituras' AND r.numero>1))
      AND (NOT EXISTS(SELECT 1 FROM objetivo_autores a WHERE a.id_usuario=$1 AND a.id_objetivo=$2)
        OR EXISTS(SELECT 1 FROM objetivo_autores a JOIN obra_autores b USING(id_usuario,id_autor) WHERE a.id_usuario=$1 AND a.id_objetivo=$2 AND b.id_obra=l.id_obra))
      AND (NOT EXISTS(SELECT 1 FROM objetivo_categorias a WHERE a.id_usuario=$1 AND a.id_objetivo=$2)
        OR EXISTS(SELECT 1 FROM objetivo_categorias a JOIN obra_categorias b USING(id_usuario,id_categoria) WHERE a.id_usuario=$1 AND a.id_objetivo=$2 AND b.id_obra=l.id_obra))
    ), concluidas AS (
      SELECT e.* FROM elegiveis e CROSS JOIN limites x WHERE e.status='concluida' AND (
        (e.data_conclusao>=x.inicio AND e.data_conclusao<=x.hoje AND (x.fim IS NULL OR e.data_conclusao<=x.fim))
        OR (e.data_conclusao IS NULL AND e.ano_conclusao BETWEEN 1 AND 9999
          AND make_date(e.ano_conclusao,1,1)>=x.inicio
          AND e.ano_conclusao<=extract(year FROM x.hoje)
          AND (x.fim IS NULL OR make_date(e.ano_conclusao,12,31)<=x.fim)))
    ) SELECT CASE WHEN x.tipo='livros' THEN (SELECT count(*) FROM concluidas)
      WHEN x.metodo_paginas='livros_concluidos' THEN (SELECT coalesce(sum(total_paginas),0) FROM concluidas)
      ELSE (SELECT coalesce(sum(p.quantidade),0) FROM registros_paginas p JOIN elegiveis e USING(id_usuario,id_leitura)
        WHERE p.id_usuario=$1 AND p.data>=x.inicio AND p.data<=x.hoje AND (x.fim IS NULL OR p.data<=x.fim)) END AS realizado
      FROM limites x`,[u,o.id_objetivo,k.inicio,k.fim,hoje]);
    const valor = Number(r.realizado);
    if (!Number.isSafeInteger(valor) || valor > 2147483647) throw erro('Progresso excede o limite do banco.',409);
    return valor;
}

async function detalhes(c,u,id) {
    const {rows:[o]} = await c.query(`SELECT o.*,o.data_inicio::text AS data_inicio,o.data_fim::text AS data_fim,
      coalesce((SELECT json_agg(json_build_object('id',a.id_autor::text,'nome',a.nome) ORDER BY a.nome) FROM objetivo_autores f JOIN autores a USING(id_usuario,id_autor) WHERE f.id_usuario=o.id_usuario AND f.id_objetivo=o.id_objetivo),'[]') AS autores,
      coalesce((SELECT json_agg(json_build_object('id',a.id_categoria::text,'nome',a.nome) ORDER BY a.nome) FROM objetivo_categorias f JOIN categorias a USING(id_usuario,id_categoria) WHERE f.id_usuario=o.id_usuario AND f.id_objetivo=o.id_objetivo),'[]') AS categorias
      FROM objetivos o WHERE o.id_usuario=$1 AND o.id_objetivo=$2 FOR UPDATE OF o`,[u,id]);
    if (!o) throw erro('Objetivo não encontrado.',404);
    return o;
}

async function ciclos(c,u,id) {
    const {rows} = await c.query(`SELECT oc.*,oc.inicio::text AS inicio,oc.fim::text AS fim FROM objetivo_ciclos oc WHERE oc.id_usuario=$1 AND oc.id_objetivo=$2 ORDER BY oc.inicio DESC`,[u,id]);
    return rows;
}

async function fechar(c,u,o,k,realizado,motivo) {
    const snapshot = {nome:o.nome,tipo:o.tipo,metodo_paginas:o.metodo_paginas,incluir_leituras:o.incluir_leituras,retroativo:o.retroativo,autores:o.autores,categorias:o.categorias,periodo:o.periodo,meta:k.meta,realizado,motivo};
    await c.query(`UPDATE objetivo_ciclos SET realizado=$3,encerrado_em=now(),snapshot=$4::jsonb WHERE id_usuario=$1 AND id_ciclo=$2 AND encerrado_em IS NULL`,[u,k.id_ciclo,realizado,JSON.stringify(snapshot)]);
}

// Renovação sob demanda: fecha ciclos vencidos e abre os períodos seguintes.
async function sincronizar(c,u,o,hoje) {
    let lista = await ciclos(c,u,o.id_objetivo);
    if (o.arquivado_em) return lista;
    let k = lista.find(x=>!x.encerrado_em);
    if (!k && !lista.length) k = await novoCiclo(c,u,o,o.data_inicio,o.data_fim);
    // Se a recorrência foi desativada, não criar ciclos após encerramento.
    if (!k && lista.length && o.recorrente && fixos[o.periodo] && lista[0].fim && lista[0].fim < hoje && lista[0].snapshot?.motivo === 'prazo') {
        const {rows:[d]}=await c.query('SELECT ($1::date+1)::text AS inicio',[lista[0].fim]);
        const l=await limites(c,o.periodo,d.inicio); k=await novoCiclo(c,u,o,d.inicio,l.fim);
    }
    while (k) {
        const realizado = await calcular(c,u,o,k,hoje);
        if (!k.fim || k.fim >= hoje) {
            await c.query('UPDATE objetivo_ciclos SET realizado=$3 WHERE id_usuario=$1 AND id_ciclo=$2 AND realizado IS DISTINCT FROM $3',[u,k.id_ciclo,realizado]);
            break;
        }
        await fechar(c,u,o,k,realizado,'prazo');
        if (!o.recorrente) break;
        const {rows:[d]}=await c.query('SELECT ($1::date+1)::text AS inicio',[k.fim]);
        const l=await limites(c,o.periodo,d.inicio);
        k=await novoCiclo(c,u,o,d.inicio,l.fim);
    }
    return ciclos(c,u,o.id_objetivo);
}

function listar(req,res,next) { return transacao(req,res,next,async(c,u,hoje)=>{
    const {rows}=await c.query('SELECT id_objetivo FROM objetivos WHERE id_usuario=$1 ORDER BY id_objetivo DESC',[u]);
    const objetivos=[];
    for (const {id_objetivo} of rows) {const o=await detalhes(c,u,id_objetivo); objetivos.push({...o,ciclos:await sincronizar(c,u,o,hoje)});}
    return {dados:{hoje,objetivos}};
}); }

function criar(req,res,next) { return transacao(req,res,next,async(c,u,hoje)=>{
    const d=await validar(c,u,req.body||{},hoje);
    const {rows:[o]}=await c.query(`INSERT INTO objetivos(id_usuario,nome,tipo,meta,periodo,data_inicio,data_fim,recorrente,metodo_paginas,incluir_leituras,retroativo)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id_objetivo`,[u,d.nome,d.tipo,d.meta,d.periodo,d.inicio,d.fim,d.recorrente,d.metodo_paginas,d.incluir_leituras,d.retroativo]);
    await gravarFiltros(c,u,o.id_objetivo,d);
    await sincronizar(c,u,await detalhes(c,u,o.id_objetivo),hoje);
    return {status:201,dados:{id_objetivo:o.id_objetivo,mensagem:'Objetivo criado.'}};
}); }

function alterar(req,res,next) { return transacao(req,res,next,async(c,u,hoje)=>{
    const id=req.params.id;if(!idValido(id)) throw erro('ID inválido.');
    const o=await detalhes(c,u,id), lista=await sincronizar(c,u,o,hoje), k=lista.find(x=>!x.encerrado_em);
    const d=req.body||{};
    if(o.arquivado_em) throw erro('Objetivo arquivado é somente para consulta.',409);
    if(d.acao==='editar') {
        if(!k) throw erro('Objetivo encerrado.',409);
        if(typeof d.nome!=='string'||!d.nome.trim()||d.nome.trim().length>120||typeof d.recorrente!=='boolean'||(d.recorrente&&!fixos[o.periodo])) throw erro('Nome ou recorrência inválida.');
        await c.query('UPDATE objetivos SET nome=$3,recorrente=$4 WHERE id_usuario=$1 AND id_objetivo=$2',[u,id,d.nome.trim(),d.recorrente]);
    } else if(d.acao==='configurar') {
        if(!k||lista.length!==1||k.realizado!==0) throw erro('Configuração bloqueada: já existe progresso ou histórico.',409);
        const v=await validar(c,u,d,hoje);
        await c.query(`UPDATE objetivos SET nome=$3,tipo=$4,meta=$5,periodo=$6,data_inicio=$7,data_fim=$8,recorrente=$9,metodo_paginas=$10,incluir_leituras=$11,retroativo=$12 WHERE id_usuario=$1 AND id_objetivo=$2`,[u,id,v.nome,v.tipo,v.meta,v.periodo,v.inicio,v.fim,v.recorrente,v.metodo_paginas,v.incluir_leituras,v.retroativo]);
        await gravarFiltros(c,u,id,v);
        await c.query('UPDATE objetivo_ciclos SET inicio=$3,fim=$4,meta=$5 WHERE id_usuario=$1 AND id_ciclo=$2',[u,k.id_ciclo,v.inicio,v.fim,v.meta]);
        await sincronizar(c,u,await detalhes(c,u,id),hoje);
    } else if(d.acao==='arquivar'||d.acao==='encerrar') {
        if(d.confirmar!==true) throw erro('Confirme a operação.');
        if(d.acao==='encerrar'&&!k) throw erro('Objetivo já encerrado.',409);
        if(k) await fechar(c,u,o,k,k.realizado,d.acao==='arquivar'?'arquivado':'manual');
        await c.query('UPDATE objetivos SET recorrente=false,arquivado_em=CASE WHEN $3 THEN now() ELSE arquivado_em END WHERE id_usuario=$1 AND id_objetivo=$2',[u,id,d.acao==='arquivar']);
    } else throw erro('Ação inválida.');
    return {dados:{mensagem:'Objetivo atualizado.'}};
}); }

function excluir(req,res,next) { return transacao(req,res,next,async(c,u,hoje)=>{
    const id=req.params.id;if(!idValido(id)) throw erro('ID inválido.');
    const o=await detalhes(c,u,id), lista=await sincronizar(c,u,o,hoje);
    if(o.arquivado_em||lista.some(k=>k.encerrado_em||k.realizado>0)) throw erro('Só é possível excluir objetivos sem progresso e sem histórico.',409);
    await c.query('DELETE FROM objetivo_ciclos WHERE id_usuario=$1 AND id_objetivo=$2',[u,id]);
    await gravarFiltros(c,u,id,{ids_autores:[],ids_categorias:[]});
    await c.query('DELETE FROM objetivos WHERE id_usuario=$1 AND id_objetivo=$2',[u,id]);
    return {dados:{mensagem:'Objetivo excluído.'}};
}); }
module.exports={listar,criar,alterar,excluir};
