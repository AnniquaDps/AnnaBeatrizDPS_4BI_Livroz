import {$,botao,mensagem} from './ui.js';
const modal=$('#modal'),conf=$('#confirmacao');let atual=null,pendente=null;
for(const d of [modal,conf])d.addEventListener('cancel',e=>e.preventDefault());
export function confirmar(texto){if(pendente)return Promise.resolve(false);$('#conf-texto').textContent=texto;conf.showModal();return new Promise(resolve=>{pendente=resolve;});}
function responde(v){if(!pendente)return;const r=pendente;pendente=null;conf.close();r(v);}
$('#conf-nao').onclick=()=>responde(false);$('#conf-sim').onclick=()=>responde(true);
export function fecharModal(){if(!atual)return;atual=null;modal.close();$('#modal-corpo').replaceChildren();$('#modal-acoes').replaceChildren();}
export async function solicitarFechamento(){const a=atual;if(!a||a.ocupado)return;if(a.sujo&&!await confirmar('Existem alterações não salvas. Deseja fechar?'))return;if(atual===a){a.aoFechar?.();fecharModal();}}
$('#modal-x').onclick=solicitarFechamento;
export function abrirModal({titulo,corpo,acao,rotulo='Salvar',aoFechar}){if(atual)throw new Error('Já existe uma janela aberta.');const estado={sujo:false,ocupado:false,aoFechar};atual=estado;$('#modal-titulo').textContent=titulo;$('#modal-corpo').replaceChildren(corpo);const cancelar=botao('Cancelar',solicitarFechamento);const rodape=$('#modal-acoes');rodape.replaceChildren(cancelar);const salvar=acao?botao(rotulo,async()=>{if(estado.ocupado)return;estado.ocupado=true;salvar.disabled=true;cancelar.disabled=true;$('#modal-x').disabled=true;try{if(await acao()!==false){estado.sujo=false;fecharModal();}}catch(e){mensagem(e.message,true);}finally{estado.ocupado=false;salvar.disabled=false;cancelar.disabled=false;$('#modal-x').disabled=false;}},'primario'):null;if(salvar)rodape.append(salvar);corpo.addEventListener('input',()=>estado.sujo=true);modal.showModal();return {limpo(){estado.sujo=false;},sujo(){estado.sujo=true;}};}
export function modalAberto(){return Boolean(atual);}
