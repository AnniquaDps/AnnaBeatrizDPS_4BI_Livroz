// Resumo compacto de empréstimos no Lar.
(() => {
    const painel = document.getElementById('resumo-emprestimos');
    if (!painel) return;
    async function carregar() {
        const mensagem = painel.querySelector('[role=status]');
        try {
            const resposta = await fetch('http://localhost:3000/api/emprestimos', { credentials: 'include', cache: 'no-store' });
            if (resposta.status === 401) { location.href = '../login/index.html'; return; }
            if (!resposta.ok) throw Error('Falha na consulta.');
            const dados = await resposta.json();
            const abertos = dados.filter(e => e.estado === 'em_aberto');
            painel.querySelector('#emprestimos-abertos').textContent = abertos.length;
            painel.querySelector('#emprestimos-atrasados').textContent = abertos.filter(e => e.atrasado).length;
            mensagem.textContent = '';
        } catch (erro) {
            painel.querySelector('#emprestimos-abertos').textContent = '—';
            painel.querySelector('#emprestimos-atrasados').textContent = '—';
            mensagem.textContent = 'Não foi possível consultar os empréstimos.';
        }
    }
    carregar();
    window.addEventListener('pageshow', e => { if (e.persisted) carregar(); });
})();
