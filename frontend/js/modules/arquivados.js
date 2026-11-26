import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
import {bookCard} from './catalogo.js';
import {people} from './pessoas.js';
export async function archives(root){const b=await api('/livros?arquivados=true');root.querySelector('#livros').replaceChildren(...b.map(bookCard));await people(root.querySelector('#pessoas'),true);}
