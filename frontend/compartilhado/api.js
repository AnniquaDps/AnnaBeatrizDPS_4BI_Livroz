// ==================================================
// CONFIGURAÇÕES DA API
// ==================================================

const API_URL = 'http://localhost:3001/api';
let token = sessionStorage.getItem('livroz.token');


// ==================================================
// CONTROLE DO TOKEN DE AUTENTICAÇÃO
// ==================================================

export function definirToken(valor) {
    token = valor;
    if (valor) {
        sessionStorage.setItem('livroz.token', valor);
    } else {
        sessionStorage.removeItem('livroz.token');
    }
}

export function temToken() {
    return Boolean(token);
}

// ==================================================
// TRATAMENTO DE ERROS
// ==================================================

export class ApiError extends Error {
    constructor(mensagem, status, codigo) {
        super(mensagem);
        this.status = status;
        this.codigo = codigo;
    }
}

// ==================================================
// COMUNICAÇÃO COM O BACK-END
// ==================================================

export async function api(caminho, opcoes = {}) {
    const {
        method = 'GET',
        body,
        signal,
        headers = {}
    } = opcoes;
    const tokenAtual = token;

    // Configurações iniciais da requisição

    const configuracoes = {
        method: method,
        signal: signal,
        headers: {
            Accept: 'application/json'
        }
    };

    // Adiciona o corpo da requisição, quando necessário

    if (body !== undefined) {
        configuracoes.headers['Content-Type'] = 'application/json';
        configuracoes.body = JSON.stringify(body);
    }

    // Adiciona o token para acessar rotas protegidas

    if (tokenAtual) {
        configuracoes.headers.Authorization = `Bearer ${tokenAtual}`;
    }

    // Adiciona eventuais cabeçalhos personalizados

    Object.assign(configuracoes.headers, headers);

    // Envia a requisição ao servidor

    let resposta;
    try {
        resposta = await fetch(API_URL + caminho, configuracoes);
    } catch (erro) {
        if (erro.name === 'AbortError') {
            throw erro;
        }
        throw new ApiError(
            'Não foi possível conectar ao servidor.',
            0
        );
    }

    // Converte a resposta recebida para JSON

    let dados;
    try {
        dados = await resposta.json();
    } catch (erro) {
        throw new ApiError(
            `O servidor retornou uma resposta inválida (HTTP ${resposta.status}).`,
            resposta.status
        );
    }

    // Verifica se ocorreu algum erro na operação

    if (!resposta.ok) {

        // Verifica se a sessão do usuário expirou

        if (
            resposta.status === 401 &&
            tokenAtual &&
            tokenAtual === token
        ) {
            definirToken(null);
            window.dispatchEvent(
                new Event('livroz:expirou')
            );
        }
        throw new ApiError(
            dados?.erro || 'Falha na operação.',
            resposta.status,
            dados?.codigo
        );
    }

    // Retorna os dados recebidos

    return dados;
}