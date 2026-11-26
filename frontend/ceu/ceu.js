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
    consultarLivros,
    exibirGrupoLivros,
    abrirFormularioLivro,
    buscarGoogleBooks
} from '../compartilhado/catalogo.js';

import { mensagem } from '../js/ui.js';

import {
    ligarTimer,
    abrirCronometro
} from '../compartilhado/sessao-leitura.js';


// ==================================================
// ELEMENTOS HTML
// ==================================================

const campoBusca = document.getElementById('busca');

const campoOrdem = document.getElementById('ordem');

const botaoNovo = document.getElementById('novo');

const botaoGoogle = document.getElementById('google');

const botaoCronometro = document.getElementById('abrir-timer');

const elementoErro = document.getElementById('erro-ceu');

const listaDesejos = document.getElementById('lista-desejos');


// ==================================================
// CONTROLE DAS CONSULTAS
// ==================================================

let numeroConsulta = 0;


// ==================================================
// CONSULTA E EXIBIÇÃO DOS LIVROS
// ==================================================

async function carregarLivros() {

    const consultaAtual = ++numeroConsulta;

    try {

        // Consulta os livros cadastrados no Céu

        const livros = await consultarLivros(

            'ceu',

            campoBusca.value,

            campoOrdem.value

        );


        // Ignora respostas de consultas anteriores

        if (consultaAtual !== numeroConsulta) {

            return;
        }


        // Exibe os livros na lista de desejos

        exibirGrupoLivros(listaDesejos, livros);


    } catch (erro) {

        if (consultaAtual === numeroConsulta) {

            mensagem(erro.message, true);
        }
    }
}


// ==================================================
// CADASTRO MANUAL
// ==================================================

function cadastrarLivro() {

    abrirFormularioLivro('ceu', carregarLivros);
}


// ==================================================
// CADASTRO PELO GOOGLE BOOKS
// ==================================================

function cadastrarGoogleBooks() {

    buscarGoogleBooks('ceu', carregarLivros);
}


// ==================================================
// NAVEGAÇÃO TEMPORÁRIA
// ==================================================

function abrirLegado(rota) {

    window.location.assign('../legado.html' + rota);
}


// ==================================================
// INICIALIZAÇÃO DO CÉU
// ==================================================

async function iniciarCeu() {

    // Verifica a autenticação

    if (!temToken()) {

        sair();

        return;
    }


    try {

        // Obtém os dados do usuário

        const usuario = await api('/auth/me');


        // Carrega o menu lateral

        await carregarMenu('ceu', usuario);


        // Inicializa o cronômetro

        ligarTimer();


        // Carrega a lista de desejos

        await carregarLivros();


    } catch (erro) {

        elementoErro.textContent = erro.message;
    }
}


// ==================================================
// EVENTOS
// ==================================================

// Busca instantânea

campoBusca.addEventListener('input', carregarLivros);


// Alteração da ordenação

campoOrdem.addEventListener('change', carregarLivros);


// Cadastro manual

botaoNovo.addEventListener('click', cadastrarLivro);


// Google Books

botaoGoogle.addEventListener('click', cadastrarGoogleBooks);


// Cronômetro

botaoCronometro.addEventListener('click', () => {

    abrirLegado('#cronometro');

});


// Encerramento da autenticação expirada

window.addEventListener('livroz:expirou', sair);


// Navegação para telas ainda não migradas

window.addEventListener('hashchange', () => {

    const rota = window.location.hash;

    if (rota && rota !== '#conteudo') {

        abrirLegado(rota);
    }

});


// ==================================================
// EXECUÇÃO
// ==================================================

iniciarCeu();