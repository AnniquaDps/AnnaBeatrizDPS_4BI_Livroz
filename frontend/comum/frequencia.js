// Componente compartilhado entre Lar e Estatísticas, sem dependências.
(() => {
    const painel = document.getElementById('frequencia-leitura');
    if (!painel) return;
    const filtro = document.getElementById('periodo');
    const graficos = document.getElementById('graficos-leitura');
    const API = 'http://localhost:3000/api/estatisticas';
    let mes = null, hoje = null, consulta = 0;
    const criar = (tag, texto, classe) => {
        const e = document.createElement(tag);
        if (texto != null) e.textContent = texto;
        if (classe) e.className = classe;
        return e;
    };
    const numero = n => Number(n).toLocaleString('pt-BR');
    const tempo = s => {
        s = Math.floor(Number(s) || 0);
        return `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}min ${s % 60}s`;
    };
    function deslocar(valor, delta) {
        const d = new Date(valor + '-01T00:00:00Z');
        d.setUTCMonth(d.getUTCMonth() + delta);
        return d.toISOString().slice(0, 7);
    }
    function calendario(dados) {
        painel.replaceChildren();
        painel.append(criar('h2', 'Calendário de leitura'));
        const controles = criar('div', null, 'cal-controles');
        const anterior = criar('button', '‹ Mês anterior');
        const proximo = criar('button', 'Próximo mês ›');
        anterior.type = proximo.type = 'button';
        anterior.disabled = mes === '1000-01';
        proximo.disabled = mes >= hoje.slice(0,7);
        anterior.onclick = () => { mes = deslocar(mes,-1); carregar(); };
        proximo.onclick = () => { mes = deslocar(mes,1); carregar(); };
        const nome = new Date(mes+'-01T00:00:00Z').toLocaleDateString('pt-BR', {month:'long',year:'numeric',timeZone:'UTC'});
        controles.append(anterior, criar('strong', nome), proximo);
        painel.append(controles);
        const grade = criar('div', null, 'cal-grade');
        for (const dia of ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']) grade.append(criar('span',dia));
        const primeiro = new Date(mes+'-01T00:00:00Z');
        const vazios = (primeiro.getUTCDay()+6)%7;
        for(let i=0;i<vazios;i++) grade.append(criar('span'));
        const total = new Date(new Date(deslocar(mes,1)+'-01T00:00:00Z').getTime()-86400000).getUTCDate();
        const mapa = new Map(dados.calendario.map(r=>[r.data,r]));
        const detalhe = criar('p','Selecione um dia para consultar os registros.','cal-detalhe');
        detalhe.setAttribute('aria-live','polite');
        for(let i=1;i<=total;i++) {
            const data = mes+'-'+String(i).padStart(2,'0');
            const r = mapa.get(data) || {paginas:0,segundos:0};
            const ativo = Number(r.paginas)>0 || Number(r.segundos)>0;
            const b = criar('button',i,'cal-dia'+(ativo?' ativo':'')+(data===hoje?' hoje':''));
            b.type='button'; b.disabled=data>hoje;
            b.setAttribute('aria-label',`${data.split('-').reverse().join('/')}: ${numero(r.paginas)} páginas, ${tempo(r.segundos)}`);
            b.setAttribute('aria-pressed','false');
            if(data===hoje) b.setAttribute('aria-current','date');
            b.onclick=()=>{
                grade.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));
                b.setAttribute('aria-pressed','true');
                detalhe.textContent=`${data.split('-').reverse().join('/')}: ${numero(r.paginas)} páginas · ${tempo(r.segundos)}`;
            };
            grade.append(b);
        }
        painel.append(grade,criar('p','Azul-lilás: dia de leitura. Contorno destacado: hoje.','cal-legenda'),detalhe);
        const paginas=dados.calendario.reduce((s,r)=>s+Number(r.paginas),0);
        const segundos=dados.calendario.reduce((s,r)=>s+Number(r.segundos),0);
        const dias=dados.calendario.filter(r=>Number(r.paginas)>0||Number(r.segundos)>0).length;
        painel.append(criar('p',`Resumo do mês: ${numero(paginas)} páginas · ${tempo(segundos)} · ${dias} dias de leitura.`,'cal-resumo'));
        if(!graficos) {
            const link=criar('a','Ver estatísticas completas →');
            link.href='../estatisticas/index.html'; painel.append(link);
        }
    }
    function grafico(titulo, serie, campo) {
        const bloco=criar('section'); bloco.append(criar('h3',titulo));
        const lista=criar('div',null,'grafico-lista'+(campo==='segundos'?' grafico-tempo':''));
        const max=Math.max(0,...serie.map(r=>Number(r[campo])));
        if(!max) bloco.append(criar('p','Nenhum registro neste período.'));
        for(const r of serie) {
            const valor=Number(r[campo]);
            const linha=criar('div',null,'grafico-linha');
            const chave=r.chave.length===10?r.chave.slice(8)+'/'+r.chave.slice(5,7):r.chave.length===7?r.chave.slice(5)+'/'+r.chave.slice(0,4):r.chave;
            const trilho=criar('div',null,'grafico-trilho');
            const barra=criar('div',null,'grafico-barra');
            barra.style.width=(max?valor/max*100:0)+'%'; trilho.append(barra);
            trilho.setAttribute('aria-hidden','true');
            linha.append(criar('span',chave),trilho,criar('span',campo==='segundos'?tempo(valor):numero(valor)));
            lista.append(linha);
        }
        bloco.append(lista); return bloco;
    }
    async function carregar() {
        const atual=++consulta;
        painel.setAttribute('aria-busy','true');
        painel.replaceChildren(criar('p','Carregando calendário...'));
        if(graficos) graficos.replaceChildren(criar('p','Carregando gráficos...'));
        try {
            const params=new URLSearchParams({periodo:filtro?.value||'mes'});
            if(mes) params.set('mes',mes);
            const resposta=await fetch(`${API}/evolucao?${params}`,{credentials:'include',cache:'no-store'});
            if(atual!==consulta) return;
            if(resposta.status===401) { location.href='../login/index.html'; return; }
            if(!resposta.headers.get('content-type')?.includes('application/json')) throw new Error(`Resposta inesperada da API (HTTP ${resposta.status}). Confira a rota /evolucao e reinicie o BackEnd.`);
            const dados=await resposta.json();
            if(atual!==consulta) return;
            if(!resposta.ok) throw new Error(dados.mensagem||'Não foi possível consultar a frequência.');
            mes=dados.mes; hoje=dados.hoje;
            calendario(dados);
            if(graficos) graficos.replaceChildren(criar('h2','Evolução da leitura'),grafico('Páginas lidas',dados.serie,'paginas'),grafico('Tempo de leitura',dados.serie,'segundos'));
        } catch(e) {
            if(atual!==consulta) return;
            const tentar=criar('button','Tentar novamente'); tentar.type='button'; tentar.onclick=carregar;
            painel.replaceChildren(criar('p',e.message),tentar);
            if(graficos) graficos.replaceChildren();
        } finally { if(atual===consulta) painel.setAttribute('aria-busy','false'); }
    }
    filtro?.addEventListener('change',carregar);
    document.getElementById('atualizar')?.addEventListener('click',carregar);
    carregar();
})();
