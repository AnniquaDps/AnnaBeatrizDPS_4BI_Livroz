// Componente independente: preserva os indicadores e o calendário anteriores.
(() => {
    const painel = document.getElementById('preferencias-literarias');
    const lar = document.getElementById('resumo-literario');
    if (!painel && !lar) return;
    const filtro = document.getElementById('periodo');
    const API = 'http://localhost:3000/api/estatisticas';
    let consulta = 0;

    function criar(tag, texto, classe) {
        const e = document.createElement(tag);
        if (texto != null) e.textContent = texto;
        if (classe) e.className = classe;
        return e;
    }
    const numero = n => Number(n).toLocaleString('pt-BR');
    const decimal = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

    // Barras apenas ilustram os números, que também aparecem como texto.
    function barras(titulo, itens, maximo, sufixo) {
        const bloco = criar('div', null, 'pref-bloco');
        bloco.append(criar('h3', titulo));
        if (!itens.some(r => r.valor > 0)) {
            bloco.append(criar('p', 'Nenhum registro neste período.'));
            return bloco;
        }
        const lista = criar('div', null, 'pref-lista');
        for (const item of itens) {
            const linha = criar('div', null, 'pref-linha');
            const rotulo = criar('div', null, 'pref-rotulo');
            rotulo.append(criar('span', item.nome), criar('strong', `${numero(item.valor)} ${sufixo || ''}`.trim()));
            const trilho = criar('div', null, 'pref-trilho');
            const barra = criar('div', null, 'pref-barra');
            barra.style.width = `${maximo ? Math.min(100, item.valor / maximo * 100) : 0}%`;
            trilho.setAttribute('aria-hidden', 'true');
            trilho.append(barra);
            linha.append(rotulo, trilho);
            lista.append(linha);
        }
        bloco.append(lista);
        return bloco;
    }

    function ranking(titulo, dados, sem, nomeSem) {
        const itens = dados.map(r => ({ nome: r.nome, valor: Number(r.livros) }));
        const bloco = barras(titulo, itens, Math.max(0, ...itens.map(r => r.valor)), '');
        bloco.append(criar('p', `${numero(sem)} ${nomeSem}.`, 'pref-observacao'));
        return bloco;
    }

    function renderizar(dados) {
        const grade = criar('div', null, 'pref-grade');
        grade.append(
            ranking('Autores mais lidos', dados.autores, dados.sem_autor, 'livro(s) sem autor cadastrado'),
            ranking('Categorias mais lidas', dados.categorias, dados.sem_categoria, 'livro(s) sem categoria cadastrada')
        );
        const total = dados.livros_concluidos;
        const formatos = barras('Formatos de leitura', [
            { nome: 'Físico', valor: dados.fisicos }, { nome: 'Virtual', valor: dados.virtuais }
        ], total, '');
        if (total) {
            formatos.append(criar('p', `${decimal(dados.fisicos * 100 / total)}% físicos · ${decimal(dados.virtuais * 100 / total)}% virtuais`));
        }
        const notas = dados.notas.map(r => ({ nome: `${decimal(r.nota)} ★`, valor: Number(r.quantidade) }));
        const avaliacoes = barras('Distribuição das avaliações', notas, Math.max(0, ...notas.map(r => r.valor)), '');
        avaliacoes.append(criar('p', dados.media_avaliacoes === null ? 'Média: ainda sem avaliações.' : `Média: ${decimal(dados.media_avaliacoes)} de 5 estrelas.`));
        avaliacoes.append(criar('p', `${numero(dados.avaliadas)} ciclo(s) avaliado(s) · ${numero(dados.sem_avaliacao)} sem avaliação.`, 'pref-observacao'));
        grade.append(formatos, avaliacoes);
        painel.replaceChildren(criar('h2', 'Preferências literárias'),
            criar('p', 'Edições únicas concluídas no período; avaliações por ciclo. Um livro pode pertencer a mais de um autor ou categoria.'), grade);
    }

    function renderizarLar(dados) {
        const grade = criar('div', null, 'pref-grade');
        for (const [titulo, valor] of [
            ['Livros concluídos neste mês', dados.livros_concluidos],
            ['Sequência atual (dias)', dados.sequencia_atual],
            ['Maior sequência (dias)', dados.sequencia_maxima]
        ]) {
            const bloco = criar('div', null, 'pref-bloco');
            bloco.append(criar('h3', titulo), criar('strong', numero(valor), 'pref-numero'));
            grade.append(bloco);
        }
        const link = criar('a', 'Consultar estatísticas completas →');
        link.href = '../estatisticas/index.html';
        lar.replaceChildren(criar('h2', 'Suas conquistas de leitura'), grade, link);
    }

    async function carregar() {
        const atual = ++consulta;
        const alvo = painel || lar;
        alvo.setAttribute('aria-busy', 'true');
        alvo.replaceChildren(criar('p', 'Carregando indicadores...'));
        try {
            const rota = painel ? 'preferencias' : 'resumo';
            const periodo = painel ? (filtro?.value || 'todos') : 'mes';
            const resposta = await fetch(`${API}/${rota}?periodo=${encodeURIComponent(periodo)}`, {
                credentials: 'include', cache: 'no-store'
            });
            if (atual !== consulta) return;
            if (resposta.status === 401) { location.href = '../login/index.html'; return; }
            if (!resposta.headers.get('content-type')?.includes('application/json')) {
                throw new Error(`Resposta inesperada da API (HTTP ${resposta.status}). Confira a rota /${rota} e o BackEnd.`);
            }
            const dados = await resposta.json();
            if (atual !== consulta) return;
            if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar os indicadores.');
            if (painel) renderizar(dados); else renderizarLar(dados);
        } catch (erro) {
            if (atual !== consulta) return;
            const tentar = criar('button', 'Tentar novamente');
            tentar.type = 'button';
            tentar.onclick = carregar;
            const mensagem = erro instanceof TypeError ? 'Não foi possível conectar à API. Confira se o BackEnd está ligado.' : erro.message;
            alvo.replaceChildren(criar('p', mensagem), tentar);
        } finally {
            if (atual === consulta) alvo.setAttribute('aria-busy', 'false');
        }
    }
    filtro?.addEventListener('change', carregar);
    document.getElementById('atualizar')?.addEventListener('click', carregar);
    carregar();
})();
