const API = 'http://localhost:3000/api';
const cadastro = document.querySelector('#form-cadastro');
const verificacao = document.querySelector('#form-verificacao');
const nome = document.querySelector('#nome');
const email = document.querySelector('#email');
const senha = document.querySelector('#senha');
const confirmacao = document.querySelector('#confirmacao');
const codigo = document.querySelector('#codigo');
const mensagemCadastro = document.querySelector('#mensagem-cadastro');
const mensagemVerificacao = document.querySelector('#mensagem-verificacao');
const enviar = cadastro.querySelector('[type="submit"]');
const verificar = verificacao.querySelector('[type="submit"]');
const reenviar = document.querySelector('#reenviar');
const voltar = document.querySelector('#voltar');
let expiraEm = 0;
let reenvioEm = 0;
let ocupado = false;
let intervalo;

// Cada olho controla apenas seu próprio campo.
for (const botao of document.querySelectorAll('.mostrar-senha')) {
    botao.addEventListener('click', () => {
        const campo = document.getElementById(botao.dataset.campo);
        const visivel = campo.type === 'password';
        campo.type = visivel ? 'text' : 'password';
        botao.setAttribute('aria-pressed', String(visivel));
        botao.setAttribute('aria-label', `${visivel ? 'Ocultar' : 'Mostrar'} ${campo === senha ? 'senha' : 'confirmação de senha'}`);
        botao.querySelector('.risco').toggleAttribute('hidden', !visivel);
    });
}

async function requisicao(rota, dados = {}) {
    let resposta;
    try {
        resposta = await fetch(`${API}/auth/${rota}`, {
            method: 'POST', credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados)
        });
    } catch {
        throw new Error('Não foi possível conectar ao servidor.');
    }
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(corpo.mensagem || 'Não foi possível concluir a solicitação.');
    return corpo;
}

function atualizarTempo() {
    const restante = Math.max(0, Math.ceil((expiraEm - Date.now()) / 1000));
    const espera = Math.max(0, Math.ceil((reenvioEm - Date.now()) / 1000));
    const minutos = String(Math.floor(restante / 60)).padStart(2, '0');
    const segundos = String(restante % 60).padStart(2, '0');
    document.querySelector('#tempo').textContent = restante ? `${minutos}:${segundos}` : 'Código expirado';
    verificar.disabled = ocupado || restante === 0;
    reenviar.disabled = ocupado || espera > 0;
    reenviar.textContent = espera ? `Reenviar em ${espera}s` : 'Reenviar código';
    voltar.disabled = ocupado;
}

// O servidor informa os prazos. O contador é somente uma indicação visual.
function iniciarTempo(dados) {
    if (!Number.isFinite(dados.expira_em_segundos) || dados.expira_em_segundos <= 0 ||
        !Number.isFinite(dados.reenvio_em_segundos) || dados.reenvio_em_segundos < 0) {
        throw new Error('O servidor não informou a validade do código corretamente.');
    }
    expiraEm = Date.now() + dados.expira_em_segundos * 1000;
    reenvioEm = Date.now() + dados.reenvio_em_segundos * 1000;
    clearInterval(intervalo);
    atualizarTempo();
    intervalo = setInterval(atualizarTempo, 1000);
}

function limparSenhas() {
    senha.value = '';
    confirmacao.value = '';
    for (const botao of document.querySelectorAll('.mostrar-senha')) {
        if (botao.getAttribute('aria-pressed') === 'true') botao.click();
    }
}

cadastro.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (ocupado) return;
    mensagemCadastro.textContent = '';
    const gmail = email.value.trim().toLowerCase();
    if (!nome.value.trim()) { mensagemCadastro.textContent = 'Informe seu nome.'; return; }
    if (!/^[a-z0-9.]+(?:\+[a-z0-9._+-]+)?@gmail\.com$/i.test(gmail)) {
        mensagemCadastro.textContent = 'Informe um endereço @gmail.com válido.'; return;
    }
    if (senha.value !== confirmacao.value) { mensagemCadastro.textContent = 'As senhas precisam ser iguais.'; return; }
    if (senha.value.length < 8 || new TextEncoder().encode(senha.value).length > 72) {
        mensagemCadastro.textContent = 'Use pelo menos 8 caracteres e no máximo 72 bytes.'; return;
    }
    ocupado = true;
    enviar.disabled = true;
    enviar.textContent = 'Enviando...';
    try {
        const dados = await requisicao('cadastro/solicitar-codigo', {
            nome: nome.value.trim(), email: gmail, senha: senha.value
        });
        iniciarTempo(dados);
        limparSenhas();
        cadastro.hidden = true;
        verificacao.hidden = false;
        document.querySelector('#etapa').textContent = 'Etapa 2 de 2';
        document.querySelector('#titulo').textContent = 'Confirme seu Gmail.';
        document.querySelector('#descricao').textContent = 'Falta pouco para criar sua conta.';
        document.querySelector('#email-enviado').textContent = gmail;
        codigo.focus();
    } catch (erro) { mensagemCadastro.textContent = erro.message; }
    finally { ocupado = false; enviar.disabled = false; enviar.textContent = 'Enviar código'; atualizarTempo(); }
});

codigo.addEventListener('input', () => { codigo.value = codigo.value.replace(/\D/g, '').slice(0, 6); });

verificacao.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (ocupado || Date.now() >= expiraEm) return;
    ocupado = true;
    mensagemVerificacao.textContent = '';
    mensagemVerificacao.classList.remove('sucesso');
    atualizarTempo();
    verificar.textContent = 'Verificando...';
    let criado = false;
    try {
        await requisicao('cadastro/confirmar', { codigo: codigo.value });
        criado = true;
        clearInterval(intervalo);
        window.location.href = '../login/index.html';
    } catch (erro) { mensagemVerificacao.textContent = erro.message; }
    finally { if (!criado) { ocupado = false; verificar.textContent = 'Verificar e criar conta'; atualizarTempo(); } }
});

reenviar.addEventListener('click', async () => {
    if (ocupado || Date.now() < reenvioEm) return;
    ocupado = true;
    mensagemVerificacao.textContent = '';
    mensagemVerificacao.classList.remove('sucesso');
    atualizarTempo();
    try {
        const dados = await requisicao('cadastro/reenviar-codigo');
        iniciarTempo(dados);
        codigo.value = '';
        mensagemVerificacao.classList.add('sucesso');
        mensagemVerificacao.textContent = 'Novo código enviado. Utilize o mais recente.';
        codigo.focus();
    } catch (erro) { mensagemVerificacao.textContent = erro.message; }
    finally { ocupado = false; atualizarTempo(); }
});

voltar.addEventListener('click', () => {
    if (ocupado) return;
    clearInterval(intervalo);
    expiraEm = reenvioEm = 0;
    codigo.value = '';
    mensagemVerificacao.textContent = '';
    mensagemVerificacao.classList.remove('sucesso');
    verificacao.hidden = true;
    cadastro.hidden = false;
    document.querySelector('#etapa').textContent = 'Etapa 1 de 2';
    document.querySelector('#titulo').textContent = 'Crie sua conta.';
    document.querySelector('#descricao').textContent = 'Comece a organizar seu universo literário.';
    email.focus();
});
