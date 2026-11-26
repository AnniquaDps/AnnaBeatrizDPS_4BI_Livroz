const API = 'http://localhost:3000/api';
const formulario = document.querySelector('#form-login');
const senha = document.querySelector('#senha');
const mostrarSenha = document.querySelector('#mostrar-senha');
const mensagem = document.querySelector('#mensagem');
const entrar = formulario.querySelector('button[type="submit"]');

// Alterna a visibilidade da senha sem enviar o formulário.
mostrarSenha.addEventListener('click', () => {
    const visivel = senha.type === 'password';
    senha.type = visivel ? 'text' : 'password';
    const rotulo = visivel ? 'Ocultar senha' : 'Mostrar senha';
    mostrarSenha.setAttribute('aria-label', rotulo);
    mostrarSenha.title = rotulo;
    document.querySelector('#risco').toggleAttribute('hidden', !visivel);
});

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    mensagem.textContent = '';
    entrar.disabled = true;
    entrar.textContent = 'Entrando...';

    try {
        const resposta = await fetch(`${API}/auth/login`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.querySelector('#email').value.trim(),
                senha: senha.value
            })
        });
        if (resposta.ok) {
            window.location.href = '../lar/index.html';
        } else if (resposta.status === 401) {
            mensagem.textContent = 'E-mail ou senha incorretos.';
        } else if (resposta.status === 429) {
            mensagem.textContent = 'Muitas tentativas. Tente novamente mais tarde.';
        } else {
            mensagem.textContent = 'Não foi possível entrar. Tente novamente.';
        }
    } catch (erro) {
        mensagem.textContent = 'Não foi possível conectar ao servidor.';
    } finally {
        entrar.disabled = false;
        entrar.textContent = 'Entrar';
    }
});
