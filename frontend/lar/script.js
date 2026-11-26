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

// Contrato proposto: POST /api/auth/logout encerra a sessão no servidor.
// A rota precisa ser implementada no BackEnd antes de utilizar o botão.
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
