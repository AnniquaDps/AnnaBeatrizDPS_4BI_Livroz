const API_URL = 'http://localhost:3000';
const el = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const id = params.get('id');
const rota = '/api/livros/' + encodeURIComponent(id || '');
let livro, ocupado = false, acaoInicial = params.get('acao');
const modal = el('modal');
let executar, alterado = false;
const texto = v => v == null || v === '' ? 'Não informado' : String(v);
const nomes = v => Array.isArray(v) && v.length ? v.join(', ') : 'Não informado';
const data = v => v ? new Date(v.length === 10 ? v + 'T12:00:00' : v).toLocaleDateString('pt-BR') : 'Não informado';
const status = {fisico:'Físico',virtual:'Virtual',estante:'Estante',ceu:'Céu',disponivel:'Disponível',emprestado:'Emprestado',baixado:'Baixado',em_andamento:'Em andamento',pausada:'Pausada',concluida:'Concluída',doacao:'Doação',venda:'Venda',perda:'Perda',dano:'Dano',outro:'Outro'};
async function api(path, method='GET', body) {
    const r = await fetch(API_URL + path, {method, credentials:'include', ...(body instanceof FormData ? {body} : body === undefined ? {} : {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    const json = await r.json().catch(()=>null);
    if (r.status === 401) {location.href='../login/index.html'; throw new Error('Sessão expirada.');}
    if (!r.ok) throw new Error(json?.mensagem || `Não foi possível concluir a operação (${r.status}).`);
    return json;
}
function criar(tag, conteudo, classe) {const n=document.createElement(tag); if(conteudo!=null)n.textContent=conteudo; if(classe)n.className=classe; return n;}
function botao(pai, titulo, fn, classe='secundario') {const b=criar('button',titulo,classe);b.type='button';b.addEventListener('click',fn);pai.append(b);return b;}
function campo(nome, rotulo, valor='', tipo='text', obrigatorio=false, opcoes=null) {
    const label=criar('label',rotulo);const input=criar(opcoes?'select':tipo==='textarea'?'textarea':'input');input.name=nome;
    if(opcoes) for(const [v,t] of opcoes){const o=criar('option',t);o.value=v;input.append(o);} else if(tipo!=='textarea') input.type=tipo;
    if(tipo==='number'){input.min=1;input.max=2147483647;input.step=1;}
    input.value=valor??'';input.required=obrigatorio;label.append(input);el('modal-campos').append(label);return input;
}
function abrir(titulo, descricao, montar, fn) {
    el('modal-titulo').textContent=titulo;el('modal-campos').replaceChildren(criar('p',descricao,'descricao'));el('modal-erro').textContent='';executar=fn;alterado=false;montar?.();modal.showModal();
}
function fechar(){if(ocupado)return;if(alterado&&!confirm('Descartar alterações não salvas?'))return;modal.close();}
el('fechar').onclick=el('cancelar').onclick=fechar;modal.addEventListener('cancel',e=>{e.preventDefault();fechar();});el('form-modal').addEventListener('input',()=>alterado=true);
window.addEventListener('beforeunload',e=>{if(modal.open&&alterado){e.preventDefault();e.returnValue='';}});
el('form-modal').addEventListener('submit',async e=>{
    e.preventDefault();if(ocupado)return;ocupado=true;el('confirmar').disabled=true;el('modal-erro').textContent='';
    try{const resultado=await executar(Object.fromEntries(new FormData(e.target)));alterado=false;modal.close();await carregar(resultado?.mensagem||'Alteração salva.');}
    catch(err){el('modal-erro').textContent=err.message;}
    finally{ocupado=false;el('confirmar').disabled=false;}
});
const opt = v => String(v??'').trim()||null;
async function editar() {
    let editoras;
    try { editoras = await api('/api/catalogo/editoras'); }
    catch (e) { el('mensagem').textContent = e.message; return; }
    abrir('Editar edição', 'A obra vinculada e o formato são preservados.', () => {
        campo('titulo','Título *',livro.titulo,'text',true);
        campo('id_editora','Editora',livro.id_editora??'', 'text',false,[['','Não informada'],...editoras.map(e=>[e.id,e.nome])]);
        for (const [k,t] of [['isbn','ISBN'],['idioma','Idioma'],['edicao','Edição']]) campo(k,t,livro[k]);
        campo('ano_publicacao','Ano de publicação',livro.ano_publicacao,'number');
        const paginas = campo('total_paginas','Total de páginas',livro.total_paginas,'number');
        if (livro.leituras.length) {
            paginas.readOnly = true;
            paginas.parentElement.append(criar('small','A paginação é preservada porque há histórico de leitura.'));
        }
        campo('descricao','Descrição',livro.descricao,'textarea');
        const acao = campo('acao_capa','Capa do livro','manter','text',true,[
            ['manter','Manter capa atual'],['url','Inserir ou trocar por URL'],['arquivo','Enviar imagem do computador'],['remover','Remover capa']]);
        const url = campo('capa_url','URL da imagem','','url');
        const arquivo = campo('arquivo_capa','Imagem JPG, PNG ou WebP (até 5 MB)','','file');
        arquivo.accept = 'image/jpeg,image/png,image/webp';
        const previa = criar('img');
        previa.alt = 'Prévia da capa'; previa.hidden = true;
        previa.style.cssText = 'max-width:160px;max-height:240px;object-fit:contain;display:block;margin:12px auto';
        el('modal-campos').append(previa);
        let temporario;
        function liberar() { if (temporario) { URL.revokeObjectURL(temporario); temporario = null; } }
        modal.addEventListener('close', liberar, {once:true});
        previa.onload = () => previa.hidden = false;
        previa.onerror = () => previa.hidden = true;
        function atualizar() {
            liberar(); previa.hidden = true; previa.removeAttribute('src');
            url.disabled = acao.value !== 'url'; url.required = !url.disabled; url.parentElement.hidden = url.disabled;
            arquivo.disabled = acao.value !== 'arquivo'; arquivo.required = !arquivo.disabled; arquivo.parentElement.hidden = arquivo.disabled;
            if (acao.value === 'manter' && livro.capa_url) previa.src = livro.capa_url;
            if (acao.value === 'url' && /^https?:\/\//i.test(url.value)) previa.src = url.value;
            if (acao.value === 'arquivo' && arquivo.files[0]) { temporario = URL.createObjectURL(arquivo.files[0]); previa.src = temporario; }
        }
        acao.onchange = url.oninput = arquivo.onchange = atualizar;
        atualizar();
    }, v => {
        const body = {};
        for (const k of ['titulo','id_editora','isbn','idioma','edicao','descricao']) body[k] = opt(v[k]);
        if (!body.titulo) throw new Error('Informe o título.');
        for (const k of ['ano_publicacao','total_paginas']) body[k] = v[k] ? Number(v[k]) : null;
        body.acao_capa = v.acao_capa;
        body.capa_url = v.acao_capa === 'url' ? opt(v.capa_url) : null;
        if (v.acao_capa === 'arquivo') {
            const arquivo = v.arquivo_capa;
            if (!(arquivo instanceof File) || !arquivo.size || arquivo.size > 5*1024*1024) throw new Error('Selecione uma imagem de até 5 MB.');
            if (!['image/jpeg','image/png','image/webp'].includes(arquivo.type) && !(arquivo.type === '' && /\.(jpg|jpeg|png|webp)$/i.test(arquivo.name))) throw new Error('Selecione JPG, PNG ou WebP.');
            const dados = new FormData(); dados.append('dados',JSON.stringify(body)); dados.append('capa',arquivo);
            return api(rota,'PUT',dados);
        }
        return api(rota,'PUT',body);
    });
}
function adicionar(){abrir('Adicionar exemplar','O servidor gerará um código único.',()=>campo('nota','Anotação','','textarea'),v=>api(rota+'/exemplares','POST',{nota:opt(v.nota)}));}
function editarExemplar(e) {
    abrir('Editar anotação', 'Exemplar: '+e.codigo+'. O código será preservado.',
        () => campo('nota','Anotação',e.nota,'textarea'),
        v => api(rota+'/exemplares/'+encodeURIComponent(e.id_exemplar),'PATCH',{nota:opt(v.nota)}));
}
function mover(destino){const precisa=destino==='estante'&&livro.formato==='fisico'&&!livro.exemplares.some(e=>!e.data_baixa);abrir('Mover para '+status[destino],`Confira o título: ${livro.titulo}. ${precisa?'É necessário cadastrar uma cópia física.':'O ID e os dados do livro serão preservados.'}`,()=>{if(precisa)campo('nota','Anotação do novo exemplar','','textarea');},v=>api(rota+'/destino','PATCH',{destino,exemplares:precisa?[{nota:opt(v.nota)}]:[]}));}
function arquivar(){abrir('Arquivar livro','O livro e seus históricos serão preservados.',()=>campo('motivo','Motivo *','','textarea',true),v=>{if(!opt(v.motivo))throw new Error('Informe o motivo.');return api(rota+'/arquivar','PATCH',{motivo_arquivamento:opt(v.motivo)});});}
function restaurar(){const precisa=livro.destino==='estante'&&livro.formato==='fisico'&&!livro.exemplares.some(e=>!e.data_baixa);abrir('Restaurar livro',`Retornar para ${status[livro.destino]}. ${precisa?'É necessário cadastrar um novo exemplar.':''}`,()=>{if(precisa)campo('nota','Anotação do novo exemplar','','textarea');},v=>api(rota+'/restaurar','PATCH',{exemplares:precisa?[{nota:opt(v.nota)}]:[]}));}
function baixa(e){abrir('Dar baixa no exemplar',`Exemplar: ${e.codigo}. A baixa é definitiva e preserva o histórico. ${livro.exemplares.filter(x=>!x.data_baixa).length===1?'Este é o último exemplar ativo: o livro será arquivado automaticamente.':'O livro continuará na Estante.'}`,()=>{const hoje=new Date();const d=campo('data_baixa','Data *',`${hoje.getFullYear()}-${String(hoje.getMonth()+1).padStart(2,'0')}-${String(hoje.getDate()).padStart(2,'0')}`,'date',true);d.max=d.value;campo('motivo_baixa','Motivo *','doacao','text',true,Object.entries(status).filter(([k])=>['doacao','venda','perda','dano','outro'].includes(k)));campo('nota_baixa','Anotação','','textarea');},v=>api(rota+'/exemplares/'+encodeURIComponent(e.id_exemplar)+'/baixa','PATCH',{...v,nota_baixa:opt(v.nota_baixa)}));}
// ETAPA 9.1 — ações de leitura na ficha.

function hojeLeitura(){
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
// Escolha exclusiva da precisão da data de conclusão.
function camposConclusao(historica, obterInicio) {
    const hoje = hojeLeitura();
    const opcoes = [['data','Data completa'],['ano','Apenas o ano']];
    if (historica) opcoes.push(['desconhecida','Não me lembro']);
    const modo = campo('modo_conclusao','Como deseja informar a conclusão?',
        historica ? 'desconhecida' : 'data','text',true,opcoes);
    const fim = campo('data_conclusao','Data de conclusão *',historica?'':hoje,'date');
    const ano = campo('ano_conclusao','Ano de conclusão *','','number');
    const aviso = criar('p','','descricao');
    el('modal-campos').append(aviso);
    function atualizar() {
        const inicio = obterInicio() || '';
        fim.max = hoje;
        fim.min = inicio || '0001-01-01';
        ano.max = hoje.slice(0,4);
        ano.min = inicio ? Number(inicio.slice(0,4)) : 1;
        fim.disabled = modo.value !== 'data';
        ano.disabled = modo.value !== 'ano';
        fim.required = !fim.disabled;
        ano.required = !ano.disabled;
        fim.parentElement.hidden = fim.disabled;
        ano.parentElement.hidden = ano.disabled;
        aviso.textContent = inicio
            ? 'A leitura começou em '+data(inicio)+'. A conclusão não pode ser anterior ao início.'
            : 'Informe somente a precisão da data que você conhece.';
    }
    modo.addEventListener('change',atualizar);
    atualizar();
    return atualizar;
}

// INICIAR LEITURA OU REGISTRAR LIVRO JÁ LIDO

function iniciarLeitura(historica) {
    const releitura = livro.leituras.length > 0;

    abrir(
        historica
            ? 'Registrar livro já lido'
            : releitura
                ? 'Iniciar releitura'
                : 'Iniciar leitura',

        historica
            ? 'Registra a conclusão sem criar sessões ou páginas fictícias.'
            : releitura
                ? 'Um novo ciclo será criado. O histórico anterior será preservado.'
                : 'O progresso começa em zero.',

        () => {
            const inicio = campo(
                'data_inicio',
                'Data de início' +
                    (historica ? ' (opcional)' : ' *'),
                historica ? '' : hojeLeitura(),
                'date',
                !historica
            );

            inicio.max = hojeLeitura();

            if (historica) {
                const atualizar = camposConclusao(
                    true,
                    () => inicio.value
                );

                inicio.addEventListener(
                    'input',
                    atualizar
                );

                inicio.addEventListener(
                    'change',
                    atualizar
                );
            }
        },

        v => api(
            rota + '/leituras',
            'POST',
            {
                tipo: historica ? 'ja_lido' : 'iniciar',

                confirmar_releitura: releitura,

                data_inicio: opt(v.data_inicio),

                data_conclusao: opt(v.data_conclusao),

                ano_conclusao: v.ano_conclusao
                    ? Number(v.ano_conclusao)
                    : null
            }
        )
    );
}

// GERENCIAMENTO DO CICLO DE LEITURA

function acaoLeitura(r, acao) {
    const titulos = {
        pausar: 'Pausar leitura',
        retomar: 'Retomar leitura',
        concluir: 'Concluir leitura',
        reabrir: 'Reabrir leitura',
        progresso: 'Registrar progresso',
        avaliar: 'Avaliação e resenha'
    };

    const descricoes = {
        pausar: 'O progresso será preservado.',

        retomar: 'Continue o mesmo ciclo.',

        concluir: 'Confirme a conclusão. Não serão criados registros fictícios de páginas.',

        reabrir: 'O progresso será preservado; avaliação e resenha ficarão ocultas até a próxima conclusão.',

        progresso: 'Registre as páginas avançadas e a data em que foram lidas.',

        avaliar: 'A avaliação e a resenha são opcionais.'
    };

    abrir(
        titulos[acao],
        descricoes[acao],

        () => {
            // REGISTRAR PROGRESSO

            if (acao === 'progresso') {
                const p = campo(
                    'pagina_final',
                    'Página alcançada *',
                    r.maior_pagina + 1,
                    'number',
                    true
                );

                p.min = r.maior_pagina + 1;

                if (livro.total_paginas) {
                    p.max = livro.total_paginas;
                }

                const dia = campo(
                    'data',
                    'Data *',
                    hojeLeitura(),
                    'date',
                    true
                );

                dia.max = hojeLeitura();

                if (r.data_inicio) {
                    dia.min = r.data_inicio.slice(0, 10);
                }
            }

            // CONCLUIR LEITURA

            if (acao === 'concluir') {
                camposConclusao(
                    false,
                    () => r.data_inicio?.slice(0, 10)
                );
            }

            // AVALIAÇÃO E RESENHA

            if (acao === 'avaliar') {
                campo(
                    'avaliacao',
                    'Avaliação',
                    r.avaliacao ?? '',
                    'text',
                    false,
                    [
                        ['', 'Sem avaliação'],

                        ...Array.from(
                            { length: 10 },
                            (_, i) => [
                                (i + 1) / 2,

                                ((i + 1) / 2)
                                    .toLocaleString('pt-BR') +
                                    ' / 5'
                            ]
                        )
                    ]
                );

                campo(
                    'resenha',
                    'Resenha',
                    r.resenha,
                    'textarea'
                );
            }
        },

        v => api(
            rota +
            '/leituras/' +
            encodeURIComponent(r.id_leitura),

            'PATCH',

            {
                acao,

                confirmar: acao === 'reabrir',

                pagina_final: v.pagina_final
                    ? Number(v.pagina_final)
                    : null,

                data: opt(v.data),

                data_conclusao: opt(v.data_conclusao),

                ano_conclusao: v.ano_conclusao
                    ? Number(v.ano_conclusao)
                    : null,

                avaliacao: v.avaliacao
                    ? Number(v.avaliacao)
                    : null,

                resenha: opt(v.resenha)
            }
        )
    );
}


function render(){
    const l=livro;el('titulo').textContent=l.titulo;document.title=l.titulo+' | livroz.';el('autores').textContent=nomes(l.autores);el('situacao').textContent=l.arquivado_em?'Arquivado · '+status[l.destino]:status[l.destino];el('formato').textContent=status[l.formato];
    el('voltar').href='../'+(l.arquivado_em?'arquivados':l.destino)+'/index.html';
    const img=el('capa');img.hidden=true;img.removeAttribute('src');if(/^https?:\/\//i.test(l.capa_url||'')){img.onload=()=>img.hidden=false;img.onerror=()=>img.hidden=true;img.src=l.capa_url;}
    el('dados').replaceChildren();for(const [k,v] of [['Obra',l.obra?.titulo],['Categorias',nomes(l.categorias)],['Editora',l.editora],['ISBN',l.isbn],['Idioma',l.idioma],['Ano de publicação',l.ano_publicacao],['Edição',l.edicao],['Total de páginas',l.total_paginas],['Cadastrado em',data(l.criado_em)],...(l.arquivado_em?[['Arquivado em',data(l.arquivado_em)],['Motivo',l.motivo_arquivamento]]:[])]){const d=criar('div');d.append(criar('dt',k),criar('dd',texto(v)));el('dados').append(d);}
    el('descricao-obra').textContent=texto(l.obra?.descricao);el('descricao').textContent=texto(l.descricao);
    const a=el('acoes');a.replaceChildren();botao(a,'Editar informações',editar,'botao');if(l.arquivado_em)botao(a,'Restaurar',restaurar);else{if(l.destino==='ceu')botao(a,'Mover para Estante',()=>mover('estante'));if(l.destino==='estante'&&!l.leituras.length&&!l.exemplares.some(e=>!e.data_baixa))botao(a,'Mover para Céu',()=>mover('ceu'));botao(a,'Arquivar',arquivar);}
    el('secao-exemplares').hidden=l.formato!=='fisico';el('adicionar').hidden=l.formato!=='fisico'||!!l.arquivado_em||l.destino!=='estante';el('adicionar').disabled=el('adicionar').hidden;const ex=el('exemplares');ex.replaceChildren();if(!l.exemplares.length)ex.append(criar('p','Nenhum exemplar registrado.'));
    for(const e of l.exemplares){const item=criar('article',null,'item');item.append(criar('h3',e.codigo),criar('p',status[e.estado]||texto(e.estado)),criar('p','Anotação: '+texto(e.nota)));if(e.data_baixa)item.append(criar('p',`Baixa: ${data(e.data_baixa)} · ${status[e.motivo_baixa]||texto(e.motivo_baixa)}`),criar('p',texto(e.nota_baixa)));if(e.estado==='emprestado'&&e.emprestimo)item.append(criar('p',`Pessoa: ${texto(e.emprestimo.pessoa)} · Vencimento: ${data(e.emprestimo.data_prevista)}`));if(!l.arquivado_em&&l.destino==='estante'&&!e.data_baixa)botao(item,'Editar anotação',()=>editarExemplar(e));if(!l.arquivado_em&&l.destino==='estante'&&e.estado==='disponivel')botao(item,'Dar baixa',()=>baixa(e));if(e.estado==='disponivel'&&!l.arquivado_em&&l.destino==='estante')botao(item,'Emprestar',()=>location.href='../emprestimos/index.html?novo='+encodeURIComponent(e.id_exemplar)+'&livro='+encodeURIComponent(l.id_livro));botao(item,'Empréstimos do exemplar',()=>location.href='../emprestimos/index.html?exemplar='+encodeURIComponent(e.id_exemplar)+'&livro='+encodeURIComponent(l.id_livro)+'&aba='+(e.estado==='emprestado'?'em_aberto':'historico'));ex.append(item);}
    const hist=el('leituras');hist.replaceChildren();
    const podeLer=!l.arquivado_em&&l.destino==='estante';
    const atual=l.leituras[0];
    if(podeLer&&(!atual||atual.status==='concluida')){botao(hist,atual?'Iniciar releitura':'Iniciar leitura',()=>iniciarLeitura(false));botao(hist,'Registrar livro já lido',()=>iniciarLeitura(true));}
    if(!l.leituras.length)hist.append(criar('p','Nenhuma leitura registrada.'));for(const r of l.leituras){
        // Uma leitura concluída exibe 100%, sem alterar o progresso registrado.
        const paginasExibidas = r.status === 'concluida' && l.total_paginas
            ? l.total_paginas
            : r.maior_pagina;
        const item=criar('article',null,'item');item.append(criar('h3',`Leitura ${r.numero} · ${status[r.status]||r.status}`),criar('p',`Páginas: ${paginasExibidas} / ${texto(l.total_paginas)}`));if(l.total_paginas){const p=criar('progress');p.max=l.total_paginas;p.value=paginasExibidas;p.setAttribute('aria-label','Progresso de leitura');item.append(p);}item.append(criar('p','Início: '+data(r.data_inicio)),criar('p','Conclusão: '+(r.data_conclusao?data(r.data_conclusao):texto(r.ano_conclusao))),criar('p','Avaliação: '+texto(r.avaliacao)),criar('p',texto(r.resenha),'texto-longo'));if(podeLer){
        if(r.status==='concluida')botao(item,'Avaliar / editar resenha',()=>acaoLeitura(r,'avaliar'));
        if(r.id_leitura===atual?.id_leitura){
            if(r.status==='em_andamento'){
                botao(item,'Abrir cronômetro',()=>location.href='../cronometro/index.html?id='+encodeURIComponent(l.id_livro)+'&leitura='+encodeURIComponent(r.id_leitura));
                if(!l.total_paginas||r.maior_pagina<l.total_paginas)botao(item,'Registrar progresso',()=>acaoLeitura(r,'progresso'));
                botao(item,'Pausar',()=>acaoLeitura(r,'pausar'));
            }
            if(r.status==='pausada')botao(item,'Retomar',()=>acaoLeitura(r,'retomar'));
            if(r.status!=='concluida')botao(item,'Concluir',()=>acaoLeitura(r,'concluir'));
            else botao(item,'Reabrir leitura',()=>acaoLeitura(r,'reabrir'));
        }
    }botao(item,'Histórico de leitura',()=>location.href='../historico-leitura/index.html?id='+encodeURIComponent(l.id_livro)+'&leitura='+encodeURIComponent(r.id_leitura));hist.append(item);}
    el('ficha').hidden=false;if(acaoInicial==='mover-estante'){acaoInicial=null;if(!l.arquivado_em&&l.destino==='ceu')mover('estante');}
    // Abre a confirmação ao chegar pela lista de arquivados.
    if(acaoInicial==='restaurar'){acaoInicial=null;if(l.arquivado_em)restaurar();}
}
async function carregar(msg=''){el('tentar').hidden=true;el('ficha').hidden=true;el('mensagem').textContent='Carregando livro...';try{if(!/^[1-9]\d*$/.test(id||''))throw new Error('Identificador do livro inválido. Volte ao acervo.');livro=await api(rota);render();el('mensagem').textContent=msg;}catch(e){el('mensagem').textContent=e.message;el('tentar').hidden=!/^[1-9]\d*$/.test(id||'');}}
el('tentar').onclick=()=>carregar();el('adicionar').onclick=adicionar;el('adicionar').disabled=true;el('sair').onclick=async()=>{if(!confirm('Sair da conta?'))return;try{await api('/api/auth/logout','POST');location.href='../login/index.html';}catch(e){el('mensagem').textContent=e.message;}};carregar();
