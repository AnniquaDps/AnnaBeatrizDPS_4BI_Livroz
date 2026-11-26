// ==================================================
// IMPORTAÇÕES
// ==================================================

import {
    api,
    definirToken
} from '../compartilhado/api.js';
import {
    prepararSenha,
    validarCampos
} from '../compartilhado/form-acesso.js';

// ==================================================
// ELEMENTOS HTML
// ==================================================

const formulario = document.getElementById('form-acesso');
const elementoErro = document.getElementById('erro');
const botaoCadastrar = formulario.querySelector('button[type="submit"]');

// ==================================================
// CADASTRO DO USUÁRIO
// ==================================================

async function realizarCadastro(evento) {

    // Impede o recarregamento da página

    evento.preventDefault();

    // Limpa as mensagens de erro anteriores

    elementoErro.textContent = '';

    // Valida os campos do formulário

    if (!validarCampos(formulario, elementoErro)) {
        return;
    }

    // Obtém os dados preenchidos pelo usuário

    const dados = {
        nome: formulario.elements.nome.value,
        email: formulario.elements.email.value,
        senha: formulario.elements.senha.value
    };

    // Impede múltiplos envios enquanto a requisição ocorre

    botaoCadastrar.disabled = true;
    try {

        // Envia os dados para o back-end

        const resposta = await api('/auth/cadastro', {
            method: 'POST',
            body: dados
        });

        // Verifica se o servidor retornou o token

        if (!resposta || !resposta.token) {
            throw new Error(
                'O servidor não retornou a autenticação esperada.'
            );
        }

        // Armazena o token de autenticação

        definirToken(resposta.token);

        // Redireciona o usuário para a página inicial

        window.location.assign('../lar/lar.html');
    } catch (erro) {

        // Exibe a mensagem de erro no formulário

        elementoErro.textContent = erro.message;
    } finally {

        // Habilita novamente o botão de cadastro

        botaoCadastrar.disabled = false;
    }
}

// ==================================================
// INICIALIZAÇÃO E EVENTOS
// ==================================================

// Configura os botões de visualização das senhas

prepararSenha(formulario);

// Configura o envio do formulário

formulario.addEventListener('submit', realizarCadastro);