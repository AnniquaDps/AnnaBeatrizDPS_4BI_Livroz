const API_URL = 'http://localhost:3000';
const el = id => document.getElementById(id);
const form = el('cadastro');
let alterado = false;
let salvando = false;
const valor = id => el(id).value.trim();
const opcional = id => valor(id) || null;
const ids = id => [...el(id).selectedOptions].map(o => o.value);
const destinoInicial = new URLSearchParams(location.search).get('destino');
if (['estante', 'ceu'].includes(destinoInicial)) el('destino').value = destinoInicial;

function atualizarObra() {
    const nova = el('tipo-obra').value === 'nova';
    el('obra-nova').hidden = !nova;
    el('obra-existente').hidden = nova;
    for (const campo of el('obra-nova').querySelectorAll('input, textarea, select, button')) campo.disabled = !nova;
    el('id-obra').disabled = nova;
    el('id-obra').required = !nova;
    if (!nova && el('id-obra').options.length === 1) carregarObras();
}
async function carregarObras() {
    el('estado-obras').textContent = 'Carregando obras...';
    el('recarregar-obras').disabled = true;
    try {
        const obras = await api('/api/catalogo/obras');
        const anterior = el('id-obra').value;
        el('id-obra').replaceChildren(new Option('Selecione uma obra', ''));
        for (const obra of obras) el('id-obra').add(new Option(obra.titulo + (obra.autores?.length ? ' — ' + obra.autores.join(', ') : '') + ' (#' + obra.id_obra + ')', obra.id_obra));
        el('id-obra').value = anterior;
        el('id-obra').dispatchEvent(new Event('change')); 
        el('estado-obras').textContent = obras.length ? '' : 'Nenhuma obra cadastrada. Você pode criar uma nova.';
    } catch (erro) { el('estado-obras').textContent = erro.message; }
    finally { el('recarregar-obras').disabled = false; }
}
function atualizarExemplares() {
    const lista = el('lista-exemplares');
    [...lista.children].forEach((item, i) => {
        item.querySelector('h3').textContent = `Exemplar ${i + 1}`;
        item.querySelector('button').disabled = lista.children.length === 1;
    });
}
function adicionarExemplar() {
    const item = document.createElement('div');
    item.className = 'exemplar';
    item.innerHTML = '<header><h3>Exemplar</h3><button type="button" class="secundario">Remover</button></header><label>Anotação (opcional)<textarea rows="2"></textarea></label>';
    item.querySelector('button').addEventListener('click', () => { item.remove(); atualizarExemplares(); alterado = true; });
    el('lista-exemplares').append(item);
    atualizarExemplares();
}
function atualizarOrganizacao() {
    const fisico = valor('destino') === 'estante' && valor('formato') === 'fisico';
    el('exemplares').hidden = !fisico;
    if (fisico && !el('lista-exemplares').children.length) adicionarExemplar();
    el('cancelar').href = `../${valor('destino') || 'lar'}/index.html`;
}


// ========================================
// GERENCIAMENTO DA CAPA
// ========================================

let previewLocal = null;

const campoArquivo = el('arquivo-capa');
const campoUrl = el('capa');
const imagemCapa = el('imagem-capa');

function urlCapa() {
    const capa = campoUrl.value.trim();

    if (!capa) {
        return null;
    }

    const url = new URL(capa);

    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Informe uma URL HTTP ou HTTPS válida.');
    }

    return url.href;
}

function validarArquivo(arquivo) {
    if (!arquivo) {
        return;
    }

    const tiposPermitidos = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    const extensaoValida =
        /\.(jpg|jpeg|png|webp)$/i.test(arquivo.name);

    if (
        !tiposPermitidos.includes(arquivo.type) &&
        !(arquivo.type === '' && extensaoValida)
    ) {
        throw new Error('Selecione uma imagem JPG, PNG ou WebP.');
    }

    if (arquivo.size > 5 * 1024 * 1024) {
        throw new Error('A imagem deve possuir até 5 MB.');
    }

    if (arquivo.size === 0) {
        throw new Error('O arquivo selecionado está vazio.');
    }
}

function atualizarCapa() {
    if (previewLocal) {
        URL.revokeObjectURL(previewLocal);
        previewLocal = null;
    }

    imagemCapa.hidden = true;
    imagemCapa.removeAttribute('src');

    const arquivo = campoArquivo.files[0];

    try {
        if (arquivo) {
            validarArquivo(arquivo);

            previewLocal = URL.createObjectURL(arquivo);

            imagemCapa.src = previewLocal;

            return;
        }

        const url = urlCapa();

        if (url) {
            imagemCapa.src = url;
        }

    } catch (erro) {
        el('mensagem').textContent = erro.message;
    }
}

imagemCapa.loading = 'eager';

imagemCapa.addEventListener('load', () => {
    imagemCapa.hidden = false;

    console.log('Prévia da capa carregada.');
});

imagemCapa.addEventListener('error', () => {
    imagemCapa.hidden = true;

    el('mensagem').textContent =
        'Não foi possível carregar a imagem selecionada.';
});

campoUrl.addEventListener('input', () => {
    if (campoUrl.value.trim()) {
        campoArquivo.value = '';
        campoArquivo.setCustomValidity('');
    }

    el('mensagem').textContent = '';

    atualizarCapa();
});

campoArquivo.addEventListener('change', () => {
    const arquivo = campoArquivo.files[0];

    campoArquivo.setCustomValidity('');
    el('mensagem').textContent = '';

    if (arquivo) {
        campoUrl.value = '';

        console.log('Arquivo selecionado:', {
            nome: arquivo.name,
            tipo: arquivo.type,
            tamanho: arquivo.size
        });

        try {
            validarArquivo(arquivo);

        } catch (erro) {
            campoArquivo.setCustomValidity(erro.message);
            campoArquivo.reportValidity();
            el('mensagem').textContent = erro.message;
        }
    }

    atualizarCapa();
});

async function api(caminho, metodo = 'GET', corpo) {
    const opcoes = { method: metodo, credentials: 'include' };
    if (corpo instanceof FormData) {
    opcoes.body = corpo;

} else if (corpo !== undefined) {
    opcoes.headers = {
        'Content-Type': 'application/json'
    };

    opcoes.body = JSON.stringify(corpo);
}
    let resposta;
    try { resposta = await fetch(API_URL + caminho, opcoes); }
    catch { throw new Error('Não foi possível conectar ao BackEnd. Confira o servidor.'); }
    if (resposta.status === 401) { alterado = false; location.href = '../login/index.html'; throw new Error('Sessão expirada.'); }
    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok) throw new Error(dados?.mensagem || 'Não foi possível concluir a operação.');
    return dados;
}
function montarDados() {
    const nova = valor('tipo-obra') === 'nova';
    if (!valor('titulo') || (nova && !valor('obra-titulo'))) throw new Error('Preencha os títulos obrigatórios.');
    return {
        id_obra: nova ? null : valor('id-obra'),
        obra: nova ? {titulo: valor('obra-titulo'), descricao: opcional('obra-descricao'), ids_autores: ids('autores'), ids_categorias: ids('categorias')} : null,
        titulo: valor('titulo'), id_editora: opcional('editora'), isbn: opcional('isbn'),
        idioma: opcional('idioma'), ano_publicacao: valor('ano') ? Number(valor('ano')) : null,
        edicao: opcional('edicao'), total_paginas: valor('paginas') ? Number(valor('paginas')) : null,
        capa_url: urlCapa(), descricao: opcional('descricao'), google_books_id: null,
        formato: valor('formato'), destino: valor('destino'),
        exemplares: el('exemplares').hidden ? [] : [...el('lista-exemplares').querySelectorAll('textarea')].map(c => ({nota: c.value.trim() || null}))
    };
}
form.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (salvando || !catalogoPronto || el('salvar').disabled) return;
    salvando = true; el('salvar').disabled = true; el('mensagem').textContent = 'Salvando...';
    try {
        let corpo = montarDados();

const arquivo = el('arquivo-capa').files[0];

if (arquivo) {
    validarArquivo(arquivo);

    const formulario = new FormData();

    corpo.capa_url = null;

    formulario.append('dados', JSON.stringify(corpo));
    formulario.append('capa', arquivo);

    console.log('Enviando arquivo:', arquivo.name);

    corpo = formulario;

} else {
    console.log('Cadastro sem arquivo local.');
}

const dados = await api('/api/livros', 'POST', corpo);
        if (!/^\d+$/.test(String(dados?.id_livro)) || String(dados.id_livro) === '0') throw new Error('Resposta inesperada. Confira a Estante ou o Céu antes de tentar novamente.');
        alterado = false;
        location.href = '../livro/index.html?id=' + encodeURIComponent(dados.id_livro);
    } catch (erro) { el('mensagem').textContent = erro.message; }
    finally { salvando = false; el('salvar').disabled = false; }
});
form.addEventListener('input', () => alterado = true);
form.addEventListener('change', () => alterado = true);
window.addEventListener('beforeunload', evento => { if (alterado) { evento.preventDefault(); evento.returnValue = ''; } });
el('tipo-obra').addEventListener('change', atualizarObra);
el('destino').addEventListener('change', atualizarOrganizacao);
el('formato').addEventListener('change', atualizarOrganizacao);
el('recarregar-obras').addEventListener('click', carregarObras);
el('adicionar').addEventListener('click', () => { adicionarExemplar(); alterado = true; });
el('sair').addEventListener('click', async () => {
    if (alterado && !confirm('Descartar o cadastro e sair da conta?')) return;
    el('sair').disabled = true;
    try { await api('/api/auth/logout', 'POST'); alterado = false; location.href = '../login/index.html'; }
    catch (erro) { el('mensagem').textContent = erro.message; }
    finally { el('sair').disabled = false; }
});
const catalogos = {autores: ['autores','autor'], categorias: ['categorias','categoria'], editoras: ['editora','editora']};
let catalogoPronto = false;
async function carregarCatalogo(tipo, selecionar) {
    const campo = el(catalogos[tipo][0]);
    const selecionados = new Set(ids(campo.id));
    if (selecionar) { if (!campo.multiple) selecionados.clear(); selecionados.add(String(selecionar)); }
    const registros = await api('/api/catalogo/' + tipo);
    campo.replaceChildren();
    if (!campo.multiple) campo.add(new Option('Não informada', ''));
    for (const registro of registros) campo.add(new Option(registro.nome, registro.id, false, selecionados.has(String(registro.id))));
    campo.dispatchEvent(new Event('change')); 
}
async function carregarCatalogos() {
    catalogoPronto = false;
    el('salvar').disabled = true;
    el('estado-catalogo').textContent = 'Carregando catálogo...';
    try {
        await Promise.all(Object.keys(catalogos).map(tipo => carregarCatalogo(tipo)));
        catalogoPronto = true;
        el('estado-catalogo').textContent = '';
        el('recarregar-catalogo').hidden = true;
    } catch (erro) {
        el('estado-catalogo').textContent = erro.message;
        el('recarregar-catalogo').hidden = false;
    } finally { el('salvar').disabled = !catalogoPronto; }
}
el('recarregar-catalogo').onclick = carregarCatalogos;
for (const botao of document.querySelectorAll('[data-catalogo]')) {
    botao.onclick = async () => {
        if (!catalogoPronto || salvando) return;
        const tipo = botao.dataset.catalogo;
        const nome = prompt('Informe o nome: ' + catalogos[tipo][1]);
        if (!nome?.trim()) return;
        botao.disabled = true; el('salvar').disabled = true;
        try {
            const registro = await api('/api/catalogo/' + tipo, 'POST', {nome: nome.trim()});
            await carregarCatalogo(tipo, registro.id);
            alterado = true;
            el('estado-catalogo').textContent = registro.nome + ' selecionado no catálogo.';
        } catch (erro) { el('estado-catalogo').textContent = erro.message; }
        finally { botao.disabled = false; el('salvar').disabled = !catalogoPronto; }
    };
}
atualizarObra(); atualizarOrganizacao(); carregarCatalogos();
