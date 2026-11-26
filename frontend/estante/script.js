// Endereço do BackEnd. Use o mesmo host no Live Server.
const API_URL = 'http://localhost:3000';
const busca = document.getElementById('busca');
const ordem = document.getElementById('ordem');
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

// O estado é obtido da leitura mais recente, não do formato do livro.
function grupo(livro) {
    const status = livro.leitura_atual?.status;
    if (status === 'em_andamento' || status === 'pausada') return 'lendo';
    if (status === 'concluida') return 'concluido';
    return 'nao-lido';
}

function criarCartao(livro) {
    const cartao = modelo.content.firstElementChild.cloneNode(true);
    cartao.href = `../livro/index.html?id=${encodeURIComponent(livro.id_livro)}`;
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
    const leitura = livro.leitura_atual;
    if (leitura) {
        const nomes = { em_andamento: 'Em andamento', pausada: 'Pausada', concluida: 'Concluída' };
        let texto = nomes[leitura.status] || '';
        if (leitura.numero > 1) texto += ` · Ciclo ${leitura.numero}`;
        if (grupo(livro) === 'lendo' && livro.total_paginas > 0) {
            const percentual = Math.min(100, Math.max(0, Math.round(leitura.maior_pagina / livro.total_paginas * 100)));
            const barra = cartao.querySelector('progress');
            barra.value = percentual;
            barra.setAttribute('aria-label', `Progresso: ${percentual}%`);
            barra.hidden = false;
            texto += ` · ${percentual}%`;
        }
        cartao.querySelector('.situacao').textContent = texto;
    }
    return cartao;
}

function exibirLivros() {
    const termo = normalizar(busca.value.trim());
    const filtrados = livros.filter(livro => {
        const corresponde = normalizar(livro.titulo).includes(termo) || normalizar(autores(livro)).includes(termo);
        return corresponde && (formato.value === 'todos' || livro.formato === formato.value);
    });
    filtrados.sort((a, b) => {
        if (ordem.value === 'recente') return new Date(b.criado_em) - new Date(a.criado_em);
        if (ordem.value === 'antigo') return new Date(a.criado_em) - new Date(b.criado_em);
        if (ordem.value === 'autor') return autores(a).localeCompare(autores(b), 'pt-BR') || a.titulo.localeCompare(b.titulo, 'pt-BR');
        return a.titulo.localeCompare(b.titulo, 'pt-BR');
    });
    document.getElementById('total').textContent = `${filtrados.length} de ${livros.length} livros`;
    for (const nome of ['lendo', 'nao-lido', 'concluido']) {
        const lista = document.getElementById(nome);
        const itens = filtrados.filter(livro => grupo(livro) === nome);
        lista.replaceChildren();
        document.getElementById(`total-${nome}`).textContent = `(${itens.length})`;
        for (const livro of itens) lista.appendChild(criarCartao(livro));
        if (!itens.length) {
            const vazio = document.createElement('p');
            vazio.className = 'vazio';
            vazio.textContent = 'Nenhum livro nesta seção.';
            lista.appendChild(vazio);
        }
    }
}

async function carregarLivros() {
    mensagem.textContent = 'Carregando livros...';
    recarregar.hidden = true;
    acervo.hidden = true;
    document.getElementById('total').textContent = '';
    try {
        const resposta = await fetch(`${API_URL}/api/livros?destino=estante`, { credentials: 'include' });
        if (resposta.status === 401) {
            window.location.href = '../login/index.html';
            return;
        }
        if (!resposta.ok) throw new Error('Falha ao consultar livros');
        livros = await resposta.json();
        if (!Array.isArray(livros)) throw new Error('Resposta inválida');
        exibirLivros();
        acervo.hidden = false;
        mensagem.textContent = livros.length ? '' : 'Sua Estante está vazia. Cadastre seu primeiro livro!';
    } catch (erro) {
        mensagem.textContent = 'Não foi possível carregar a Estante. Confira se o BackEnd está disponível.';
        recarregar.hidden = false;
        console.error(erro);
    }
}

busca.addEventListener('input', exibirLivros);
ordem.addEventListener('change', exibirLivros);
formato.addEventListener('change', exibirLivros);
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
