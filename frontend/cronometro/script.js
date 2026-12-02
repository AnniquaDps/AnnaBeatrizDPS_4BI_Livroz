
const API = 'http://localhost:3000/api/livros';

const el = id => document.getElementById(id);

const params = new URLSearchParams(location.search);

let id = params.get('id');
let leitura = params.get('leitura');

let sessao = null;
let livro = null;
let ciclo = null;

let ocupado = false;
let alterado = false;

let base = 0;
let instante = 0;


// COMUNICAÇÃO COM A API

async function api(
    path,
    method = 'GET',
    dados,
    manterEnvio = false
) {
    const resposta = await fetch(API + path, {
        method,
        credentials: 'include',
        cache: 'no-store',
        keepalive: manterEnvio,

        ...(dados === undefined
            ? {}
            : {
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            })
    });

    if (resposta.status === 401) {
        location.href = '../login/index.html';

        throw new Error('Sessão expirada.');
    }

    const json = await resposta.json().catch(() => null);

    if (!resposta.ok) {
        throw new Error(
            json?.mensagem || 'Erro ' + resposta.status
        );
    }

    return json;
}


// FORMATAÇÃO DO TEMPO

function tempo(segundos) {
    const s = Math.max(
        0,
        Math.floor(Number(segundos) || 0)
    );

    return [
        Math.floor(s / 3600),
        Math.floor(s / 60) % 60,
        s % 60
    ]
        .map(n => String(n).padStart(2, '0'))
        .join(':');
}


// CÁLCULO DO TEMPO ATIVO

function segundos() {
    return base + (
        sessao?.estado === 'ativa'
            ? Math.floor(
                (performance.now() - instante) / 1000
            )
            : 0
    );
}


// ATUALIZAÇÃO DO CRONÔMETRO

function atualizarRelogio() {
    el('relogio').textContent = tempo(segundos());

    el('aviso').hidden =
        sessao?.estado !== 'ativa' ||
        segundos() < 7200;
}

setInterval(atualizarRelogio, 250);


// CRIAÇÃO DE BOTÕES

function botao(t, fn) {
    const b = document.createElement('button');

    b.type = 'button';
    b.textContent = t;
    b.onclick = fn;

    el('acoes').append(b);
}


// CRIAÇÃO DE ELEMENTOS DE TEXTO

function texto(tag, t, pai) {
    const e = document.createElement(tag);

    e.textContent = t;

    pai.append(e);

    return e;
}


// LIMITE DE PÁGINAS

function limite(campo, total) {
    if (total == null) {
        campo.removeAttribute('max');
    } else {
        campo.max = total;
    }
}


// CARREGAMENTO DA SESSÃO

async function carregar(recuperar = false) {

    sessao = await api('/sessoes/aberta');


    // RECUPERAÇÃO DE SESSÃO
    // Caso a saída anterior não tenha conseguido
    // pausar a sessão, pausa ao retornar.

    if (recuperar && sessao?.estado === 'ativa') {
        await pausarAoSair();

        sessao = await api('/sessoes/aberta');
    }


    // PRIORIZAR A SESSÃO ABERTA

    if (sessao) {
        id = String(sessao.id_livro);
        leitura = String(sessao.id_leitura);
    }


    // VERIFICAR LIVRO E LEITURA

    if (!id || !leitura) {
        el('controle').hidden = true;

        el('mensagem').textContent =
            'Abra uma leitura em andamento pela ficha do livro.';

        return;
    }


    // LINK PARA VOLTAR À FICHA

    el('voltar').href =
        '../livro/index.html?id=' +
        encodeURIComponent(id);


    // BUSCAR INFORMAÇÕES DO LIVRO

    livro = await api(
        '/' + encodeURIComponent(id)
    );


    // LOCALIZAR CICLO DE LEITURA

    ciclo = livro.leituras.find(
        r => String(r.id_leitura) === leitura
    );

    if (!ciclo) {
        throw new Error('Ciclo não encontrado.');
    }


    // EXIBIR INFORMAÇÕES

    el('controle').hidden = false;

    el('titulo').textContent =
        livro.titulo + ' · Leitura ' + ciclo.numero;

    const estados = {
        ativa: 'Sessão ativa',
        pausada: 'Sessão pausada',
        finalizando: 'Aguardando confirmação'
    };

    el('estado').textContent = sessao
        ? estados[sessao.estado]
        : 'Nenhuma sessão aberta';


    // SINCRONIZAR TEMPO COM O BACKEND

    base = Number(sessao?.segundos || 0);

    instante = performance.now();

    atualizarRelogio();


    // FORMULÁRIO DE INÍCIO

    el('inicio').hidden =
        !!sessao ||
        ciclo.status !== 'em_andamento' ||
        !!livro.arquivado_em ||
        livro.destino !== 'estante';

    el('pagina-inicial').value =
        ciclo.maior_pagina;

    limite(
        el('pagina-inicial'),
        livro.total_paginas
    );


    // LIMPAR BOTÕES ANTERIORES

    el('acoes').replaceChildren();


    // FORMULÁRIO DE FINALIZAÇÃO

    el('fim').hidden =
        sessao?.estado !== 'finalizando';


    // BOTÃO PAUSAR

    if (sessao?.estado === 'ativa') {
        botao(
            'Pausar sessão',
            () => acao('pausar')
        );
    }


    // BOTÃO RETOMAR

    if (sessao?.estado === 'pausada') {
        botao(
            'Retomar sessão',
            () => acao('retomar')
        );
    }


    // BOTÃO ENCERRAR

    if (
        ['ativa', 'pausada'].includes(sessao?.estado)
    ) {
        botao(
            'Encerrar cronômetro',
            () => acao('encerrar')
        );
    }


    // RECUPERAÇÃO DO RASCUNHO

    if (sessao?.estado === 'finalizando') {
        el('pagina-final').value =
            sessao.rascunho?.pagina_final ??
            sessao.pagina_inicial;

        el('nota').value =
            sessao.rascunho?.nota ?? '';

        limite(
            el('pagina-final'),
            livro.total_paginas
        );
    }

    alterado = false;


    // BUSCAR HISTÓRICO DE SESSÕES

    const historico = await api(
        '/' +
        encodeURIComponent(id) +
        '/leituras/' +
        encodeURIComponent(leitura) +
        '/sessoes'
    );

    const h = el('historico');

    h.replaceChildren();

    if (!historico.length) {
        texto(
            'p',
            'Nenhuma sessão finalizada.',
            h
        );
    }


    // VARIÁVEIS PARA O CÁLCULO DO RITMO

    let paginas = 0;
    let duracao = 0;


    // EXIBIR SESSÕES FINALIZADAS

    for (const s of historico) {
        const a = document.createElement('article');

        h.append(a);


        // DATA DA SESSÃO

        texto(
            'h3',

            new Date(s.inicio)
                .toLocaleString('pt-BR'),

            a
        );


        // TEMPO E PÁGINAS

        texto(
            'p',

            tempo(s.duracao_segundos) +
            ' · Páginas ' +
            s.pagina_inicial +
            ' → ' +
            s.pagina_final,

            a
        );


        // ELEGIBILIDADE PARA O RITMO

        texto(
            'p',

            s.elegivel_ritmo
                ? 'Incluída no cálculo do ritmo'
                : 'Não incluída no cálculo do ritmo',

            a
        );


        // ANOTAÇÕES DA SESSÃO

        if (s.nota) {
            const d = document.createElement('details');

            a.append(d);

            texto(
                'summary',
                'Anotação',
                d
            );

            texto(
                'p',
                s.nota,
                d
            );
        }


        // CONTABILIZAR SESSÕES ELEGÍVEIS

        if (s.elegivel_ritmo) {
            paginas +=
                s.pagina_final - s.pagina_inicial;

            duracao += Number(s.duracao_segundos);
        }
    }


    // RITMO MÉDIO E TEMPO RESTANTE

    el('ritmo').textContent = paginas && duracao

        ? 'Ritmo médio: ' +
            (paginas * 3600 / duracao).toFixed(1) +
            ' páginas/hora' +

            (
                livro.total_paginas &&
                ciclo.status !== 'concluida'

                    ? ' · Tempo restante estimado: ' +

                        tempo(
                            (
                                livro.total_paginas -
                                ciclo.maior_pagina
                            ) * duracao / paginas
                        )

                    : ''
            )

        : 'Ritmo: ainda não há sessões elegíveis.';
}


// EXECUÇÃO SEGURA DAS OPERAÇÕES

async function executar(fn) {
    if (ocupado) return;

    ocupado = true;

    document.querySelectorAll('button')
        .forEach(b => b.disabled = true);

    try {
        const r = await fn();

        await carregar();

        el('mensagem').textContent =
            r?.mensagem || '';

    } catch (e) {
        el('mensagem').textContent = e.message;

    } finally {
        ocupado = false;

        document.querySelectorAll('button')
            .forEach(b => b.disabled = false);
    }
}


// AÇÕES DA SESSÃO

function acao(acao, extra = {}) {
    return executar(() => api(
        '/sessoes/' +
        encodeURIComponent(sessao.id_sessao),

        'PATCH',

        {
            acao,
            ...extra
        }
    ));
}


// INICIAR SESSÃO

el('inicio').onsubmit = e => {
    e.preventDefault();

    executar(() => api(
        '/' +
        encodeURIComponent(id) +
        '/leituras/' +
        encodeURIComponent(leitura) +
        '/sessoes',

        'POST',

        {
            pagina_inicial:
                el('pagina-inicial').valueAsNumber
        }
    ));
};


// DADOS DA FINALIZAÇÃO

function dadosFim() {
    return {
        pagina_final:
            el('pagina-final').valueAsNumber,

        nota:
            el('nota').value,

        versao:
            sessao.versao
    };
}


// DETECTAR ALTERAÇÕES NO FORMULÁRIO

el('fim').oninput = () => {
    alterado = true;
};


// SALVAR RASCUNHO

el('salvar').onclick = () => {
    if (el('fim').reportValidity()) {
        acao(
            'rascunho',
            dadosFim()
        );
    }
};


// CONFIRMAR FINALIZAÇÃO

el('fim').onsubmit = e => {
    e.preventDefault();

    acao(
        'finalizar',
        dadosFim()
    );
};


// ========================================
// PAUSA AUTOMÁTICA AO SAIR DA PÁGINA
// ========================================

let pausaSaida = null;


// PAUSAR A SESSÃO ANTES DE SAIR

function pausarAoSair() {

    // Evita enviar duas solicitações de pausa.

    if (pausaSaida) {
        return pausaSaida;
    }


    // Não altera sessões que já estão pausadas
    // ou aguardando finalização.

    if (sessao?.estado !== 'ativa') {
        return Promise.resolve();
    }

    const atual = sessao;


    // Solicita a pausa ao BackEnd.
    // keepalive permite tentar manter o envio
    // mesmo durante a saída da página.

    pausaSaida = api(
        '/sessoes/' +
        encodeURIComponent(atual.id_sessao),

        'PATCH',

        {
            acao: 'pausar'
        },

        true
    )

        .then(() => {

            if (sessao === atual) {

                // Preservar o tempo acumulado.

                base = segundos();


                // Atualizar o estado local.

                sessao.estado = 'pausada';

                atualizarRelogio();
            }
        })

        .finally(() => {
            pausaSaida = null;
        });

    return pausaSaida;
}


// NAVEGAÇÃO PELOS LINKS DO CABEÇALHO

for (
    const link of document.querySelectorAll('header a[href], .sidebar nav a[href]')
) {
    link.addEventListener('click', async e => {

        // Preservar ações como abrir em outra aba.

        if (
            e.ctrlKey ||
            e.metaKey ||
            e.shiftKey ||
            e.altKey ||
            e.button !== 0
        ) {
            return;
        }


        // Evitar navegação durante outra operação.

        if (ocupado || pausaSaida) {
            e.preventDefault();
            return;
        }


        // Se não estiver ativa, permite sair normalmente.

        if (sessao?.estado !== 'ativa') {
            return;
        }


        // Impedir a saída imediata.

        e.preventDefault();

        ocupado = true;

        try {

            // Aguarda a confirmação da pausa.

            await pausarAoSair();


            // Somente depois navega para outra página.

            location.href = link.href;

        } catch (erro) {

            el('mensagem').textContent =
                'Não foi possível pausar antes de sair: ' +
                erro.message;

        } finally {
            ocupado = false;
        }
    });
}


// FECHAR, ATUALIZAR OU VOLTAR PELO NAVEGADOR

window.addEventListener('pagehide', () => {

    pausarAoSair().catch(() => {});

});


// RECUPERAR A PÁGINA PELO CACHE DO NAVEGADOR

window.addEventListener('pageshow', e => {

    if (e.persisted) {

        Promise.resolve(pausaSaida)

            .catch(() => {})

            .then(() => carregar(true))

            .catch(erro => {
                el('mensagem').textContent =
                    erro.message;
            });
    }
});


// AVISO DE ALTERAÇÕES NÃO SALVAS

window.addEventListener('beforeunload', e => {

    if (alterado) {
        e.preventDefault();

        e.returnValue = '';
    }
});


// INICIALIZAÇÃO

carregar(true).catch(e => {
    el('mensagem').textContent = e.message;
});

// Saída da conta: pausa a sessão antes de encerrar a autenticação.
el('sair').addEventListener('click', async () => {
    if (ocupado || !confirm('Sair da conta?')) return;
    ocupado = true;
    try {
        await pausarAoSair();
        const r = await fetch('http://localhost:3000/api/auth/logout', {method:'POST', credentials:'include'});
        if (!r.ok) throw new Error('Não foi possível sair da conta.');
        location.href = '../login/index.html';
    } catch (e) { el('mensagem').textContent = e.message; }
    finally { ocupado = false; }
});
