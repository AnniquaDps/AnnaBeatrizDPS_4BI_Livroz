# Front-end base

Execute `npm install` e `npm run dev`, mantendo o `.env` anterior. Acesse http://localhost:3000/ (não abra index.html diretamente). O Express já serve frontend/ após as rotas API.

- index.html: estrutura semântica, autenticação, menu fixo, área principal, diálogos e cronômetro.
- css/base.css: identidade visual verde e creme, componentes e layout desktop.
- js/api.js: cliente JSON, Bearer token em sessionStorage, tratamento de 401 e falhas de rede.
- js/ui.js: criação segura de DOM, mensagens, botões, progresso e duração.
- js/modal.js: diálogo nativo, bloqueio de Escape e clique exterior, confirmação apenas com alterações locais; ações explícitas X/Cancelar/Salvar.
- js/timer.js: consulta da sessão ativa, relógio local entre consultas, sincronização a cada 30 segundos, pausa/retomada, janela flutuante e página, congelamento e formulário de finalização. Rascunho salvo explicitamente no servidor e recuperado ao consultar a sessão. Não há garantia de recuperar alterações ainda não enviadas; autosave automático e distribuição entre vários dias ficam pendentes.
- js/app.js: cadastro/login, recuperação da conta, saída e roteamento por hash. Seções de negócio são espaços reservados para Fase 5. `iniciarTimer(id,pagina)` está disponível para o futuro módulo de leitura.

Decisões: paleta verde/creme, token por aba, polling de 30 segundos. Não há design móvel dedicado. Pendências do backend da Fase 3 permanecem. O teste de navegador usa uma API simulada, não PostgreSQL real.
