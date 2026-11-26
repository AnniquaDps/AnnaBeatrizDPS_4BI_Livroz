// ==================================================
// IMPORTAÇÕES
// ==================================================

import { definirToken } from '../compartilhado/api.js';
import { confirmar } from '../js/modal.js';

// ==================================================
// ENCERRAMENTO DA AUTENTICAÇÃO
// ==================================================

export function sair() {
    definirToken(null);
    window.location.replace(
        new URL('../login/login.html', import.meta.url)
    );
}

// ==================================================
// CARREGAMENTO DO MENU LATERAL
// ==================================================

export async function carregarMenu(pagina, usuario) {

    // Localiza o arquivo HTML do menu

    const endereco = new URL('./menu.html', import.meta.url);
    const resposta = await fetch(endereco);
    if (!resposta.ok) {
        throw new Error('Não foi possível carregar o menu lateral.');
    }

    // Converte o conteúdo recebido em um documento HTML

    const documento = new DOMParser().parseFromString(
        await resposta.text(),
        'text/html'
    );
    const menu = documento.querySelector('.sidebar');

    // Ajusta os caminhos dos links do menu

    for (const link of menu.querySelectorAll('[href]')) {
        link.href = new URL(
            link.getAttribute('href'),
            endereco
        ).href;
    }

    // Insere o menu na página atual

    document.getElementById('menu-lateral').replaceChildren(menu);

    // Destaca a opção correspondente à página atual

    for (const link of menu.querySelectorAll('[data-rota]')) {
        if (link.dataset.rota === pagina) {
            link.setAttribute('aria-current', 'page');
        }
    }

    // Exibe o nome do usuário autenticado

    menu.querySelector('#nome-conta').textContent = usuario.nome;

    // Configura o botão de saída

    menu.querySelector('#sair').addEventListener('click', async () => {
        const confirmado = await confirmar(
            'Deseja sair? A sessão de leitura continuará registrada.'
        );
        if (confirmado) {
            sair();
        }
    });
}