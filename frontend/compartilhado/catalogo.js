// ==================================================
// IMPORTAÇÕES
// ==================================================

import { api } from './api.js';

import {
    el,
    vazio,
    progresso
} from '../js/ui.js';

import {
    abrirModal,
    fecharModal
} from '../js/modal.js';

import {
    post,
    patch,
    list,
    split,
    card,
    txt,
    action,
    edit,
    cover
} from '../js/modules/shared.js';


// ==================================================
// CONSULTA DE LIVROS
// ==================================================

export async function consultarLivros(destino, busca, ordem) {

    const caminho =
        '/livros?destino=' + encodeURIComponent(destino) +
        '&q=' + encodeURIComponent(busca) +
        '&ordem=' + encodeURIComponent(ordem);

    return await api(caminho);
}


// ==================================================
// CONSTRUÇÃO DOS CARDS
// ==================================================

export function criarCardLivro(livro) {

    const leitura = livro.leitura_atual;

    const autores = list(livro.autores).join(', ');


    // Informações da edição

    let informacoes =
        livro.formato + ' · ' +
        livro.total_paginas + ' páginas';

    if (livro.total_leituras > 1) {

        informacoes +=
            ' · ' + livro.total_leituras + ' leituras';
    }


    // Informações da leitura atual

    let situacao = 'Não lido';

    let barraProgresso = null;

    if (leitura) {

        situacao =
            leitura.status.replaceAll('_', ' ') +
            ' · ' +
            leitura.maior_pagina + '/' +
            livro.total_paginas;

        barraProgresso = progresso(
            leitura.maior_pagina,
            livro.total_paginas
        );
    }


    // Criação do card

    return card(

        cover(livro),

        el('h3', {}, livro.titulo),

        txt(autores),

        txt(informacoes),

        barraProgresso,

        txt(situacao),

        action('Detalhes', () => {

    const endereco = new URL(
        '../livro/livro.html',
        import.meta.url
    );

    endereco.searchParams.set(
        'id',
        livro.id_livro
    );

    window.location.assign(endereco);

})
    );
}


// ==================================================
// EXIBIÇÃO DE GRUPOS DE LIVROS
// ==================================================

export function exibirGrupoLivros(grupo, livros) {

    grupo.replaceChildren();

    if (livros.length === 0) {

        grupo.append(vazio('Nenhum livro.'));

        return;
    }

    for (const livro of livros) {

        const cardLivro = criarCardLivro(livro);

        grupo.append(cardLivro);
    }
}


// ==================================================
// FORMULÁRIO DE CADASTRO E EDIÇÃO
// ==================================================

export function abrirFormularioLivro(
    destino,
    atualizar,
    livro = {},
    editando = false
) {

    // Campos do formulário

    const campos = [

        ['titulo', 'Título', 'text', livro.titulo],

        [
            'autores',
            'Autores (separados por vírgula)',
            'text',
            list(livro.autores).join(', ')
        ],

        [
            'categorias',
            'Categorias',
            'text',
            list(livro.categorias).join(', ')
        ],

        [
            'nome_editora',
            'Editora',
            'text',
            livro.editora
        ],

        [
            'total_paginas',
            'Total de páginas',
            'number',
            livro.total_paginas
        ],

        [
            'formato',
            'Formato',
            'select',
            livro.formato || 'fisico',
            ['fisico', 'virtual']
        ],

        ['isbn', 'ISBN', 'text', livro.isbn],

        ['capa_url', 'URL da capa', 'url', livro.capa_url],

        [
            'descricao',
            'Descrição',
            'textarea',
            livro.descricao
        ],

        [
            'quero_ler',
            'Quero ler',
            'checkbox',
            livro.quero_ler
        ],

        [
            'quero_comprar',
            'Quero comprar',
            'checkbox',
            livro.quero_comprar
        ]

    ];


    // Campo de exemplares utilizado durante o cadastro

    if (!editando) {

        campos.push([

            'codigos',

            'Códigos dos exemplares físicos (vírgulas)',

            'text',

            ''

        ]);
    }


    // Autores e categorias não são editados neste formulário

    if (editando) {

        campos.splice(1, 2);
    }


    // Define o título da janela

    const tituloJanela = editando
        ? 'Editar edição'
        : 'Cadastrar livro';


    // Abre o formulário

    edit(tituloJanela, campos, async valores => {

        const {
            autores,
            categorias,
            codigos,
            ...dados
        } = valores;


        // Atualização de uma edição existente

        if (editando) {

            await patch(
                '/livros/' + livro.id_livro,
                dados
            );

            return;
        }


        // Cadastro de exemplares físicos

        let exemplares = [];

        if (
            dados.formato === 'fisico' &&
            destino === 'estante'
        ) {

            exemplares = split(codigos).map(codigo => {

                return { codigo: codigo };

            });
        }


        // Cadastro de um novo livro

        await post('/livros', {

            ...dados,

            destino: destino,

            autores: split(autores),

            categorias: split(categorias),

            google_books_id: livro.google_books_id,

            exemplares: exemplares

        });

    }, atualizar);
}


// ==================================================
// BUSCA PELO GOOGLE BOOKS
// ==================================================

export function buscarGoogleBooks(destino, atualizar) {

    // Elementos da janela de busca

    const campoBusca = el('input', {

        placeholder: 'Título, autor ou ISBN'

    });

    const resultados = el('div');


    // Realiza a pesquisa

    async function pesquisarLivros() {

        const busca = encodeURIComponent(campoBusca.value);

        const resposta = await api(
            '/google-books?q=' + busca
        );


        // Remove os resultados anteriores

        resultados.replaceChildren(
            txt(resposta.mensagem || '')
        );


        // Exibe os livros encontrados

        for (const livro of list(resposta.resultados)) {

            const botaoCadastrar = action(

                'Revisar e cadastrar',

                () => {

                    fecharModal();

                    abrirFormularioLivro(
                        destino,
                        atualizar,
                        livro
                    );

                }

            );


            const cardResultado = card(

                el('strong', {}, livro.titulo),

                txt(list(livro.autores).join(', ')),

                botaoCadastrar

            );

            resultados.append(cardResultado);
        }
    }


    // Botão de pesquisa

    const botaoBuscar = action(
        'Buscar',
        pesquisarLivros
    );


    // Conteúdo da janela

    const corpo = el(

        'div',

        {},

        campoBusca,

        botaoBuscar,

        resultados

    );


    // Abre a janela do Google Books

    abrirModal({

        titulo: 'Google Books',

        corpo: corpo

    });
}