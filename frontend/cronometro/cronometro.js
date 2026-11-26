// ==================================================
// IMPORTAÇÕES
// ==================================================

import {
    api,
    temToken
} from '../compartilhado/api.js';

import {
    carregarMenu,
    sair
} from '../menu/menu.js';

import {
    ligarTimer,
    desligarTimer,
    atualizarTimer
} from '../compartilhado/sessao-leitura.js';


// ==================================================
// ELEMENTOS HTML
// ==================================================

const elementoErro = document.getElementById(
    'erro-cronometro'
);


// ==================================================
// ENCERRAMENTO DA AUTENTICAÇÃO
// ==================================================

function encerrarSessaoUsuario() {

    desligarTimer();

    sair();
}


// ==================================================
// INICIALIZAÇÃO DA PÁGINA
// ==================================================

async function iniciarPaginaCronometro() {

    // Verifica a autenticação

    if (!temToken()) {

        sair();

        return;
    }


    try {

        // Obtém os dados do usuário autenticado

        const usuario = await api('/auth/me');


        // Carrega o menu lateral

        await carregarMenu('cronometro', usuario);


        // Inicializa o cronômetro

        atualizarTimer();

        ligarTimer();


    } catch (erro) {

        elementoErro.textContent = erro.message;
    }
}


// ==================================================
// EVENTOS
// ==================================================

window.addEventListener(

    'livroz:expirou',

    encerrarSessaoUsuario

);


// ==================================================
// EXECUÇÃO
// ==================================================

iniciarPaginaCronometro();