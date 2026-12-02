// Componente independente: não altera os demais scripts do Lar.
(() => {
    const painel=document.getElementById('resumo-objetivos');
    if(!painel)return;
    function texto(tag,t,p=painel){const e=document.createElement(tag);e.textContent=t;p.append(e);return e;}
    async function carregar(){
        painel.replaceChildren();texto('h2','Seus objetivos');
        try{
            const r=await fetch('http://localhost:3000/api/objetivos',{credentials:'include',cache:'no-store'});
            if(r.status===401)return;
            const d=await r.json().catch(()=>null);
            if(!r.ok||!d)throw new Error(d?.mensagem||'Não foi possível consultar os objetivos.');
            const ativos=d.objetivos.filter(o=>!o.arquivado_em).flatMap(o=>o.ciclos.filter(k=>!k.encerrado_em&&k.inicio<=d.hoje).map(k=>({o,k})));
            if(!ativos.length)texto('p','Nenhum objetivo ativo.');
            for(const {o,k} of ativos.slice(0,3)){
                const a=document.createElement('article');painel.append(a);texto('h3',o.nome,a);texto('p',`${k.realizado} / ${k.meta} ${o.tipo==='livros'?'livros':'páginas'}`,a);
                const p=document.createElement('progress');p.max=k.meta;p.value=Math.min(k.realizado,k.meta);p.setAttribute('aria-label','Progresso de '+o.nome);a.append(p);
                if(k.realizado>=k.meta)texto('p','Meta alcançada!',a);
            }
            if(ativos.length>3)texto('p',`Mais ${ativos.length-3} objetivos em andamento.`);
        }catch(e){texto('p',e.message);const b=texto('button','Tentar novamente');b.type='button';b.onclick=carregar;}
        const a=texto('a','Consultar objetivos');a.href='../objetivos/index.html';
    }
    carregar();
})();
