# LIVROZ — Fase 2 (v0.2.0)

Back-end principal, sobre o mesmo `database/schema.sql` e `database/seed.sql` da Fase 1. PostgreSQL 16+, Node.js 22+, Express 5, pg, Axios, dotenv e cors. Não há ORM. Não é uma migração de banco existente.

## Instalação

1. Extraia o ZIP e abra `LIVROZ_Fase2` no VS Code.
2. Se já executou os scripts da Fase 1, **não execute novamente**. Para banco novo, crie `livroz` e execute `schema.sql` e depois `seed.sql` no Query Tool do pgAdmin. Alternativamente:

   ```sh
   psql -v ON_ERROR_STOP=1 -d livroz -f database/schema.sql
   psql -v ON_ERROR_STOP=1 -d livroz -f database/seed.sql
   ```

   O schema exige permissão para instalar `btree_gist`. O seed é de execução única e usa IDs previsíveis em banco vazio.
3. `npm install`
4. Copie `.env.example` para `.env`. Ajuste `DATABASE_URL` para um usuário PostgreSQL existente, com as permissões necessárias no banco. Não publique o `.env` nem a senha.
5. Gere um segredo de autenticação e coloque a saída em `AUTH_SECRET`:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

6. `npm run dev` (ou `npm start`). O servidor atende em `http://localhost:3000` por padrão. Verifique `GET /api/saude`.
7. Para visualizar o seed pela API, execute `npm run demo:ativar` uma única vez. O comando gera uma senha aleatória para `demo@example.invalid` e mostra-a no terminal. É exclusivo para desenvolvimento. Alternativamente, crie uma conta nova por `POST /api/auth/cadastro` (conta vazia, isolada do seed).
8. Consulte `docs/API_FASE2.md` para todos os endpoints, payloads e exemplos. Não existe ainda tela de login ou interface de navegação (Fases 4 e 5).

## Organização

- `backend/server.js`: composição do Express, CORS, estáticos, middleware, health check e desligamento.
- `backend/db.js`: pool PostgreSQL, parser de DATE e transações explícitas.
- `backend/config/env.js`: ambiente e validação de segredo.
- `backend/middlewares/auth.js`: senhas scrypt e token assinado com HMAC.
- `backend/middlewares/erros.js`: tradução de falhas para HTTP.
- `backend/routes/auth.js`, `catalogo.js`, `leituras.js`: API.
- `backend/services/leitura.js`, `sessao.js`: regras de negócio.
- `backend/utils/http.js`: validações e utilitários.
- `backend/scripts/ativar-demo.js`: ativação opcional da conta demonstrativa.
- `tests/`: testes unitários e roteiro automatizado de integração.
- `frontend/`: reservado às próximas fases; pastas não contêm implementações fictícias.

## Testes

`npm test` executa testes unitários sem dependências externas. Os 6 testes passaram neste ambiente Node 22. Todos os arquivos JS foram submetidos a `node --check`.

Para integração, crie um **banco descartável diferente do banco de trabalho**, aplique apenas `schema.sql` e defina `TEST_DATABASE_URL`. Os testes criam contas e registros; não fazem limpeza destrutiva.

PowerShell:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:SENHA@localhost:5432/livroz_teste'
npm run test:integracao
```

Bash:

```sh
TEST_DATABASE_URL='postgresql://postgres:SENHA@localhost:5432/livroz_teste' npm run test:integracao
```

Neste ambiente não havia PostgreSQL executável e a instalação de dependências falhou por DNS/ausência de cache. Portanto os testes HTTP/SQL e a integração Google Books não foram executados. Não considere a API certificada para produção antes de executar esses testes.

## Contratos e decisões

- O token é assinado com HMAC, dura oito horas, e não tem refresh/revogação individual nesta fase. Autenticação local para desenvolvimento, não integração com provedor externo. Antes de implantação pública, usar HTTPS, limitar também cadastro e chamadas externas, introduzir revogação/rotação de sessões e rate limiting compartilhado entre instâncias. O login tem limite básico em memória por IP.
- Todas as rotas protegidas extraem a conta do token e consultam `id_usuario`. Escritas de domínio passam por `tx(id_usuario, callback)`, com lock na conta e locks adicionais nos registros; a Fase 3 deve respeitar a mesma ordem de locks. Não usar credencial de administrador em produção. Nenhum mecanismo de RLS foi adicionado ao schema aprovado; o isolamento é no serviço e nas FKs compostas existentes.
- IDs BIGINT e versões são strings no JSON; inteiros de páginas são números; `numeric` de avaliação pode chegar como string no retorno. Datas civis são `YYYY-MM-DD`. Instantes ISO com fuso são convertidos pelo PostgreSQL/Node. Campos `quero_ler` e `quero_comprar` permanecem independentes; iniciar leitura desmarca `quero_ler`, adquirir desmarca `quero_comprar`.
- Capas são URLs, não blobs. O Google Books retorna dados para revisão manual; HTML externo de descrição não deve ser injetado na interface. CORS da API autoriza origens do front-end; ele não modifica as permissões de servidores de imagens externos. Preferir capas HTTPS e fallback visual na Fase 4/5.
- Uma obra pode ter várias edições. Não há merge automático por ISBN; o usuário seleciona `id_obra` existente ou cria nova obra. Autor/categoria/editora podem ser selecionados por ID ou criados pelos nomes vindos do Google Books na mesma transação. Alteração de formato para virtual exige ausência de exemplares. Alterar total de páginas de edição que já tem leitura concluída é bloqueado por precaução; essa política ainda pode ser refinada com o usuário.
- Exemplar recebe código global informado pelo formulário. A reserva permanente e restrições de exclusão/baixa são as do schema. Reativação limpa os campos da baixa corrente e mantém código e empréstimos anteriores; não há tabela de eventos de baixa/reativação no schema aprovado. Não se cria exemplar para edição virtual ou no Céu. Restaurar física sem exemplar ativo exige novo exemplar na mesma transação. Arquivamento manual não é exclusão física.
- Timer usa segmentos ativos e estados do schema. Limite de aviso de duração configurável (`SESSAO_LONGA_SEGUNDOS`, padrão 4 h); não interrompe a sessão. A API retorna `aviso_sessao_longa`, e o front-end fará polling/exibição. Sessão finalizando mantém a exclusividade até salvar. Não há descarte de sessão ativa por padrão. Tempo é dividido por dia na view `v_tempo_diario`, com segundos de precisão no total exibido.
- Página do cronômetro é um limite de progresso: iniciar em 10 e terminar em 30 representa 20 páginas. Retornos e releituras de trecho ficam no histórico de sessões; apenas o avanço novo conta no histórico de páginas. Sessões mistas não contam para ritmo. Se iniciar além do progresso, não se inventam as páginas do intervalo pulado. Uma sessão cruzando meia-noite tem um registro de sessão; a distribuição de páginas pode usar dias do intervalo, com dia de início como padrão.
- Grupos de páginas manuais são corrigidos de forma indivisível; distribuição multidia exige soma igual ao avanço. Exclusão de sessão desvincula e mantém páginas; exclusão de grupo vinculado remove sessão e segmentos mediante confirmação. A data vinculada move os segmentos ou usa segmentos explícitos, e o tempo diário é derivado. Correção de duração preserva pausas, deslocando segmentos posteriores se necessário. Correções que invadem uma faixa já contabilizada são rejeitadas até corrigir o grupo conflitante; lacunas são permitidas, sem criar páginas ou datas fictícias. O `progresso_anterior` original de sessões é preservado como snapshot: a reavaliação automática da base de sessões posteriores em correções retroativas complexas ainda precisa ser validada/refinada.
- Releitura exige confirmação e começa do zero. A leitura histórica concluída mantém seu estado e maior página total enquanto houver ciclo posterior, mas permite correções de sessões, registros, notas e datas. Reabertura da leitura atual exige confirmação; avaliação e resenha continuam no banco e são ocultadas no retorno até nova conclusão. Cadastro direto como concluído não gera registros de páginas ou sessões.
- Estatísticas e metas não foram expostas nesta fase: ritmo de leitura e dados derivados de sessões já são consultáveis; recálculo materializado de ciclos ativos, filtros gerais e streaks pertencem à Fase 3. Ciclos históricos congelados continuam protegidos pelo schema. Pessoas, operações idempotentes, rascunhos de empréstimos, devolução múltipla e avisos também permanecem para a Fase 3.

## Continuidade

Não reexecute schema/seed se já tiver o banco aprovado. Nenhum arquivo da Fase 3, 4 ou 5 foi implementado antecipadamente. A API documentada é o contrato inicial para integração com o front-end; ajustes após testes reais devem ser refletidos no documento e testes.

## Fase 3 (0.3.0)
Novas rotas em backend/routes/emprestimos.js e objetivos.js, registradas no servidor. Consulte docs/API_FASE3.md para contratos e limitações. Schema e seed preservados. Validação disponível: node --check e seis testes unitários herdados. Integração PostgreSQL e testes específicos da fase pendentes.

## Fase 4 — Front-end base

Abra http://localhost:3000/ depois de iniciar o servidor. Veja [FRONTEND_FASE4.md](docs/FRONTEND_FASE4.md). As sete páginas de negócio são espaços reservados para a Fase 5. O login, navegação e controles de uma sessão existente já usam o contrato da API. As pendências da Fase 3 não foram corrigidas nesta fase.

## Fase 5 — integração de páginas (0.5.0)
Execute `npm install`, configure `.env` como antes e execute `npm run dev`. Abra http://localhost:3000. O schema e seed permanecem intactos.

A interface conecta Lar, Estante, Céu, detalhes, leituras, sessões, páginas, estatísticas, objetivos, pessoas, empréstimos, devolução múltipla e arquivados à API existente. Não é uma certificação de sistema completo: faltam testes reais com PostgreSQL e navegador, refinamentos de correções retroativas, filtros de autor/categoria na interface de objetivos, edição estrutural de metas, renovação independente de consultas, recuperação persistente de operações incertas, autosave automático dos rascunhos, distribuição de páginas na finalização e fluxos completos de invalidação de rascunho, avisos/desfazer, cadastro de pessoa no mesmo empréstimo e correções históricas de empréstimos. A chave idempotente da interface é mantida apenas em memória; não garante recuperação após recarregar. A interface usa a paleta da Fase 4 e formulários genéricos com distribuição por linhas `AAAA-MM-DD, quantidade`. Os testes unitários herdados não validam as páginas.
#   A n n a B e a t r i z D P S _ 4 B I _ L i v r o z  
 