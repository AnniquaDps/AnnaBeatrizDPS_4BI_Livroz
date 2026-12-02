// Endereço do Express. Ajuste a porta conforme o seu server.js.
const API_URL = 'http://localhost:3000';

const data = document.getElementById('data');
const mensagem = document.getElementById('mensagem');
const botaoSair = document.getElementById('sair');

// Exibe a data atual, sem depender do BackEnd.
const hoje = new Date();
data.textContent = hoje.toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric'
});
data.dateTime = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

// Encerra a sessão no servidor.
botaoSair.addEventListener('click', async function () {
    botaoSair.disabled = true;
    mensagem.textContent = '';
    try {
        const resposta = await fetch(`${API_URL}/api/auth/logout`, {
            method: 'POST',
            credentials: 'include'
        });
        if (!resposta.ok) {
            throw new Error('Não foi possível encerrar a sessão.');
        }
        window.location.href = '../login/index.html';
    } catch (erro) {
        mensagem.textContent = 'Não foi possível sair. Confira se o servidor e a rota de logout estão disponíveis.';
    } finally {
        botaoSair.disabled = false;
    }
});

// Verifica a sessão ao abrir ou retornar à página pelo histórico.
async function verificarSessao() {
    try {
        const resposta = await fetch(`${API_URL}/api/auth/me`, { credentials: 'include', cache: 'no-store' });
        if (resposta.status === 401) {
            window.location.replace('../login/index.html');
            return;
        }
        if (!resposta.ok) throw new Error('Falha ao consultar sessão.');
        const usuario = await resposta.json();
        document.getElementById('saudacao').textContent = `Bem-vindo ao seu Lar, ${usuario.nome}.`;
    } catch (erro) {
        mensagem.textContent = 'Não foi possível verificar a sessão. Confira o servidor.';
    }
}
window.addEventListener('pageshow', verificarSessao);
