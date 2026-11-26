import {cloneTemplate} from '../templates.js';
import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=v=>v?String(v).slice(0,10):'';
const post=(p,b={})=>api(p,{method:'POST',body:b});
const patch=(p,b)=>api(p,{method:'PATCH',body:b});
const list=v=>Array.isArray(v)?v:[];
const split=v=>v.split(',').map(s=>s.trim()).filter(Boolean);
const card=(...c)=>el('article',{class:'card'},...c);
const bar=(...c)=>el('div',{class:'toolbar'},...c);
const txt=(s)=>el('p',{class:'muted'},String(s??''));
function action(t,fn,cl){return botao(t,async()=>{try{await fn()}catch(e){mensagem(e.message,true)}},cl)}
function formFields(fields){
  const f=cloneTemplate('formulario-generico'),inputs={};
  for(const [key,label,type='text',value='',options] of fields){
    const row=cloneTemplate('campo-'+type),n=row.querySelector('input,select,textarea');
    row.querySelector('[data-label]').textContent=label;n.name=key;
    if(type==='select')for(const o of options)n.append(new Option(Array.isArray(o)?o[1]:o,Array.isArray(o)?o[0]:o));
    if(type==='checkbox')n.checked=Boolean(value);else n.value=String(value??'');
    inputs[key]=n;f.append(row);
  }
  f.onsubmit=e=>e.preventDefault();
  return {f,inputs,values:()=>Object.fromEntries(Object.entries(inputs).map(([k,n])=>[k,n.type==='checkbox'?n.checked:n.type==='number'?(n.value===''?null:Number(n.value)):n.value]))};
}
function edit(title,fields,save,refresh){const {f,values}=formFields(fields);abrirModal({titulo:title,corpo:f,acao:async()=>{if(!f.reportValidity())return false;await save(values());mensagem('Registro salvo.');queueMicrotask(refresh);}});}
async function mutate(t,path,method,body,refresh){if(await confirmar(t)){await api(path,{method,body:{...body,confirmar:true}});await refresh();}}
const dist=s=>s.trim()?s.split('\n').filter(x=>x.trim()).map(x=>{const [data,quantidade]=x.split(/\s*[,;]\s*/);if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||!Number.isInteger(Number(quantidade))||Number(quantidade)<=0)throw Error('Distribuição: use AAAA-MM-DD, quantidade em cada linha.');return {data,quantidade:Number(quantidade)}}):undefined;
const cover=b=>{let u;try{u=new URL(b.capa_url);if(!['https:','http:'].includes(u.protocol))u=null;}catch{}return u?el('img',{class:'book-cover',src:u.href,alt:'Capa de '+b.titulo,loading:'lazy'}):el('div',{class:'book-cover no-cover'},b.titulo);};
export {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover};
