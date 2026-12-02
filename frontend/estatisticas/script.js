const API = 'http://localhost:3000/api';
const el = id => document.getElementById(id);
const campos = ['livros_concluidos', 'leituras_concluidas', 'releituras_concluidas',
    'paginas_lidas', 'segundos_leitura', 'sessoes', 'dias_leitura',
    'sequencia_atual', 'sequencia_maxima'];
let consultaAtual = 0;

function formatarData(data) {
    return data.split('-').reverse().join('/');
}

function formatarTempo(segundos) {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor(segundos / 60) % 60;
    return `${horas}h ${String(minutos).padStart(2, '0')}min ${String(segundos % 60).padStart(2, '0')}s`;
}

async function carregar() {
    // Evita que uma resposta antiga substitua o filtro mais recente.
    const consulta = ++consultaAtual;
    const periodo = el('periodo').value;
    el('mensagem').textContent = 'Carregando estatísticas...';
    el('intervalo').textContent = '';
    el('indicadores').setAttribute('aria-busy', 'true');
    el('sequencias').setAttribute('aria-busy', 'true');
    campos.forEach(campo => el(campo).textContent = '—');

    try {
        const resposta = await fetch(`${API}/estatisticas/resumo?periodo=${encodeURIComponent(periodo)}`, {
            credentials: 'include', cache: 'no-store'
        });
        if (consulta !== consultaAtual) return;
        if (resposta.status === 401) {
            location.href = '../login/index.html';
            return;
        }
        const dados = await resposta.json();
        if (consulta !== consultaAtual) return;
        if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar as estatísticas.');

        for (const campo of campos) {
            el(campo).textContent = campo === 'segundos_leitura'
                ? formatarTempo(dados[campo])
                : Number(dados[campo]).toLocaleString('pt-BR');
        }
        el('intervalo').textContent = dados.inicio
            ? `${formatarData(dados.inicio)} a ${formatarData(dados.fim)}`
            : 'Todo o histórico registrado';
        el('mensagem').textContent = 'Estatísticas atualizadas.';
    } catch (erro) {
        if (consulta === consultaAtual) el('mensagem').textContent = erro.message;
    } finally {
        if (consulta === consultaAtual) {
            el('indicadores').setAttribute('aria-busy', 'false');
            el('sequencias').setAttribute('aria-busy', 'false');
        }
    }
}

el('periodo').addEventListener('change', carregar);
el('atualizar').addEventListener('click', carregar);
el('sair').addEventListener('click', async () => {
    el('sair').disabled = true;
    try {
        const resposta = await fetch(`${API}/auth/logout`, { method:'POST', credentials:'include' });
        if (!resposta.ok && resposta.status !== 401) throw new Error('Não foi possível sair.');
        location.href = '../login/index.html';
    } catch (erro) {
        el('mensagem').textContent = erro.message;
        el('sair').disabled = false;
    }
});
carregar();
