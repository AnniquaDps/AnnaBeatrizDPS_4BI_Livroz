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
import { home } from '../js/modules/lar.js';
import {
    ligarTimer,
    abrirCronometro
} from '../compartilhado/sessao-leitura.js';

// ==================================================
// ELEMENTOS HTML
// ==================================================

const elementoErro = document.getElementById('erro-lar');
const botaoCronometro = document.getElementById('abrir-timer');

// ==================================================
// NAVEGAÇÃO TEMPORÁRIA
// ==================================================

// Abre as telas que ainda não foram migradas

function abrirLegado(rota) {
    window.location.assign('../legado.html' + rota);
}

// ==================================================
// INICIALIZAÇÃO DA TELA
// ==================================================

async function iniciarLar() {

    // Verifica se o usuário está autenticado

    if (!temToken()) {
        sair();
        return;
    }
    try {

        // Obtém os dados do usuário

        const usuario = await api('/auth/me');

        // Carrega o menu lateral

        await carregarMenu('lar', usuario);

        // Inicializa o cronômetro

        ligarTimer();

        // Localiza a área de conteúdo do Lar

        const pagina = document.querySelector('[data-pagina="lar"]');

        // Carrega as informações da biblioteca

        await home(pagina);
    } catch (erro) {
        elementoErro.textContent = erro.message;
    }
}

// ==================================================
// EVENTOS
// ==================================================

// Abre a tela do cronômetro

botaoCronometro.addEventListener('click', () => {
    abrirLegado('#cronometro');
});

// Encerra a autenticação quando o token expira

window.addEventListener('livroz:expirou', sair);

// Redireciona para as telas da estrutura antiga

window.addEventListener('hashchange', () => {
    if (
        window.location.hash &&
        window.location.hash !== '#conteudo'
    ) {
        abrirLegado(window.location.hash);
    }
});

// ==================================================
// EXECUÇÃO
// ==================================================

iniciarLar();