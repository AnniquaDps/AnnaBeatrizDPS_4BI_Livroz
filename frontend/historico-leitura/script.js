const API = 'http://localhost:3000/api/livros';
const el = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const id = params.get('id');
const leitura = params.get('leitura');
const rota = '/' + encodeURIComponent(id || '') + '/leituras/' + encodeURIComponent(leitura || '') + '/historico';
let dados, ocupado = false, executarModal;

async function api(path = '', method = 'GET', body) {
    const r = await fetch(API + rota + path, { method, credentials: 'include', cache: 'no-store',
        ...(body === undefined ? {} : { headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) }) });
    if (r.status === 401) { location.href = '../login/index.html'; throw new Error('Sessão expirada.'); }
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(json?.mensagem || 'Erro ' + r.status);
    return json;
}
function criar(tag, texto, pai) {
    const n = document.createElement(tag);
    if (texto != null) n.textContent = texto;
    if (pai) pai.append(n);
    return n;
}
function botao(pai, titulo, fn, classe) {
    const b = criar('button', titulo, pai); b.type = 'button'; b.onclick = fn;
    if (classe) b.className = classe;
    return b;
}
function data(d) { return d ? d.slice(0,10).split('-').reverse().join('/') : 'Não informada'; }
function tempo(v) {
    const s = Math.max(0, Math.floor(Number(v)||0));
    return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function agrupar(lista, chave) {
    const grupos = new Map();
    for (const r of lista) {
        const k = r[chave];
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(r);
    }
    return grupos;
}
function origem(r) { return r.origem === 'manual' ? 'Manual' : r.id_sessao ? 'Sessão' : 'Sessão excluída (páginas preservadas)'; }
function abrir(titulo, instrucao, montar, fn, rotulo = 'Salvar') {
    el('modal-titulo').textContent = titulo; el('instrucao').textContent = instrucao;
    el('campos').replaceChildren(); el('erro').textContent = ''; el('salvar').textContent = rotulo;
    executarModal = fn; montar(el('campos')); el('modal').showModal();
}
el('cancelar').onclick = () => { if (!ocupado) el('modal').close(); };
el('modal').addEventListener('cancel', e => { if (ocupado) e.preventDefault(); });
el('form').onsubmit = async e => {
    e.preventDefault(); if (ocupado) return;
    ocupado = true; el('salvar').disabled = true; el('cancelar').disabled = true; el('erro').textContent = '';
    try {
        const r = await executarModal(); el('modal').close(); await carregar(r.mensagem);
    } catch (e) { el('erro').textContent = e.message; }
    finally { ocupado = false; el('salvar').disabled = false; el('cancelar').disabled = false; }
};
function distribuir(grupo, registros) {
    const total = registros.reduce((s,r)=>s+r.quantidade,0);
    const linhas = [];
    abrir('Distribuir páginas', 'Distribua exatamente '+total+' páginas entre datas diferentes. O progresso não será alterado.', pai => {
        const contador = criar('p','',pai);
        const lista = criar('div',null,pai);
        function atualizar() { contador.textContent = 'Distribuídas: '+linhas.reduce((s,l)=>s+(l.q.valueAsNumber||0),0)+' / '+total; }
        function adicionar(d = '', q = '') {
            const box = criar('div',null,lista); box.className = 'linha';
            const ld = criar('label','Data',box); const dia = criar('input',null,ld); dia.type='date'; dia.required=true; dia.value=d;
            dia.min=dados.leitura.data_inicio||'0001-01-01';
            dia.max=dados.leitura.data_conclusao||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
            const lq=criar('label','Quantidade',box); const qtd=criar('input',null,lq); qtd.type='number'; qtd.min=1; qtd.max=total; qtd.step=1; qtd.required=true; qtd.value=q;
            const linha={dia,q:qtd}; linhas.push(linha); qtd.oninput=atualizar;
            botao(box,'Remover data',()=>{linhas.splice(linhas.indexOf(linha),1);box.remove();atualizar();}); atualizar();
        }
        for (const [d,rs] of agrupar(registros,'data')) adicionar(d,rs.reduce((s,r)=>s+r.quantidade,0));
        botao(pai,'Adicionar data',()=>adicionar());
    }, () => api('/grupos/'+encodeURIComponent(grupo),'PATCH',{distribuicao:linhas.map(l=>({data:l.dia.value,quantidade:l.q.valueAsNumber}))}));
}
function editarNota(s) {
    let campo;
    abrir('Editar anotação','A duração e as páginas serão preservadas.',pai=>{
        const label=criar('label','Anotação',pai); campo=criar('textarea',null,label); campo.rows=5; campo.value=s.nota||'';
    },()=>api('/sessoes/'+encodeURIComponent(s.id_sessao),'PATCH',{acao:'nota',nota:campo.value}));
}
function excluirSessao(s) {
    let confirmar;
    abrir('Excluir sessão','O tempo, a anotação e a sessão serão excluídos. As páginas registradas e o progresso serão preservados. Esta ação não pode ser desfeita.',pai=>{
        const label=criar('label',null,pai); confirmar=criar('input',null,label); confirmar.type='checkbox'; confirmar.required=true; label.append(' Confirmo a exclusão da sessão.');
    },()=>api('/sessoes/'+encodeURIComponent(s.id_sessao),'PATCH',{acao:'excluir',confirmar:confirmar.checked}),'Excluir sessão');
}
function render() {
    const {leitura:l,registros,sessoes}=dados;
    const editar=!l.arquivado_em&&l.destino==='estante'&&!l.sessao_aberta;
    el('titulo').textContent=l.titulo+' · Leitura '+l.numero;
    el('resumo').textContent='Progresso registrado: '+l.maior_pagina+' · Páginas contabilizadas: '+registros.reduce((s,r)=>s+r.quantidade,0);
    el('restricao').textContent=editar?'':l.sessao_aberta?'Finalize a sessão aberta deste ciclo antes de corrigir.':'Histórico disponível somente para consulta.';
    const dias=el('dias'); dias.replaceChildren();
    for (const [d,rs] of agrupar(registros,'data')) {
        const item=criar('details',null,dias); criar('summary',data(d)+' · '+rs.reduce((s,r)=>s+r.quantidade,0)+' páginas',item);
        for(const r of rs) criar('p',origem(r)+' · '+r.quantidade+' páginas',item);
    }
    if(!registros.length) criar('p','Nenhuma página contabilizada.',dias);
    const grupos=el('registros'); grupos.replaceChildren();
    for(const [g,rs] of agrupar(registros,'grupo')) {
        const a=criar('article',null,grupos); criar('h3',origem(rs[0])+' · '+rs.reduce((s,r)=>s+r.quantidade,0)+' páginas',a);
        for(const r of rs) criar('p',data(r.data)+' · '+r.quantidade+' páginas'+(r.pagina_inicial!=null&&r.pagina_final!=null?' ('+r.pagina_inicial+' → '+r.pagina_final+')':''),a);
        if(editar&&rs.every(r=>r.origem==='manual'&&!r.id_sessao)) botao(a,'Distribuir / corrigir datas',()=>distribuir(g,rs));
    }
    if(!registros.length) criar('p','Nenhum registro.',grupos);
    const lista=el('sessoes'); lista.replaceChildren(); let paginas=0,segundos=0;
    for(const s of sessoes) {
        const a=criar('article',null,lista); criar('h3',new Date(s.inicio).toLocaleString('pt-BR'),a);
        criar('p',tempo(s.duracao_segundos)+' · Página '+s.pagina_inicial+' → '+s.pagina_final,a);
        criar('p',s.elegivel_ritmo?'Incluída no ritmo':'Não incluída no ritmo',a);
        if(s.nota){const d=criar('details',null,a);criar('summary','Anotação',d);criar('p',s.nota,d);}
        if(editar){botao(a,'Editar anotação',()=>editarNota(s));botao(a,'Excluir sessão',()=>excluirSessao(s),'perigo');}
        if(s.elegivel_ritmo){paginas+=s.pagina_final-s.pagina_inicial;segundos+=Number(s.duracao_segundos);}
    }
    if(!sessoes.length) criar('p','Nenhuma sessão finalizada.',lista);
    el('ritmo').textContent=paginas&&segundos?'Ritmo médio: '+(paginas*3600/segundos).toFixed(1)+' páginas/hora':'Ainda não há sessões elegíveis para o ritmo.';
    const indicadores=el('indicadores'); indicadores.replaceChildren();
    const totalTempo=sessoes.reduce((sum,s)=>sum+Math.max(0,Number(s.duracao_segundos)||0),0);
    for(const [rotulo,valor] of [['Tempo das sessões',tempo(totalTempo)],['Páginas contabilizadas',registros.reduce((sum,r)=>sum+Number(r.quantidade),0)],['Sessões finalizadas',sessoes.length],['Ritmo médio',paginas&&segundos?(paginas*3600/segundos).toFixed(1)+' pág/h':'—']]) {
        const card=criar('div',null,indicadores); criar('span',rotulo,card); criar('strong',valor,card);
    }
    el('conteudo').hidden=false;
}
async function carregar(msg='') {
    el('mensagem').textContent='Carregando histórico...';
    try {
        if(!/^[1-9]\d*$/.test(id||'')||!/^[1-9]\d*$/.test(leitura||'')) throw new Error('Identificador inválido. Volte à ficha do livro.');
        el('voltar').href='../livro/index.html?id='+encodeURIComponent(id);
        dados=await api();render();el('mensagem').textContent=msg;
    } catch(e) {el('conteudo').hidden=true;el('mensagem').textContent=e.message;}
}
carregar();

el('sair').addEventListener('click',async()=>{if(ocupado||!confirm('Sair da conta?'))return; ocupado=true; try{const r=await fetch('http://localhost:3000/api/auth/logout',{method:'POST',credentials:'include'});if(!r.ok)throw new Error('Não foi possível sair da conta.');location.href='../login/index.html';}catch(e){el('mensagem').textContent=e.message;}finally{ocupado=false;}});
