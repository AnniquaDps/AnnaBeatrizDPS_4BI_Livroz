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
    abrirFormularioLivro
} from '../compartilhado/catalogo.js';

import {
    mensagem,
    progresso
} from '../js/ui.js';

import {
    abrirModal,
    confirmar
} from '../js/modal.js';

import {
    today,
    post,
    patch,
    list,
    split,
    edit,
    mutate,
    cover
} from '../js/modules/shared.js';

import {
    ligarTimer,
    abrirCronometro
} from '../compartilhado/sessao-leitura.js';


// ==================================================
// IDENTIFICAÇÃO DO LIVRO
// ==================================================

const parametros = new URLSearchParams(
    window.location.search
);

const idLivro = parametros.get('id');

const caminhoLivro = '/livros/' + idLivro;


// ==================================================
// DADOS DA PÁGINA
// ==================================================

let livro = null;

let leituras = [];

let exemplares = [];


// ==================================================
// ELEMENTOS HTML
// ==================================================

const pagina = document.querySelector('[data-pagina="livro"]');

const elementoErro = document.getElementById('erro-livro');

const tituloLivro = document.getElementById('titulo-livro');

const autoresLivro = document.getElementById('autores-livro');

const capaLivro = document.getElementById('capa-livro');

const descricaoLivro = document.getElementById('descricao-livro');

const listaLeituras = document.getElementById('lista-leituras');

const listaExemplares = document.getElementById('lista-exemplares');

const secaoExemplares = document.getElementById('secao-exemplares');

const modeloLeitura = document.getElementById('modelo-leitura');

const modeloExemplar = document.getElementById('modelo-exemplar');

const modeloEtiqueta = document.getElementById('modelo-etiqueta');


// ==================================================
// BOTÕES DA PÁGINA
// ==================================================

const botaoEditar = document.getElementById('editar-livro');

const botaoArquivar = document.getElementById('arquivar-livro');

const botaoMover = document.getElementById('mover-livro');

const botaoIniciarLeitura = document.getElementById('iniciar-leitura');

const botaoRegistrarLeitura = document.getElementById('registrar-leitura');

const botaoAdicionarExemplar = document.getElementById('adicionar-exemplar');

const botaoCronometro = document.getElementById('abrir-timer');


// ==================================================
// TRATAMENTO DOS ERROS DAS AÇÕES
// ==================================================

async function executarAcao(acao) {

    try {

        await acao();

    } catch (erro) {

        mensagem(erro.message, true);
    }
}


// ==================================================
// CONSULTA DOS DADOS DO LIVRO
// ==================================================

async function carregarLivro() {

    livro = await api(caminhoLivro);

    leituras = await api(caminhoLivro + '/leituras');


    // Consulta exemplares somente para livros físicos

    if (livro.formato === 'fisico') {

        exemplares = await api(
            caminhoLivro + '/exemplares'
        );

    } else {

        exemplares = [];
    }


    // Atualiza todas as informações da página

    exibirLivro();

    exibirLeituras();

    exibirExemplares();

    pagina.hidden = false;
}


// Atualiza a página após uma operação

function atualizarLivro() {

    return executarAcao(carregarLivro);
}


// ==================================================
// EXIBIÇÃO DAS INFORMAÇÕES DO LIVRO
// ==================================================

function exibirLivro() {

    tituloLivro.textContent = livro.titulo;

    autoresLivro.textContent = list(livro.autores).join(', ');

    descricaoLivro.textContent = livro.descricao || '';


    // Atualiza a capa

    capaLivro.replaceChildren(
        cover(livro)
    );


    // Atualiza o título da página

    document.title = livro.titulo + ' | LIVROZ';


    // Atualiza os botões conforme a situação da edição

    botaoArquivar.textContent = livro.arquivado_em
        ? 'Restaurar'
        : 'Arquivar';

    botaoMover.hidden = Boolean(livro.arquivado_em);

    botaoMover.textContent = livro.destino === 'ceu'
        ? 'Adicionar à Estante'
        : 'Mover para Céu';
}


// ==================================================
// EDIÇÃO DO LIVRO
// ==================================================

function editarLivro() {

    abrirFormularioLivro(

        livro.destino,

        atualizarLivro,

        livro,

        true

    );
}


// ==================================================
// ARQUIVAMENTO DO LIVRO
// ==================================================

async function arquivarLivro() {

    await mutate(

        'Arquivar edição?',

        caminhoLivro + '/arquivar',

        'POST',

        {},

        atualizarLivro

    );
}


// ==================================================
// RESTAURAÇÃO DO LIVRO
// ==================================================

function restaurarLivro() {

    const campos = [

        [
            'codigos',
            'Novos códigos (se necessários)'
        ]

    ];


    edit('Restaurar edição', campos, async valores => {

        const novosExemplares = split(
            valores.codigos
        ).map(codigo => {

            return { codigo: codigo };

        });


        await post(caminhoLivro + '/restaurar', {

            confirmar: true,

            exemplares: novosExemplares

        });

    }, atualizarLivro);
}


// Define qual operação será realizada

function alterarArquivamento() {

    if (livro.arquivado_em) {

        restaurarLivro();

    } else {

        return arquivarLivro();
    }
}


// ==================================================
// MOVIMENTAÇÃO ENTRE ESTANTE E CÉU
// ==================================================

function moverLivro() {

    const novoDestino = livro.destino === 'ceu'
        ? 'estante'
        : 'ceu';


    const campos = [

        [
            'titulo',
            'Título',
            'text',
            livro.titulo
        ],

        [
            'total_paginas',
            'Páginas',
            'number',
            livro.total_paginas
        ],

        [
            'codigos',
            'Novos códigos físicos'
        ]

    ];


    edit('Revisar destino', campos, async valores => {

        const novosExemplares = split(
            valores.codigos
        ).map(codigo => {

            return { codigo: codigo };

        });


        await post(caminhoLivro + '/mover', {

            destino: novoDestino,

            revisao: {

                titulo: valores.titulo,

                total_paginas: valores.total_paginas

            },

            exemplares: novosExemplares

        });

    }, atualizarLivro);
}


// ==================================================
// EXIBIÇÃO DAS LEITURAS
// ==================================================

function exibirLeituras() {

    listaLeituras.replaceChildren();


    // Verifica se o livro está disponível para leitura

    const podeLer =
        livro.destino === 'estante' &&
        !livro.arquivado_em;


    // Verifica a existência de leituras anteriores

    const possuiLeituras = leituras.length > 0;


    // Permite iniciar uma leitura ou releitura

    botaoIniciarLeitura.hidden = !(
        podeLer &&
        (
            !possuiLeituras ||
            leituras[0].status === 'concluida'
        )
    );

    botaoIniciarLeitura.textContent = possuiLeituras
        ? 'Reler'
        : 'Iniciar leitura';


    // Permite registrar uma leitura anterior

    botaoRegistrarLeitura.hidden = !(
        podeLer && !possuiLeituras
    );


    // Exibe os ciclos de leitura existentes

    for (const leitura of leituras) {

        const cardLeitura = criarCardLeitura(leitura);

        listaLeituras.append(cardLeitura);
    }
}


// ==================================================
// MODELO DE CARD DE LEITURA
// ==================================================

function criarCardLeitura(leitura) {

    const cardLeitura =
        modeloLeitura.content.firstElementChild.cloneNode(true);


    cardLeitura.querySelector('[data-numero]').textContent =
        'Leitura #' + leitura.numero;

    cardLeitura.querySelector('[data-status]').textContent =
        leitura.status;

    cardLeitura.querySelector('[data-paginas]').textContent =
        leitura.maior_pagina + '/' + livro.total_paginas;


    // Exibe a barra de progresso

    cardLeitura.querySelector('[data-progresso]').append(

        progresso(

            leitura.maior_pagina,

            livro.total_paginas

        )

    );


    // Acessa os detalhes da leitura

    const botaoDetalhes = cardLeitura.querySelector(
        '[data-detalhes]'
    );

    botaoDetalhes.addEventListener('click', () => {

    const endereco = new URL(
        '../leitura/leitura.html',
        import.meta.url
    );

    endereco.searchParams.set(
        'id',
        leitura.id_leitura
    );

    window.location.assign(endereco);

});

    return cardLeitura;
}


// ==================================================
// INÍCIO DE UMA LEITURA
// ==================================================

async function iniciarLeitura() {

    const confirmado = await confirmar(
        'Iniciar novo ciclo de leitura?'
    );

    if (!confirmado) {
        return;
    }


    await post(caminhoLivro + '/leituras', {

        confirmar: true

    });


    await atualizarLivro();
}


// ==================================================
// REGISTRO DE LEITURA ANTERIOR
// ==================================================

function registrarLeituraAnterior() {

    const campos = [

        [
            'data_conclusao',
            'Data exata',
            'date',
            ''
        ],

        [
            'ano_conclusao',
            'Ano (se não souber a data)',
            'number',
            null
        ]

    ];


    edit('Leitura anterior', campos, async valores => {

        await post(caminhoLivro + '/leituras', {

            status: 'concluida',

            data_conclusao: valores.data_conclusao || null,

            ano_conclusao: valores.ano_conclusao

        });

    }, atualizarLivro);
}


// ==================================================
// EXIBIÇÃO DOS EXEMPLARES
// ==================================================

function exibirExemplares() {

    secaoExemplares.hidden = livro.formato !== 'fisico';

    listaExemplares.replaceChildren();


    // Livros virtuais não apresentam exemplares

    if (livro.formato !== 'fisico') {
        return;
    }


    // Edições arquivadas não recebem novos exemplares

    botaoAdicionarExemplar.hidden = Boolean(
        livro.arquivado_em
    );


    for (const exemplar of exemplares) {

        const cardExemplar = criarCardExemplar(exemplar);

        listaExemplares.append(cardExemplar);
    }
}


// ==================================================
// MODELO DE CARD DE EXEMPLAR
// ==================================================

function criarCardExemplar(exemplar) {

    const cardExemplar =
        modeloExemplar.content.firstElementChild.cloneNode(true);


    cardExemplar.querySelector('[data-codigo]').textContent =
        exemplar.codigo;

    cardExemplar.querySelector('[data-estado]').textContent =
        exemplar.estado + ' · ' + (exemplar.pessoa || '');


    // Botão para visualizar a etiqueta

    const botaoEtiqueta = cardExemplar.querySelector(
        '[data-etiqueta]'
    );

    botaoEtiqueta.addEventListener('click', () => {

        executarAcao(() => exibirEtiqueta(exemplar));

    });


    // Botão para editar a nota

    const botaoNota = cardExemplar.querySelector(
        '[data-nota]'
    );

    botaoNota.addEventListener('click', () => {

        executarAcao(() => editarNotaExemplar(exemplar));

    });


    // Botão para alterar o estado do exemplar

    const botaoAlterarEstado = cardExemplar.querySelector(
        '[data-alterar-estado]'
    );

    botaoAlterarEstado.textContent =
        exemplar.estado === 'baixado'
            ? 'Reativar'
            : 'Dar baixa';

    botaoAlterarEstado.addEventListener('click', () => {

        executarAcao(() => alterarEstadoExemplar(exemplar));

    });


    // Botão para excluir o exemplar

    const botaoExcluir = cardExemplar.querySelector(
        '[data-excluir]'
    );

    botaoExcluir.addEventListener('click', () => {

        executarAcao(() => excluirExemplar(exemplar));

    });


    return cardExemplar;
}


// ==================================================
// CADASTRO DE EXEMPLAR
// ==================================================

function adicionarExemplar() {

    const campos = [

        [
            'codigo',
            'Código'
        ],

        [
            'nota',
            'Nota',
            'textarea'
        ]

    ];


    edit('Exemplar', campos, async valores => {

        await post(

            caminhoLivro + '/exemplares',

            valores

        );

    }, atualizarLivro);
}


// ==================================================
// ETIQUETA DO EXEMPLAR
// ==================================================

async function exibirEtiqueta(exemplar) {

    const caminho =
        '/exemplares/' + exemplar.id_exemplar + '/etiqueta';

    const etiqueta = await api(caminho);


    // Copia o modelo HTML

    const corpo =
        modeloEtiqueta.content.firstElementChild.cloneNode(true);


    // Preenche os dados da etiqueta

    corpo.querySelector('[data-titulo]').textContent =
        etiqueta.titulo;

    corpo.querySelector('[data-codigo]').textContent =
        etiqueta.codigo;


    // Configura a impressão

    corpo.querySelector('[data-imprimir]').addEventListener(

        'click',

        () => window.print()

    );


    // Exibe a etiqueta

    abrirModal({

        titulo: 'Etiqueta',

        corpo: corpo

    });
}


// ==================================================
// EDIÇÃO DA NOTA DO EXEMPLAR
// ==================================================

function editarNotaExemplar(exemplar) {

    const caminho = '/exemplares/' + exemplar.id_exemplar;


    const campos = [

        [
            'nota',
            'Nota',
            'textarea',
            exemplar.nota
        ]

    ];


    edit('Nota', campos, async valores => {

        await patch(caminho, valores);

    }, atualizarLivro);
}


// ==================================================
// BAIXA DO EXEMPLAR
// ==================================================

function baixarExemplar(exemplar) {

    const caminho =
        '/exemplares/' + exemplar.id_exemplar + '/baixar';


    const campos = [

        [
            'motivo_baixa',
            'Motivo',
            'select',
            'outro',
            [
                'doacao',
                'venda',
                'perda',
                'dano',
                'outro'
            ]
        ],

        [
            'data_baixa',
            'Data',
            'date',
            today()
        ],

        [
            'nota_baixa',
            'Nota',
            'textarea'
        ]

    ];


    edit('Dar baixa', campos, async valores => {

        await post(caminho, {

            ...valores,

            confirmar: true

        });

    }, atualizarLivro);
}


// ==================================================
// REATIVAÇÃO DO EXEMPLAR
// ==================================================

async function reativarExemplar(exemplar) {

    const caminho =
        '/exemplares/' + exemplar.id_exemplar + '/reativar';


    await mutate(

        'Reativar este exemplar?',

        caminho,

        'POST',

        {},

        atualizarLivro

    );
}


// ==================================================
// ALTERAÇÃO DO ESTADO DO EXEMPLAR
// ==================================================

function alterarEstadoExemplar(exemplar) {

    if (exemplar.estado === 'baixado') {

        return reativarExemplar(exemplar);

    } else {

        baixarExemplar(exemplar);
    }
}


// ==================================================
// EXCLUSÃO DO EXEMPLAR
// ==================================================

async function excluirExemplar(exemplar) {

    const caminho = '/exemplares/' + exemplar.id_exemplar;


    await mutate(

        'Excluir exemplar sem histórico?',

        caminho,

        'DELETE',

        {},

        atualizarLivro

    );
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

async function iniciarPaginaLivro() {

    // Verifica a autenticação

    if (!temToken()) {

        sair();

        return;
    }


    try {

        // Obtém os dados do usuário autenticado

        const usuario = await api('/auth/me');


        // Carrega o menu lateral

        await carregarMenu('livro', usuario);


        // Verifica o identificador recebido na URL

        if (!idLivro || !/^[1-9]\d*$/.test(idLivro)) {

            throw new Error('Identificador de livro inválido.');
        }


        // Inicializa o cronômetro

        ligarTimer();


        // Carrega os dados do livro

        await carregarLivro();


    } catch (erro) {

        elementoErro.textContent = erro.message;
    }
}


// ==================================================
// EVENTOS
// ==================================================

botaoEditar.addEventListener('click', () => {

    executarAcao(editarLivro);

});


botaoArquivar.addEventListener('click', () => {

    executarAcao(alterarArquivamento);

});


botaoMover.addEventListener('click', () => {

    executarAcao(moverLivro);

});


botaoIniciarLeitura.addEventListener('click', () => {

    executarAcao(iniciarLeitura);

});


botaoRegistrarLeitura.addEventListener('click', () => {

    executarAcao(registrarLeituraAnterior);

});


botaoAdicionarExemplar.addEventListener('click', () => {

    executarAcao(adicionarExemplar);

});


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

iniciarPaginaLivro();