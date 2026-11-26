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

const elementoErro = document.getElementById('erro-estante');

const grupoLendo = document.getElementById('livros-lendo');

const grupoNaoLidos = document.getElementById('livros-nao-lidos');

const grupoConcluidos = document.getElementById('livros-concluidos');


// ==================================================
// CONTROLE DAS CONSULTAS
// ==================================================

let numeroConsulta = 0;


// ==================================================
// ORGANIZAÇÃO DOS LIVROS
// ==================================================

function organizarLivros(livros) {

    const lendo = [];

    const naoLidos = [];

    const concluidos = [];


    for (const livro of livros) {

        const leitura = livro.leitura_atual;


        // Livro sem leitura iniciada

        if (!leitura) {

            naoLidos.push(livro);


        // Livro com leitura concluída

        } else if (leitura.status === 'concluida') {

            concluidos.push(livro);


        // Livro em andamento ou pausado

        } else {

            lendo.push(livro);
        }
    }


    // Exibe os três grupos

    exibirGrupoLivros(grupoLendo, lendo);

    exibirGrupoLivros(grupoNaoLidos, naoLidos);

    exibirGrupoLivros(grupoConcluidos, concluidos);
}


// ==================================================
// CONSULTA DOS LIVROS
// ==================================================

async function carregarLivros() {

    const consultaAtual = ++numeroConsulta;

    try {

        const livros = await consultarLivros(

            'estante',

            campoBusca.value,

            campoOrdem.value

        );


        // Ignora respostas antigas

        if (consultaAtual !== numeroConsulta) {

            return;
        }


        organizarLivros(livros);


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

    abrirFormularioLivro('estante', carregarLivros);
}


// ==================================================
// CADASTRO PELO GOOGLE BOOKS
// ==================================================

function cadastrarGoogleBooks() {

    buscarGoogleBooks('estante', carregarLivros);
}


// ==================================================
// NAVEGAÇÃO TEMPORÁRIA
// ==================================================

function abrirLegado(rota) {

    window.location.assign('../legado.html' + rota);
}


// ==================================================
// INICIALIZAÇÃO DA ESTANTE
// ==================================================

async function iniciarEstante() {

    if (!temToken()) {

        sair();

        return;
    }


    try {

        // Obtém os dados do usuário

        const usuario = await api('/auth/me');


        // Carrega o menu lateral

        await carregarMenu('estante', usuario);


        // Inicializa o cronômetro

        ligarTimer();


        // Carrega os livros da Estante

        await carregarLivros();


    } catch (erro) {

        elementoErro.textContent = erro.message;
    }
}


// ==================================================
// EVENTOS
// ==================================================

campoBusca.addEventListener('input', carregarLivros);

campoOrdem.addEventListener('change', carregarLivros);

botaoNovo.addEventListener('click', cadastrarLivro);

botaoGoogle.addEventListener('click', cadastrarGoogleBooks);


botaoCronometro.addEventListener('click', () => {

    abrirLegado('#cronometro');

});


window.addEventListener('livroz:expirou', sair);


window.addEventListener('hashchange', () => {

    const rota = window.location.hash;

    if (rota && rota !== '#conteudo') {

        abrirLegado(rota);
    }

});


// ==================================================
// EXECUÇÃO
// ==================================================

iniciarEstante();