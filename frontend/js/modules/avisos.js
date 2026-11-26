import {api} from '../api.js';
import {el,botao,mensagem,vazio,progresso,duracao} from '../ui.js';
import {abrirModal,confirmar,fecharModal} from '../modal.js';
import {iniciarTimer} from '../timer.js';
import {today,date,post,patch,list,split,card,bar,txt,action,formFields,edit,mutate,dist,cover} from "./shared.js";
import {drawAvisos} from './lar.js';
export async function notices(root){drawAvisos(root.querySelector('#avisos'),await api('/avisos'));}
