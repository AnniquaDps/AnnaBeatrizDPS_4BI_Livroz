import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
async function statistics(root){const sel=root.querySelector('#periodo'),out=root.querySelector('#resultado');async function load(){const r=await api('/estatisticas?periodo='+sel.value);out.replaceChildren(el('div',{class:'grid'},...Object.entries({...r.resumo,sequencia_atual:r.streak.atual,sequencia_maxima:r.streak.maxima}).map(([k,v])=>card(txt(k.replaceAll('_',' ')),el('h2',{},k==='segundos'?duracao(v):String(v))))),el('h2',{},'Atividade diária'),...r.dias.map(d=>card(txt(`${date(d.data)} · ${d.paginas} páginas · ${duracao(d.segundos)} · ${d.sessoes} sessões`))));}sel.onchange=()=>load().catch(e=>mensagem(e.message,true));await load();}
export {statistics};
