
// =========================================
// LIVROZ — MENU LATERAL COMPARTILHADO
// =========================================

document.addEventListener('DOMContentLoaded', () => {
    const sidebar = document.querySelector('.sidebar');

    if (!sidebar) return;

    const nav = sidebar.querySelector('nav');
    const header = sidebar.querySelector('header');
    const sair = sidebar.querySelector('#sair');

    if (!nav || !header) return;

    // Ícones SVG locais
    const icones = {
        lar: `
            <path d="m3 10 9-7 9 7"/>
            <path d="M5 9v12h14V9"/>
            <path d="M9 21v-8h6v8"/>
        `,

        estante: `
            <rect x="3" y="3" width="4" height="18" rx="1"/>
            <rect x="9" y="3" width="4" height="18" rx="1"/>
            <path d="m15 4 4-1 4 17-4 1z"/>
        `,

        ceu: `
            <path d="m12 3 2.5 6.5L21 12
                     l-6.5 2.5L12 21
                     l-2.5-6.5L3 12
                     l6.5-2.5z"/>
            <path d="M5 3v4M3 5h4"/>
        `,

        estatisticas: `
            <path d="M3 3v18h18"/>
            <path d="m7 14 4-4 4 3 6-7"/>
        `,

        objetivos: `
            <circle cx="12" cy="12" r="9"/>
            <circle cx="12" cy="12" r="5"/>
            <circle cx="12" cy="12" r="1"/>
        `,

        emprestimos: `
            <path d="M4 4h12v16H4z"/>
            <path d="M8 2h12v16"/>
            <path d="M7 8h6M7 12h6"/>
        `,

        arquivados: `
            <rect x="3" y="3" width="18" height="5" rx="1"/>
            <path d="M5 8v13h14V8"/>
            <path d="M10 12h4"/>
        `,

        sair: `
            <path d="M10 17l5-5-5-5"/>
            <path d="M15 12H3"/>
            <path d="M12 3h8v18h-8"/>
        `,

        recolher: `
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <path d="M9 3v18"/>
            <path d="m16 9-3 3 3 3"/>
        `,

        expandir: `
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <path d="M9 3v18"/>
            <path d="m13 9 3 3-3 3"/>
        `
    };

    function criarIcone(nome) {
        return `
            <svg
                class="menu-icone"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                ${icones[nome] || ''}
            </svg>
        `;
    }

    // Organização dos itens existentes
    const grupos = [
        {
            titulo: 'Biblioteca',
            itens: [
                ['Lar', 'lar'],
                ['Estante', 'estante'],
                ['Céu', 'ceu']
            ]
        },
        {
            titulo: 'Acompanhamento',
            itens: [
                ['Estatísticas', 'estatisticas'],
                ['Objetivos', 'objetivos']
            ]
        },
        {
            titulo: 'Organização',
            itens: [
                ['Empréstimos', 'emprestimos'],
                ['Arquivados', 'arquivados']
            ]
        }
    ];

    const itensOriginais = Array.from(
        nav.querySelectorAll('a, .indisponivel')
    );

    grupos.forEach(grupo => {
        const container = document.createElement('div');
        container.className = 'menu-grupo';

        const titulo = document.createElement('p');
        titulo.className = 'menu-titulo';
        titulo.textContent = grupo.titulo;

        container.appendChild(titulo);

        grupo.itens.forEach(([nome, icone]) => {
            const item = itensOriginais.find(elemento =>
                elemento.textContent.trim().startsWith(nome)
            );

            if (!item) return;

            const aviso = item.querySelector('small');

            item.replaceChildren();

            item.insertAdjacentHTML(
                'afterbegin',
                criarIcone(icone)
            );

            const texto = document.createElement('span');
            texto.className = 'menu-texto';
            texto.textContent = nome;

            item.appendChild(texto);

            if (aviso) {
                item.appendChild(aviso);
            }

            item.title = nome;
            item.setAttribute('aria-label', nome);

            if (item.classList.contains('indisponivel')) {
                item.setAttribute('aria-disabled', 'true');
                item.setAttribute(
                    'aria-label',
                    `${nome} — Em breve`
                );
            }

            container.appendChild(item);
        });

        if (container.children.length > 1) {
            nav.appendChild(container);
        }
    });

    // Preserva o botão original de logout
    if (sair) {
        sair.innerHTML = `
            ${criarIcone('sair')}
            <span class="menu-texto">Sair da conta</span>
        `;

        sair.title = 'Sair da conta';
        sair.setAttribute('aria-label', 'Sair da conta');
    }

    // Botão para recolher ou expandir
    const toggle = document.createElement('button');

    toggle.type = 'button';
    toggle.className = 'sidebar-toggle';

    header.prepend(toggle);

    // Recupera a preferência do usuário
    let recolhido = false;

    try {
        recolhido =
            localStorage.getItem('livroz-menu-recolhido')
            === 'true';
    } catch {
        // O menu funciona mesmo sem armazenamento local.
    }

    function atualizarMenu() {
        document.body.classList.toggle(
            'menu-recolhido',
            recolhido
        );

        const descricao = recolhido
            ? 'Expandir menu'
            : 'Recolher menu';

        toggle.innerHTML = criarIcone(
            recolhido ? 'expandir' : 'recolher'
        );

        toggle.title = descricao;
        toggle.setAttribute('aria-label', descricao);
        toggle.setAttribute('aria-expanded', String(!recolhido));
    }

    toggle.addEventListener('click', () => {
        recolhido = !recolhido;

        try {
            localStorage.setItem(
                'livroz-menu-recolhido',
                String(recolhido)
            );
        } catch {
            // Mantém o funcionamento nesta página.
        }

        atualizarMenu();
    });

    atualizarMenu();
});


// =========================================
// LIVROZ — NAVEGAÇÃO MOBILE
// =========================================

document.addEventListener('DOMContentLoaded', () => {

    const sidebar = document.querySelector('.sidebar');
    const conteudo = document.querySelector('.conteudo');

    if (!sidebar || !conteudo) return;

    const mobile = window.matchMedia('(max-width: 768px)');
    const toggleDesktop = sidebar.querySelector('.sidebar-toggle');

    if (!sidebar.id) {
        sidebar.id = 'menu-lateral';
    }

    // Cabeçalho mobile

    const cabecalho = document.createElement('div');

    cabecalho.className = 'menu-mobile';

    cabecalho.innerHTML = `
        <button
            type="button"
            class="menu-mobile-toggle"
            aria-label="Abrir menu"
            aria-expanded="false"
            aria-controls="${sidebar.id}"
        >
            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M4 6h16M4 12h16M4 18h16"/>
            </svg>
        </button>

        <div class="menu-mobile-logo">
            livroz<span>.</span>
        </div>
    `;

    conteudo.prepend(cabecalho);

    const botaoMobile = cabecalho.querySelector(
        '.menu-mobile-toggle'
    );

    // Fundo escurecido atrás do menu

    const overlay = document.createElement('div');

    overlay.className = 'menu-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    document.body.appendChild(overlay);

    // Botão exclusivo para fechar no celular

    const fechar = document.createElement('button');

    fechar.type = 'button';
    fechar.className = 'sidebar-toggle sidebar-fechar-mobile';
    fechar.setAttribute('aria-label', 'Fechar menu');

    fechar.innerHTML = `
        <svg
            class="menu-icone"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
        >
            <path d="m6 6 12 12M18 6 6 18"/>
        </svg>
    `;

    const header = sidebar.querySelector('header');

    (header || sidebar).prepend(fechar);

    // Controle do menu

    function abrirMenu() {
        if (!mobile.matches) return;

        document.body.classList.add('menu-mobile-aberto');

        sidebar.inert = false;
        conteudo.inert = true;

        botaoMobile.setAttribute('aria-expanded', 'true');

        fechar.focus();
    }

    function fecharMenu(restaurarFoco = true) {
        const estavaAberto = document.body.classList.contains(
            'menu-mobile-aberto'
        );

        document.body.classList.remove('menu-mobile-aberto');

        conteudo.inert = false;
        sidebar.inert = mobile.matches;

        botaoMobile.setAttribute('aria-expanded', 'false');

        if (estavaAberto && restaurarFoco && mobile.matches) {
            botaoMobile.focus();
        }
    }

    botaoMobile.addEventListener('click', abrirMenu);

    fechar.addEventListener('click', () => fecharMenu());

    overlay.addEventListener('click', () => fecharMenu());

    // Fechar com a tecla Escape

    document.addEventListener('keydown', evento => {

        if (
            evento.key === 'Escape' &&
            document.body.classList.contains('menu-mobile-aberto')
        ) {
            fecharMenu();
        }

    });

    // Fechar ao navegar para outra página

    sidebar.querySelectorAll('nav a').forEach(link => {

        link.addEventListener('click', () => {
            if (mobile.matches) {
                fecharMenu(false);
            }
        });

    });

    // Adaptação ao redimensionar a janela

    function atualizarTela() {

        fecharMenu(false);

        fechar.hidden = !mobile.matches;

        if (toggleDesktop) {
            toggleDesktop.hidden = mobile.matches;
        }

        sidebar.inert = mobile.matches;
    }

    mobile.addEventListener('change', atualizarTela);

    atualizarTela();

});
