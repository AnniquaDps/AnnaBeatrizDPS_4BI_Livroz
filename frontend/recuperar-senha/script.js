const API = 'http://localhost:3000/api/auth';
const $ = (id) => document.getElementById(id);
const forms = [$('form-email'), $('form-codigo'), $('form-senha')];
const email = $('email');
const codigo = $('codigo');
const senha = $('senha');
const confirmacao = $('confirmacao');
let etapa = 0;
let ocupado = false;
let expiraEm = 0;
let reenvioEm = 0;
let intervalo;

async function requisicao(rota, dados = {}) {
    let resposta;
    try {
        resposta = await fetch(`${API}/${rota}`, {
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

function mostrarEtapa(numero) {
    etapa = numero;
    forms.forEach((form, i) => form.hidden = i !== numero);
    $('sucesso').hidden = numero !== 3;
    $('nav-login').hidden = numero === 3;
    $('etapa').textContent = numero === 3 ? 'Concluído' : `Etapa ${numero + 1} de 3`;
    $('titulo').textContent = ['Recupere sua senha.', 'Confirme seu Gmail.', 'Crie uma nova senha.', 'Tudo pronto!'][numero];
    $('descricao').textContent = ['Informe o Gmail associado à sua conta.', 'Digite o código de seis dígitos.', 'Escolha uma nova senha para sua conta.', 'Você já pode acessar sua biblioteca novamente.'][numero];
    $('titulo').focus();
    atualizarTempo();
}

function segundosAte(prazo) {
    return Math.max(0, Math.ceil((prazo - Date.now()) / 1000));
}
function formatar(segundos) {
    return `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
}
function atualizarTempo() {
    const restante = segundosAte(expiraEm);
    const espera = segundosAte(reenvioEm);
    $('tempo').textContent = restante ? formatar(restante) : 'Código expirado';
    $('tempo-senha').textContent = restante ? formatar(restante) : 'Prazo expirado. Recomece a recuperação.';
    forms.forEach((form, i) => {
        form.querySelector('[type="submit"]').disabled = ocupado || (i > 0 && restante === 0);
    });
    $('reenviar').disabled = ocupado || espera > 0;
    $('reenviar').textContent = espera ? `Reenviar em ${espera}s` : 'Reenviar código';
    $('voltar').disabled = $('reiniciar').disabled = ocupado;
}
function iniciarTempo(dados, comReenvio = true) {
    if (!Number.isFinite(dados.expira_em_segundos) || dados.expira_em_segundos <= 0 ||
        (comReenvio && (!Number.isFinite(dados.reenvio_em_segundos) || dados.reenvio_em_segundos < 0))) {
        throw new Error('O servidor não informou o prazo corretamente.');
    }
    expiraEm = Date.now() + dados.expira_em_segundos * 1000;
    reenvioEm = comReenvio ? Date.now() + dados.reenvio_em_segundos * 1000 : 0;
    clearInterval(intervalo);
    intervalo = setInterval(atualizarTempo, 1000);
}

// Bloqueia envios simultâneos e exibe erros na etapa correspondente.
async function executar(idMensagem, acao) {
    if (ocupado) return;
    const mensagem = $(idMensagem);
    mensagem.textContent = '';
    mensagem.classList.remove('sucesso');
    ocupado = true;
    atualizarTempo();
    try { await acao(); }
    catch (erro) { mensagem.textContent = erro.message; }
    finally { ocupado = false; atualizarTempo(); }
}

forms[0].addEventListener('submit', (evento) => {
    evento.preventDefault();
    const gmail = email.value.trim().toLowerCase();
    if (!/^[a-z0-9.]+(?:\+[a-z0-9._+-]+)?@gmail\.com$/i.test(gmail)) {
        $('mensagem-email').textContent = 'Informe um endereço @gmail.com válido.';
        return;
    }
    executar('mensagem-email', async () => {
        const dados = await requisicao('esqueci-senha', { email: gmail });
        iniciarTempo(dados);
        $('email-enviado').textContent = gmail;
        codigo.value = '';
        mostrarEtapa(1);
        codigo.focus();
    });
});
codigo.addEventListener('input', () => codigo.value = codigo.value.replace(/\D/g, '').slice(0, 6));
forms[1].addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (Date.now() >= expiraEm) return;
    executar('mensagem-codigo', async () => {
        const dados = await requisicao('verificar-codigo-recuperacao', { codigo: codigo.value });
        iniciarTempo(dados, false);
        codigo.value = '';
        mostrarEtapa(2);
        senha.focus();
    });
});
$('reenviar').addEventListener('click', () => {
    if (Date.now() < reenvioEm) return;
    executar('mensagem-codigo', async () => {
        iniciarTempo(await requisicao('reenviar-codigo-recuperacao'));
        codigo.value = '';
        $('mensagem-codigo').classList.add('sucesso');
        $('mensagem-codigo').textContent = 'Se houver uma conta associada, um novo código será enviado.';
        codigo.focus();
    });
});

for (const botao of document.querySelectorAll('.mostrar-senha')) {
    botao.addEventListener('click', () => {
        const campo = $(botao.dataset.campo);
        const visivel = campo.type === 'password';
        campo.type = visivel ? 'text' : 'password';
        botao.setAttribute('aria-pressed', String(visivel));
        botao.setAttribute('aria-label', `${visivel ? 'Ocultar' : 'Mostrar'} ${campo === senha ? 'senha' : 'confirmação de senha'}`);
        botao.querySelector('.risco').toggleAttribute('hidden', !visivel);
    });
}
function limparSenhas() {
    senha.value = confirmacao.value = '';
    for (const botao of document.querySelectorAll('.mostrar-senha')) {
        if (botao.getAttribute('aria-pressed') === 'true') botao.click();
    }
}
forms[2].addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (Date.now() >= expiraEm) return;
    if (senha.value !== confirmacao.value) {
        $('mensagem-senha').textContent = 'As senhas precisam ser iguais.'; return;
    }
    if ([...senha.value].length < 8 || new TextEncoder().encode(senha.value).length > 72) {
        $('mensagem-senha').textContent = 'Use pelo menos 8 caracteres e no máximo 72 bytes.'; return;
    }
    executar('mensagem-senha', async () => {
        await requisicao('redefinir-senha', { senha: senha.value });
        limparSenhas();
        clearInterval(intervalo);
        expiraEm = 0;
        mostrarEtapa(3);
    });
});
function reiniciar() {
    if (ocupado) return;
    clearInterval(intervalo);
    expiraEm = reenvioEm = 0;
    codigo.value = '';
    limparSenhas();
    for (const id of ['mensagem-email', 'mensagem-codigo', 'mensagem-senha']) {
        $(id).textContent = '';
        $(id).classList.remove('sucesso');
    }
    mostrarEtapa(0);
    email.focus();
}
$('voltar').addEventListener('click', reiniciar);
$('reiniciar').addEventListener('click', reiniciar);
atualizarTempo();
