import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
import {bookCard,bookForm,google} from "./catalogo.js";
async function shelf(root,dest){const search=root.querySelector('#busca'),order=root.querySelector('#ordem'),out=root.querySelector('#livros');let seq=0;async function load(){const s=++seq;const b=await api(`/livros?destino=${dest}&q=${encodeURIComponent(search.value)}&ordem=${order.value}`);if(s!==seq)return;const groups=dest==='ceu'?[['Lista de desejos',b]]:[['Lendo',b.filter(x=>x.leitura_atual&&x.leitura_atual.status!=='concluida')],['Não lido',b.filter(x=>!x.leitura_atual)],['Concluído',b.filter(x=>x.leitura_atual?.status==='concluida')]];groups.forEach(([,rows],i)=>out.querySelector(`[data-grupo="${i}"]`).replaceChildren(...(rows.length?rows.map(bookCard):[vazio('Nenhum livro.')])));}const reload=()=>load().catch(e=>mensagem(e.message,true));search.oninput=reload;order.onchange=reload;root.querySelector('#novo').onclick=()=>bookForm(dest,reload);root.querySelector('#google').onclick=()=>google(dest,reload);await load();}
export {shelf};
