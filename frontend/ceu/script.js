// Endereço do BackEnd. Use o mesmo host no Live Server.
const API_URL = 'http://localhost:3000';
const busca = document.getElementById('busca');
const ordem = document.getElementById('ordem');
const desejo = document.getElementById('desejo');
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
                imagem.loading = 'lazy';
                imagem.src = url.href;
            }
        } catch { /* URL inválida: mantém o marcador Sem capa. */ }
    }
    // Os dois desejos são independentes: um livro pode ter ambos.
    const marcadores = cartao.querySelector('.marcadores');
    for (const [ativo, texto] of [[livro.quero_ler, 'Quero ler'], [livro.quero_comprar, 'Quero comprar']]) {
        if (ativo) {
            const marcador = document.createElement('span');
            marcador.className = 'marcador';
            marcador.textContent = texto;
            marcadores.appendChild(marcador);
        }
    }
    // A transferência só será confirmada após revisão na página Livro.
    cartao.querySelector('.mover').href = `../livro/index.html?id=${encodeURIComponent(livro.id_livro)}&acao=mover-estante`;
    return cartao;
}

function exibirLivros() {
    const termo = normalizar(busca.value.trim());
    const filtrados = livros.filter(livro => {
        const corresponde = normalizar(livro.titulo).includes(termo) || normalizar(autores(livro)).includes(termo);
        const desejos = { todos: true, ler: livro.quero_ler, comprar: livro.quero_comprar, ambos: livro.quero_ler && livro.quero_comprar, nenhum: !livro.quero_ler && !livro.quero_comprar };
        return corresponde && desejos[desejo.value] && (formato.value === 'todos' || livro.formato === formato.value);
    });
    filtrados.sort((a, b) => {
        if (ordem.value === 'recente') return new Date(b.criado_em) - new Date(a.criado_em);
        if (ordem.value === 'antigo') return new Date(a.criado_em) - new Date(b.criado_em);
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
        vazio.textContent = livros.length ? 'Nenhum livro corresponde aos filtros.' : 'Seu Céu ainda está vazio. Adicione um desejo!';
        lista.appendChild(vazio);
    }
}

async function carregarLivros() {
    mensagem.textContent = 'Carregando livros...';
    recarregar.hidden = true;
    acervo.hidden = true;
    document.getElementById('total').textContent = '';
    try {
        const resposta = await fetch(`${API_URL}/api/livros?destino=ceu`, { credentials: 'include' });
        if (resposta.status === 401) {
            window.location.href = '../login/index.html';
            return;
        }
        if (!resposta.ok) throw new Error('Falha ao consultar livros');
        livros = await resposta.json();
        if (!Array.isArray(livros)) throw new Error('Resposta inválida');
        exibirLivros();
        acervo.hidden = false;
        mensagem.textContent = livros.length ? '' : '';
    } catch (erro) {
        mensagem.textContent = 'Não foi possível carregar o Céu. Confira se o BackEnd está disponível.';
        recarregar.hidden = false;
        console.error(erro);
    }
}

busca.addEventListener('input', exibirLivros);
ordem.addEventListener('change', exibirLivros);
formato.addEventListener('change', exibirLivros);
desejo.addEventListener('change', exibirLivros);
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
