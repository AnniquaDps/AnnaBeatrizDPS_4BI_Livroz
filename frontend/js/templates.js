// ==================================================
// CARREGAMENTO DOS FORMULÁRIOS
// ==================================================

const endereco = new URL(
    '../components/formularios.html',
    import.meta.url
);

const resposta = await fetch(endereco);

if (!resposta.ok) {
    throw new Error(
        'Não foi possível carregar os formulários.'
    );
}

// Converte o conteúdo recebido em um documento HTML

const documento = new DOMParser().parseFromString(
    await resposta.text(),
    'text/html'
);

// ==================================================
// UTILIZAÇÃO DOS FORMULÁRIOS
// ==================================================

export function cloneTemplate(id) {

    // Localiza o formulário solicitado

    const template = documento.getElementById(id);

    // Verifica se o formulário existe

    if (!template) {
        throw new Error('Template inexistente: ' + id);
    }

    // Cria uma cópia do formulário

    return template.content.firstElementChild.cloneNode(true);
}