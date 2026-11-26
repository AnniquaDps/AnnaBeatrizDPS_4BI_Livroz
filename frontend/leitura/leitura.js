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
    mensagem,
    progresso,
    duracao
} from '../js/ui.js';

import { confirmar } from '../js/modal.js';

import {
    ligarTimer,
    abrirCronometro
} from '../compartilhado/sessao-leitura.js';

import {
    today,
    date,
    post,
    patch,
    edit,
    mutate,
    dist
} from '../js/modules/shared.js';


// ==================================================
// IDENTIFICAÇÃO DA LEITURA
// ==================================================

const parametros = new URLSearchParams(
    window.location.search
);

const idLeitura = parametros.get('id');

const caminhoLeitura = '/leituras/' + idLeitura;


// ==================================================
// DADOS DA PÁGINA
// ==================================================

let leitura = null;

let sessoes = [];

let dias = [];

let distribuicoes = [];


// ==================================================
// ELEMENTOS HTML
// ==================================================

const pagina = document.querySelector('[data-pagina="leitura"]');

const elementoErro = document.getElementById('erro-leitura');

const tituloLeitura = document.getElementById('titulo-leitura');

const statusLeitura = document.getElementById('status-leitura');

const barraProgresso = document.getElementById('barra-progresso');

const paginasLeitura = document.getElementById('paginas-leitura');

const ritmoLeitura = document.getElementById('ritmo-leitura');

const listaSessoes = document.getElementById('lista-sessoes');

const listaDias = document.getElementById('lista-dias');

const listaDistribuicoes = document.getElementById('lista-distribuicoes');


// ==================================================
// MODELOS HTML
// ==================================================

const modeloSessao = document.getElementById('modelo-sessao');

const modeloDia = document.getElementById('modelo-dia');

const modeloRegistro = document.getElementById('modelo-registro');

const modeloDistribuicao = document.getElementById('modelo-distribuicao');


// ==================================================
// BOTÕES DA PÁGINA
// ==================================================

const botaoCronometro = document.getElementById('abrir-timer');

const botaoIniciarCronometro = document.getElementById('iniciar-cronometro');

const botaoAlterarStatus = document.getElementById('alterar-status');

const botaoAtualizarProgresso = document.getElementById('atualizar-progresso');

const botaoAvaliar = document.getElementById('avaliar-leitura');


// ==================================================
// TRATAMENTO DOS ERROS
// ==================================================

async function executarAcao(acao) {

    try {

        await acao();

    } catch (erro) {

        mensagem(erro.message, true);
    }
}


// ==================================================
// CONSULTA DOS DADOS
// ==================================================

async function carregarLeitura() {

    // Realiza as quatro consultas simultaneamente

    const resultados = await Promise.all([

        api(caminhoLeitura),

        api(caminhoLeitura + '/sessoes'),

        api(caminhoLeitura + '/paginas'),

        api(caminhoLeitura + '/paginas/grupos')

    ]);


    // Armazena os resultados das consultas

    leitura = resultados[0];

    sessoes = resultados[1];

    dias = resultados[2];

    distribuicoes = resultados[3];


    // Atualiza as informações da página

    exibirLeitura();

    exibirSessoes();

    exibirDias();

    exibirDistribuicoes();


    pagina.hidden = false;
}


// Atualiza os dados após uma operação

function atualizarLeitura() {

    return executarAcao(carregarLeitura);
}


// ==================================================
// EXIBIÇÃO DA LEITURA
// ==================================================

function exibirLeitura() {

    tituloLeitura.textContent =
        'Leitura #' + leitura.numero;

    statusLeitura.textContent =
        leitura.status;


    // Atualiza a barra de progresso

    barraProgresso.replaceChildren(

        progresso(

            leitura.maior_pagina,

            leitura.total_paginas

        )

    );


    // Exibe a quantidade de páginas

    paginasLeitura.textContent =
        leitura.maior_pagina + '/' +
        leitura.total_paginas + ' páginas';


    // Exibe o ritmo calculado pelo back-end

    const ritmo =
        leitura.ritmo?.paginas_por_hora ?? '—';

    ritmoLeitura.textContent =
        'Ritmo: ' + ritmo + ' pág/h';


    // Atualiza a disponibilidade dos botões

    botaoIniciarCronometro.hidden =
        leitura.status !== 'em_andamento';

    botaoAlterarStatus.hidden =
        leitura.status === 'concluida';

    botaoAvaliar.hidden =
        leitura.status !== 'concluida';


    // Define o texto do botão de pausa ou retomada

    botaoAlterarStatus.textContent =
        leitura.status === 'pausada'
            ? 'Retomar leitura'
            : 'Pausar leitura';
}


// ==================================================
// INÍCIO DO CRONÔMETRO
// ==================================================

async function iniciarCronometro() {

    await iniciarTimer(idLeitura);

    abrirLegado('#cronometro');
}


// ==================================================
// PAUSA E RETOMADA DA LEITURA
// ==================================================

async function alterarStatusLeitura() {

    const novoStatus =
        leitura.status === 'pausada'
            ? 'em_andamento'
            : 'pausada';


    await patch(caminhoLeitura, {

        status: novoStatus

    });


    await atualizarLeitura();
}


// ==================================================
// ATUALIZAÇÃO DO PROGRESSO
// ==================================================

function atualizarProgresso() {

    const campos = [

        [
            'maior_pagina',
            'Página atual',
            'number',
            leitura.maior_pagina
        ],

        [
            'data',
            'Data',
            'date',
            today()
        ],

        [
            'distribuicao',
            'Distribuição opcional: data, quantidade por linha',
            'textarea'
        ]

    ];


    edit('Progresso', campos, async valores => {

        const confirmado = await confirmar(
            'Confirmar atualização do progresso?'
        );


        if (!confirmado) {

            throw new Error('Operação cancelada.');
        }


        await post(caminhoLeitura + '/progresso', {

            maior_pagina: valores.maior_pagina,

            data: valores.data,

            distribuicao: dist(valores.distribuicao),

            confirmar: true

        });

    }, atualizarLeitura);
}


// ==================================================
// AVALIAÇÃO E RESENHA
// ==================================================

function avaliarLeitura() {

    const campos = [

        [
            'avaliacao',
            'Estrelas (0,5 a 5)',
            'number',
            leitura.avaliacao
        ],

        [
            'resenha',
            'Resenha',
            'textarea',
            leitura.resenha
        ]

    ];


    edit('Avaliação', campos, async valores => {

        await patch(caminhoLeitura, valores);

    }, atualizarLeitura);
}


// ==================================================
// EXIBIÇÃO DAS SESSÕES
// ==================================================

function exibirSessoes() {

    listaSessoes.replaceChildren();


    for (const sessao of sessoes) {

        const cardSessao = criarCardSessao(sessao);

        listaSessoes.append(cardSessao);
    }
}


// ==================================================
// MODELO DE CARD DE SESSÃO
// ==================================================

function criarCardSessao(sessao) {

    const cardSessao =
        modeloSessao.content.firstElementChild.cloneNode(true);


    // Informações da sessão

    const informacoes =
        date(sessao.inicio) + ' · ' +
        duracao(sessao.duracao_segundos) + ' · ' +
        sessao.pagina_inicial + '–' +
        sessao.pagina_final;


    cardSessao.querySelector('[data-informacoes]').textContent =
        informacoes;

    cardSessao.querySelector('[data-nota]').textContent =
        sessao.nota ?? '';


    // Botão de correção

    const botaoCorrigir = cardSessao.querySelector(
        '[data-corrigir]'
    );

    botaoCorrigir.addEventListener('click', () => {

        executarAcao(() => corrigirSessao(sessao));

    });


    // Botão de exclusão

    const botaoExcluir = cardSessao.querySelector(
        '[data-excluir]'
    );

    botaoExcluir.addEventListener('click', () => {

        executarAcao(() => excluirSessao(sessao));

    });


    return cardSessao;
}


// ==================================================
// CORREÇÃO DE SESSÃO
// ==================================================

function corrigirSessao(sessao) {

    const caminho = '/sessoes/' + sessao.id_sessao;


    const campos = [

        [
            'pagina_inicial',
            'Inicial',
            'number',
            sessao.pagina_inicial
        ],

        [
            'pagina_final',
            'Final',
            'number',
            sessao.pagina_final
        ],

        [
            'duracao_segundos',
            'Duração (segundos)',
            'number',
            sessao.duracao_segundos
        ],

        [
            'nota',
            'Nota',
            'textarea',
            sessao.nota
        ]

    ];


    edit('Sessão', campos, async valores => {

        const confirmado = await confirmar(
            'Confirmar correção?'
        );


        await patch(caminho, {

            ...valores,

            confirmar: confirmado

        });

    }, atualizarLeitura);
}


// ==================================================
// EXCLUSÃO DE SESSÃO
// ==================================================

async function excluirSessao(sessao) {

    const caminho = '/sessoes/' + sessao.id_sessao;


    await mutate(

        'Excluir sessão e preservar páginas?',

        caminho,

        'DELETE',

        {},

        atualizarLeitura

    );
}


// ==================================================
// EXIBIÇÃO DAS PÁGINAS POR DIA
// ==================================================

function exibirDias() {

    listaDias.replaceChildren();


    for (const dia of dias) {

        const cardDia = criarCardDia(dia);

        listaDias.append(cardDia);
    }
}


// ==================================================
// MODELO DE REGISTRO DIÁRIO
// ==================================================

function criarCardDia(dia) {

    const cardDia =
        modeloDia.content.firstElementChild.cloneNode(true);


    // Exibe a data e o total de páginas

    cardDia.querySelector('[data-resumo]').textContent =

        date(dia.data) + ' · ' +
        dia.quantidade + ' páginas';


    const areaRegistros = cardDia.querySelector(
        '[data-registros]'
    );


    // Exibe os registros individuais do dia

    for (const registro of dia.registros) {

        const elementoRegistro =
            modeloRegistro.content.firstElementChild.cloneNode(true);


        elementoRegistro.textContent =

            registro.origem + ': ' +
            registro.quantidade + ' páginas';


        areaRegistros.append(elementoRegistro);
    }


    return cardDia;
}


// ==================================================
// EXIBIÇÃO DAS DISTRIBUIÇÕES
// ==================================================

function exibirDistribuicoes() {

    listaDistribuicoes.replaceChildren();


    for (const distribuicao of distribuicoes) {

        const cardDistribuicao =
            criarCardDistribuicao(distribuicao);


        listaDistribuicoes.append(cardDistribuicao);
    }
}


// ==================================================
// MODELO DE DISTRIBUIÇÃO
// ==================================================

function criarCardDistribuicao(distribuicao) {

    const cardDistribuicao =
        modeloDistribuicao.content.firstElementChild.cloneNode(true);


    // Exibe a origem e a quantidade de páginas

    cardDistribuicao.querySelector('[data-informacoes]').textContent =

        distribuicao.origem + ' · ' +
        distribuicao.quantidade + ' páginas';


    // Botão de correção da distribuição

    const botaoCorrigir = cardDistribuicao.querySelector(
        '[data-corrigir]'
    );

    botaoCorrigir.addEventListener('click', () => {

        executarAcao(() => corrigirDistribuicao(distribuicao));

    });


    // Botão de exclusão das páginas

    const botaoExcluir = cardDistribuicao.querySelector(
        '[data-excluir]'
    );

    botaoExcluir.addEventListener('click', () => {

        executarAcao(() => excluirDistribuicao(distribuicao));

    });


    return cardDistribuicao;
}


// ==================================================
// CORREÇÃO DA DISTRIBUIÇÃO
// ==================================================

function corrigirDistribuicao(distribuicao) {

    const caminho =
        caminhoLeitura + '/paginas/' + distribuicao.grupo;


    // Converte os registros em linhas para o formulário

    const linhas = [];


    for (const registro of distribuicao.registros) {

        const linha =
            date(registro.data) + ', ' +
            registro.quantidade;


        linhas.push(linha);
    }


    const textoDistribuicao = linhas.join('\n');


    const campos = [

        [
            'pagina_final',
            'Página final',
            'number',
            distribuicao.pagina_final
        ],

        [
            'distribuicao',
            'Data, quantidade por linha',
            'textarea',
            textoDistribuicao
        ]

    ];


    edit('Distribuição', campos, async valores => {

        const confirmado = await confirmar(
            'Confirmar correção?'
        );


        await patch(caminho, {

            pagina_final: valores.pagina_final,

            distribuicao: dist(valores.distribuicao),

            confirmar: confirmado

        });

    }, atualizarLeitura);
}


// ==================================================
// EXCLUSÃO DA DISTRIBUIÇÃO DE PÁGINAS
// ==================================================

async function excluirDistribuicao(distribuicao) {

    const caminho =
        caminhoLeitura + '/paginas/' + distribuicao.grupo;


    // Verifica se existe uma sessão vinculada

    const textoConfirmacao = distribuicao.id_sessao

        ? 'Excluir páginas e sessão vinculada?'

        : 'Excluir páginas?';


    const confirmado = await confirmar(
        textoConfirmacao
    );


    if (!confirmado) {
        return;
    }


    // Verifica se o usuário deseja corrigir o progresso

    const corrigirProgresso = await confirmar(
        'Corrigir também o progresso?'
    );


    // Envia a solicitação de exclusão

    await api(caminho, {

        method: 'DELETE',

        body: {

            confirmar: true,

            corrigir_progresso: corrigirProgresso,

            confirmar_exclusao_sessao: true

        }

    });


    await atualizarLeitura();
}


// ==================================================
// NAVEGAÇÃO TEMPORÁRIA
// ==================================================

function abrirLegado(rota) {

    window.location.assign('../legado.html' + rota);
}


// ==================================================
// INICIALIZAÇÃO DA PÁGINA
// ==================================================

async function iniciarPaginaLeitura() {

    // Verifica a autenticação

    if (!temToken()) {

        sair();

        return;
    }


    try {

        // Obtém os dados do usuário autenticado

        const usuario = await api('/auth/me');


        // Carrega o menu lateral

        await carregarMenu('leitura', usuario);


        // Valida o identificador da leitura

        if (!idLeitura || !/^[1-9]\d*$/.test(idLeitura)) {

            throw new Error('Identificador de leitura inválido.');
        }


        // Inicializa o cronômetro

        ligarTimer();


        // Carrega os dados da leitura

        await carregarLeitura();


    } catch (erro) {

        elementoErro.textContent = erro.message;
    }
}


// ==================================================
// EVENTOS
// ==================================================

// Inicia uma sessão de leitura

botaoIniciarCronometro.addEventListener('click', () => {

    executarAcao(iniciarCronometro);

});


// Pausa ou retoma uma leitura

botaoAlterarStatus.addEventListener('click', () => {

    executarAcao(alterarStatusLeitura);

});


// Atualização manual do progresso

botaoAtualizarProgresso.addEventListener('click', () => {

    executarAcao(atualizarProgresso);

});


// Avaliação e resenha

botaoAvaliar.addEventListener('click', () => {

    executarAcao(avaliarLeitura);

});


// Abre o cronômetro

botaoCronometro.addEventListener('click', () => {

    abrirLegado('#cronometro');

});


// Encerramento da autenticação expirada

window.addEventListener('livroz:expirou', sair);


// Navegação para as telas ainda não migradas

window.addEventListener('hashchange', () => {

    const rota = window.location.hash;

    if (rota && rota !== '#conteudo') {

        abrirLegado(rota);
    }

});


// ==================================================
// EXECUÇÃO
// ==================================================

iniciarPaginaLeitura();