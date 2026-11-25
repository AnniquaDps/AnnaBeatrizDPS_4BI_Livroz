export const $=s=>document.querySelector(s);
export function el(tag,props={},...children){const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')n.className=v;else if(k.startsWith('on')&&typeof v==='function')n.addEventListener(k.slice(2),v);else if(k==='dataset')Object.assign(n.dataset,v);else if(k in n)n[k]=v;else n.setAttribute(k,v);}for(const c of children.flat())if(c!=null)n.append(c);return n;}
export function mensagem(texto,erro=false){const n=el('div',{class:'mensagem'+(erro?' erro':'')},texto);$('#mensagens').append(n);setTimeout(()=>n.remove(),6000);}
export function duracao(s){s=Math.max(0,Math.floor(Number(s)||0));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');}
export function vazio(texto){return el('div',{class:'empty muted'},texto);}
export function botao(texto,acao,classe='secundario'){return el('button',{type:'button',class:classe,onclick:acao},texto);}
export function progresso(valor,max){const p=Math.min(100,Math.max(0,Number(valor)/Math.max(1,Number(max))*100));let n=el('div',{class:'progress',role:'progressbar','aria-valuenow':p,'aria-valuemin':0,'aria-valuemax':100});const s=el('span');s.style.width=p+'%';n.append(s);return n;}
