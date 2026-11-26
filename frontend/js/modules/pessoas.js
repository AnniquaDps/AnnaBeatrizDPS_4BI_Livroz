import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
async function people(root,archived=false){const rows=await api('/pessoas?arquivadas='+archived),reload=()=>{root.replaceChildren();return people(root,archived).catch(e=>mensagem(e.message,true))};if(!archived)root.append(action('Nova pessoa',()=>edit('Pessoa',[['nome','Nome'],['contato','Contato']],v=>post('/pessoas',v),reload),'primario'));for(const p of rows)root.append(card(el('h3',{},p.nome),txt(p.contato),bar(action('Histórico',async()=>{const r=await api('/pessoas/'+p.id_pessoa);abrirModal({titulo:p.nome,corpo:el('div',{},...r.emprestimos.map(e=>txt(`${e.titulo} · ${e.estado} · ${date(e.data_emprestimo)}`)))});}),action('Editar',()=>edit('Pessoa',[['nome','Nome','text',p.nome],['contato','Contato','text',p.contato]],v=>patch('/pessoas/'+p.id_pessoa,v),reload)),action(archived?'Restaurar':'Arquivar',()=>mutate('Confirmar?',`/pessoas/${p.id_pessoa}/${archived?'restaurar':'arquivar'}`,'POST',{},reload)),action('Excluir',()=>mutate('Excluir pessoa sem histórico?',`/pessoas/${p.id_pessoa}`,'DELETE',{},reload)))));}
export {people};
