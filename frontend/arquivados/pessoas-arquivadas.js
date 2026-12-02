// Consulta e restauração de pessoas sem interferir na lista de livros.
(() => {
    const painel = document.getElementById('pessoas-arquivadas');
    if (!painel) return;
    const lista = painel.querySelector('#lista-pessoas-arquivadas');
    const mensagem = painel.querySelector('[role=status]');
    const modal = document.getElementById('modal-restaurar-pessoa');
    const confirmar = modal.querySelector('button[type=submit]');
    let selecionada = null;
    let ocupado = false;
    async function api(caminho, dados) {
        const resposta = await fetch('http://localhost:3000/api/emprestimos' + caminho, {
            credentials: 'include', cache: 'no-store',
            ...(dados ? { method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify(dados) } : {})
        });
        if (resposta.status === 401) { location.href = '../login/index.html'; throw Error('Sessão expirada.'); }
        const json = await resposta.json();
        if (!resposta.ok) throw Error(json.mensagem || 'Falha na operação.');
        return json;
    }
    function texto(tag, valor, pai) {
        const e = document.createElement(tag); e.textContent = valor; pai.append(e); return e;
    }
    async function carregar() {
        mensagem.textContent = 'Carregando pessoas...';
        try {
            const pessoas = (await api('/pessoas')).filter(p => p.arquivado_em);
            lista.replaceChildren();
            for (const p of pessoas) {
                const item = document.createElement('article'); lista.append(item);
                texto('h3', p.nome, item);
                texto('p', 'Contato: ' + (p.contato || 'Não informado'), item);
                texto('p', 'Arquivada em: ' + new Date(p.arquivado_em).toLocaleDateString('pt-BR'), item);
                const historico = texto('a', 'Consultar histórico', item);
                historico.href = '../emprestimos/index.html?pessoa=' + encodeURIComponent(p.id_pessoa) + '&aba=historico';
                const b = texto('button', 'Restaurar pessoa', item); b.type = 'button';
                b.onclick = () => {
                    selecionada = p;
                    modal.querySelector('p').textContent = 'Restaurar ' + p.nome + ' para novos empréstimos?';
                    modal.querySelector('[role=alert]').textContent = '';
                    modal.showModal();
                };
            }
            mensagem.textContent = pessoas.length ? '' : 'Nenhuma pessoa arquivada.';
        } catch (erro) { mensagem.textContent = erro.message; }
    }
    modal.querySelector('button[type=button]').onclick = () => { if (!ocupado) modal.close(); };
    modal.addEventListener('cancel', e => { if (ocupado) e.preventDefault(); });
    modal.querySelector('form').onsubmit = async e => {
        e.preventDefault(); if (ocupado || !selecionada) return;
        ocupado = true; confirmar.disabled = true;
        try {
            await api('/pessoas/' + encodeURIComponent(selecionada.id_pessoa), {acao:'restaurar'});
            modal.close(); await carregar();
        } catch (erro) { modal.querySelector('[role=alert]').textContent = erro.message; }
        finally { ocupado = false; confirmar.disabled = false; }
    };
    carregar();
    window.addEventListener('pageshow', e => { if (e.persisted) carregar(); });
})();
