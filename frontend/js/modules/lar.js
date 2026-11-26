import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
import {bookCard} from './catalogo.js';
export async function home(root){const [b,s,g,a]=await Promise.all([api('/livros?destino=estante'),api('/estatisticas?periodo=mes'),api('/objetivos'),api('/avisos')]);root.querySelector('#lendo').replaceChildren(...b.filter(x=>x.leitura_atual?.status==='em_andamento').map(bookCard));root.querySelector('#paginas').textContent=s.resumo.paginas;root.querySelector('#tempo').textContent=duracao(s.resumo.segundos);root.querySelector('#metas').replaceChildren(...g.filter(x=>!x.arquivado_em).flatMap(x=>x.ciclos.filter(c=>!c.encerrado_em).map(c=>card(txt(x.nome),progresso(c.realizado,c.meta)))));drawAvisos(root.querySelector('#avisos'),a);}
export function drawAvisos(out,a){out.replaceChildren(...a.map(x=>card(txt(`${x.tipo} · ${x.estado}`),x.estado==='resolvido'?action('Dispensar',async()=>{await post('/avisos/dispensar',{ids:[x.id_aviso]});drawAvisos(out,await api('/avisos'));}):null)));}

