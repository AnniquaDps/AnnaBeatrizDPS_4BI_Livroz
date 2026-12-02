// Endereço do BackEnd. Use o mesmo host no Live Server.
const API_URL = 'http://localhost:3000';
const busca = document.getElementById('busca');
const ordem = document.getElementById('ordem');
const destino = document.getElementById('destino');
const formato = document.getElementById('formato');
const mensagem = document.getElementById('mensagem');
const acervo = document.getElementById('acervo');
const recarregar = document.getElementById('recarregar');
const modelo = document.getElementById('modelo-livro');
let livros = [];

// Ignora maiúsculas e acentos na busca.
function normalizar(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function autores(livro) {
    return (livro.autores || []).join(', ');
}

function criarCartao(livro) {
    const cartao = modelo.content.firstElementChild.cloneNode(true);
    cartao.querySelector('.link-livro').href = `../livro/index.html?id=${encodeURIComponent(livro.id_livro)}`;
    cartao.querySelector('h3').textContent = livro.titulo;
    cartao.querySelector('.autor').textContent = autores(livro) || 'Autor não informado';
    cartao.querySelector('.detalhes').textContent = livro.formato === 'fisico' ? 'Físico' : 'Virtual';
    const imagem = cartao.querySelector('img');
    if (livro.capa_url) {
        try {
            const url = new URL(livro.capa_url);
            if (['http:', 'https:'].includes(url.protocol)) {
                imagem.addEventListener('load', () => { imagem.hidden = false; }, { once: true });
                imagem.addEventListener('error', () => { imagem.hidden = true; });
                imagem.loading = 'eager';
                imagem.src = url.href;
            }
        } catch { /* URL inválida: mantém o marcador Sem capa. */ }
    }
    const origem = livro.destino === 'estante' ? 'Estante' : 'Céu';
    cartao.querySelector('.situacao').textContent = 'Origem: ' + origem;
    cartao.querySelector('.data').textContent = 'Arquivado em: ' + new Date(livro.arquivado_em).toLocaleDateString('pt-BR');
    const motivos = { sem_exemplares_ativos: 'Sem exemplares ativos', preferencia_pessoal: 'Preferência pessoal' };
    const motivo = livro.motivo_arquivamento;
    cartao.querySelector('.motivo').textContent = 'Motivo: ' + (Object.hasOwn(motivos, motivo) ? motivos[motivo] : motivo || 'Não informado');
    // A ficha abre a revisão; nenhuma alteração acontece ao clicar no link.
    const restaurar = cartao.querySelector('.restaurar');
    restaurar.href = `../livro/index.html?id=${encodeURIComponent(livro.id_livro)}&acao=restaurar`;
    restaurar.setAttribute('aria-label', 'Restaurar ' + livro.titulo);
    return cartao;
}

function exibirLivros() {
    const termo = normalizar(busca.value.trim());
    const filtrados = livros.filter(livro => {
        const corresponde = normalizar(livro.titulo).includes(termo) || normalizar(autores(livro)).includes(termo);
        return corresponde && (destino.value === 'todos' || livro.destino === destino.value)
            && (formato.value === 'todos' || livro.formato === formato.value);
    });
    filtrados.sort((a, b) => {
        if (ordem.value === 'recente') return new Date(b.arquivado_em) - new Date(a.arquivado_em);
        if (ordem.value === 'antigo') return new Date(a.arquivado_em) - new Date(b.arquivado_em);
        if (ordem.value === 'autor') return autores(a).localeCompare(autores(b), 'pt-BR') || a.titulo.localeCompare(b.titulo, 'pt-BR');
        return a.titulo.localeCompare(b.titulo, 'pt-BR');
    });
    document.getElementById('total').textContent = `${filtrados.length} de ${livros.length} livros`;
    const lista = document.getElementById('lista');
    lista.replaceChildren();
    for (const livro of filtrados) lista.appendChild(criarCartao(livro));
    if (!filtrados.length) {
        const vazio = document.createElement('p');
        vazio.className = 'vazio';
        vazio.textContent = livros.length ? 'Nenhum livro corresponde aos filtros.' : 'Nenhum livro arquivado. Os livros arquivados aparecerão aqui.';
        lista.appendChild(vazio);
    }
}

async function carregarLivros() {
    mensagem.textContent = 'Carregando livros...';
    recarregar.hidden = true;
    acervo.hidden = true;
    document.getElementById('total').textContent = '';
    try {
        const resposta = await fetch(`${API_URL}/api/livros?arquivados=true`, { credentials: 'include' });
        if (resposta.status === 401) {
            window.location.href = '../login/index.html';
            return;
        }
        if (!resposta.ok) throw new Error('Falha ao consultar livros');
        livros = await resposta.json();
        if (!Array.isArray(livros)) throw new Error('Resposta inválida');
        exibirLivros();
        acervo.hidden = false;
        mensagem.textContent = '';
    } catch (erro) {
        mensagem.textContent = 'Não foi possível carregar os livros arquivados. Confira se o BackEnd está disponível.';
        recarregar.hidden = false;
        console.error(erro);
    }
}

busca.addEventListener('input', exibirLivros);
ordem.addEventListener('change', exibirLivros);
formato.addEventListener('change', exibirLivros);
destino.addEventListener('change', exibirLivros);
recarregar.addEventListener('click', carregarLivros);
document.getElementById('sair').addEventListener('click', async function () {
    this.disabled = true;
    try {
        const resposta = await fetch(`${API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' });
        if (!resposta.ok) throw new Error('Falha no logout');
        window.location.href = '../login/index.html';
    } catch {
        mensagem.textContent = 'Não foi possível sair. Confira o BackEnd.';
    } finally {
        this.disabled = false;
    }
});
carregarLivros();

// Atualiza a listagem ao retornar pelo histórico do navegador.
window.addEventListener('pageshow', evento => { if (evento.persisted) carregarLivros(); });
