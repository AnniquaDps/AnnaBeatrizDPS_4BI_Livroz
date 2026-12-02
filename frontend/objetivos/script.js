const API='http://localhost:3000/api';
const el=id=>document.getElementById(id);
const f=el('formulario');
const campo=n=>f.elements.namedItem(n);
let objetivos=[],hoje='',aba='ativos',editando=null,modo='novo',ocupado=false,alterado=false;
let catalogo={autores:[],categorias:[]};
const fixo=p=>['semanal','mensal','anual'].includes(p);
const data=d=>d?d.slice(0,10).split('-').reverse().join('/'):'Sem prazo';
const numero=n=>Number(n).toLocaleString('pt-BR');
async function api(path,method='GET',dados){
    const r=await fetch(API+path,{method,credentials:'include',cache:'no-store',...(dados===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)})});
    if(r.status===401){location.href='../login/index.html';throw new Error('Sessão expirada.');}
    const j=await r.json().catch(()=>null);
    if(!r.ok||!j)throw new Error(j?.mensagem||`Resposta inesperada da API (${r.status}). Confira o BackEnd.`);
    return j;
}
function texto(tag,t,p,classe){const e=document.createElement(tag);e.textContent=t;if(classe)e.className=classe;p.append(e);return e;}
function botao(t,fn,p){const b=texto('button',t,p);b.type='button';b.onclick=fn;return b;}
async function carregar(){const r=await api('/objetivos');objetivos=r.objetivos;hoje=r.hoje;render();}
async function executar(fn){if(ocupado)return;ocupado=true;try{const r=await fn();await carregar();el('mensagem').textContent=r?.mensagem||'';}catch(e){el('mensagem').textContent=e.message;}finally{ocupado=false;}}
function cartao(o,k){
    const s=k.snapshot||o, artigo=document.createElement('article');artigo.className='objetivo';el('lista').append(artigo);
    const unidade=(s.tipo||o.tipo)==='livros'?'livros':'páginas';
    const atingido=k.realizado>=k.meta;
    texto('p',`${s.periodo||o.periodo} · ${data(k.inicio)} a ${data(k.fim)}`,artigo);
    texto('h3',s.nome||o.nome,artigo);
    texto('strong',`${numero(k.realizado)} / ${numero(k.meta)} ${unidade}`,artigo);
    const progresso=document.createElement('progress');progresso.max=k.meta;progresso.value=Math.min(k.realizado,k.meta);progresso.setAttribute('aria-label','Progresso do objetivo');artigo.append(progresso);
    texto('p',`${Math.min(100,Math.floor(k.realizado/k.meta*100))}% · ${atingido?`Meta alcançada${k.excedente?` · Excedente: ${numero(k.excedente)} ${unidade}`:''}`:`Faltam ${numero(k.meta-k.realizado)} ${unidade}`}`,artigo,'estado');
    const estado=k.encerrado_em?(atingido?'Encerrado · alcançado':'Encerrado · não alcançado'):k.inicio>hoje?'Ainda não iniciado':o.recorrente?'Recorrente':'Meta única';
    texto('p',estado,artigo);
    if(s.autores?.length)texto('p','Autores: '+s.autores.map(a=>a.nome).join(', '),artigo);
    if(s.categorias?.length)texto('p','Categorias: '+s.categorias.map(a=>a.nome).join(', '),artigo);
    if(s.incluir_leituras)texto('p','Leituras: '+({ambas:'primeiras e releituras',primeiras:'primeiras',releituras:'releituras'}[s.incluir_leituras]),artigo);
    if(s.metodo_paginas)texto('p',s.metodo_paginas==='registros'?'Páginas registradas':'Páginas de livros concluídos',artigo);
    if(o.arquivado_em)return;
    const a=document.createElement('div');a.className='acoes';artigo.append(a);
    if(!k.encerrado_em){
        botao('Editar',()=>abrir(o,k.realizado===0&&o.ciclos.length===1?'configurar':'editar'),a);
        botao('Encerrar',()=>operacao(o,'encerrar','Encerrar o objetivo e congelar este resultado? A recorrência será desativada.'),a);
        if(k.realizado===0&&o.ciclos.length===1)botao('Excluir',()=>{if(confirm('Excluir definitivamente o objetivo sem progresso?'))executar(()=>api('/objetivos/'+o.id_objetivo,'DELETE'));},a);
    }
    if(!k.encerrado_em||!o.ciclos.some(x=>!x.encerrado_em))botao('Arquivar',()=>operacao(o,'arquivar','Arquivar o objetivo? O resultado será preservado e a recorrência desativada.'),a);
}
function operacao(o,acao,mensagem){if(confirm(mensagem))executar(()=>api('/objetivos/'+o.id_objetivo,'PATCH',{acao,confirmar:true}));}
function render(){el('lista').replaceChildren();let n=0;for(const o of objetivos){
    if(aba==='arquivados'){if(o.arquivado_em)for(const k of o.ciclos){cartao(o,k);n++;}continue;}
    if(o.arquivado_em)continue;
    for(const k of o.ciclos){if((aba==='ativos'&&!k.encerrado_em)||(aba==='historico'&&k.encerrado_em)){cartao(o,k);n++;}}
}if(!n)texto('p','Nenhum objetivo nesta aba.',el('lista'));}
function filtros(tipo,selecionados){const p=el(tipo);p.replaceChildren();if(!catalogo[tipo].length)texto('p','Nenhum cadastrado.',p);for(const item of catalogo[tipo]){const l=document.createElement('label');const c=document.createElement('input');c.type='checkbox';c.name='ids_'+tipo;c.value=item.id;c.checked=selecionados.includes(String(item.id));l.append(c,document.createTextNode(' '+item.nome));p.append(l);}}
function atualizarCampos(){
    const p=editando&&modo==='editar'?editando.periodo:campo('periodo').value;
    el('estrutura').hidden=modo==='editar';
    for(const c of el('estrutura').querySelectorAll('input,select'))c.disabled=modo==='editar';
    el('metodo').hidden=campo('tipo').value!=='paginas';campo('metodo_paginas').disabled=modo==='editar'||el('metodo').hidden;
    el('inicio-campo').hidden=fixo(p);el('fim-campo').hidden=p!=='personalizado';
    campo('data_inicio').disabled=modo==='editar'||fixo(p);campo('data_inicio').required=!campo('data_inicio').disabled;
    campo('data_fim').disabled=modo==='editar'||p!=='personalizado';campo('data_fim').required=!campo('data_fim').disabled;
    el('recorrencia').hidden=!fixo(p);campo('recorrente').disabled=!fixo(p);if(!fixo(p))campo('recorrente').checked=false;
    el('periodo-ajuda').textContent=fixo(p)?'Usa o período de calendário atual (semana iniciada na segunda-feira).':'Informe as datas desejadas.';
}
async function abrir(o=null,m='novo'){
    if(ocupado)return;ocupado=true;
    try{if(!hoje)await carregar();if(m!=='editar'){const [a,c]=await Promise.all([api('/catalogo/autores'),api('/catalogo/categorias')]);catalogo={autores:a,categorias:c};}
        editando=o;modo=m;f.reset();el('titulo-modal').textContent=o?'Editar objetivo':'Novo objetivo';el('erro-modal').textContent='';
        for(const n of ['nome','tipo','meta','periodo','metodo_paginas','incluir_leituras'])if(o&&o[n]!=null)campo(n).value=o[n];
        campo('data_inicio').value=o?.data_inicio||hoje;campo('data_fim').value=o?.data_fim||hoje;campo('data_fim').min=hoje;
        campo('retroativo').checked=o?.retroativo||false;campo('recorrente').checked=o?.recorrente||false;
        filtros('autores',(o?.autores||[]).map(x=>String(x.id)));filtros('categorias',(o?.categorias||[]).map(x=>String(x.id)));
        atualizarCampos();alterado=false;el('modal').showModal();
    }catch(e){el('mensagem').textContent=e.message;}finally{ocupado=false;}
}
function fechar(){if(ocupado)return;if(alterado&&!confirm('Descartar alterações não salvas?'))return;el('modal').close();}
el('fechar').onclick=fechar;el('cancelar').onclick=fechar;el('modal').addEventListener('cancel',e=>{e.preventDefault();fechar();});
f.addEventListener('input',()=>{alterado=true;atualizarCampos();});
f.onsubmit=async e=>{e.preventDefault();if(ocupado)return;ocupado=true;el('salvar').disabled=true;try{
    const d={nome:campo('nome').value,recorrente:campo('recorrente').checked};
    if(modo!=='editar')Object.assign(d,{tipo:campo('tipo').value,meta:campo('meta').valueAsNumber,periodo:campo('periodo').value,metodo_paginas:campo('metodo_paginas').value,incluir_leituras:campo('incluir_leituras').value,data_inicio:campo('data_inicio').value,data_fim:campo('data_fim').value,retroativo:campo('retroativo').checked,ids_autores:[...f.querySelectorAll('[name="ids_autores"]:checked')].map(c=>c.value),ids_categorias:[...f.querySelectorAll('[name="ids_categorias"]:checked')].map(c=>c.value)});
    const r=editando?await api('/objetivos/'+editando.id_objetivo,'PATCH',{...d,acao:modo}):await api('/objetivos','POST',d);
    alterado=false;el('modal').close();aba='ativos';atualizarAbas();await carregar();el('mensagem').textContent=r.mensagem;
}catch(e){if(el('modal').open)el('erro-modal').textContent=e.message;else el('mensagem').textContent=e.message;}finally{ocupado=false;el('salvar').disabled=false;}};
function atualizarAbas(){document.querySelectorAll('[data-aba]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.aba===aba)));}
document.querySelectorAll('[data-aba]').forEach(b=>b.onclick=()=>{aba=b.dataset.aba;atualizarAbas();render();});
el('novo').onclick=()=>abrir();el('atualizar').onclick=()=>executar(async()=>{});
el('sair').onclick=async()=>{try{const r=await fetch(API+'/auth/logout',{method:'POST',credentials:'include'});if(!r.ok&&r.status!==401)throw new Error('Não foi possível sair.');location.href='../login/index.html';}catch(e){el('mensagem').textContent=e.message;}};
window.addEventListener('beforeunload',e=>{if(el('modal').open&&alterado){e.preventDefault();e.returnValue='';}});
carregar().catch(e=>el('mensagem').textContent=e.message);
