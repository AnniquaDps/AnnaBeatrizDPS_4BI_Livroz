# LIVROZ — Contrato HTTP da Fase 2

Base: `http://localhost:3000/api`. Todos os endpoints, salvo saúde, cadastro e login, exigem `Authorization: Bearer TOKEN`. Envie `Content-Type: application/json` quando houver corpo. IDs de banco e versões são preferencialmente strings (BIGINT); datas civis `YYYY-MM-DD`, horas ISO 8601 com offset ou Z. Nenhuma conta é selecionada pelo corpo. Todos os exemplos usam IDs ilustrativos, substitua pelos IDs reais retornados.

## Respostas e erros

- `200`: consulta/edição/ação bem-sucedida. `201`: criação.
- `400`: JSON, identificador ou argumento inválido. `401`: autenticação. `404`: registro ausente ou de outra conta. `409`: integridade, concorrência ou confirmação necessária. `422`: regra de negócio ou dados inválidos. `429`: limite de login. `500`: erro interno.
- Erros retornam objeto `{ "erro": "mensagem", "codigo": "REGRA_NEGOCIO" }` quando há código; falhas PostgreSQL usam SQLSTATE conhecido. Não há stack trace na resposta.
- Exclusões retornam o ID ou grupo removido, não HTTP 204. Campos opcionais omitidos em PATCH geralmente preservam o valor. `null` limpa campos anuláveis quando permitido.
- As listas da Fase 2 retornam arrays completos por conta, com busca e ordenação onde previstas. Paginação do módulo de empréstimos será na Fase 3.

## Sessão de autenticação

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/saude` | `{ok:true}`, verifica PostgreSQL |
| POST | `/auth/cadastro` | `{nome,email,senha}`; retorna usuário e token |
| POST | `/auth/login` | `{email,senha}`; retorna usuário e token |
| GET | `/auth/me` | usuário autenticado, sem hash de senha |

Senha nova: 10 a 256 caracteres, sem espaços externos. Token expira após 8 horas. Exemplo:

```json
{"nome":"Minha conta","email":"conta@example.com","senha":"minha-senha-forte"}
```

## Taxonomias

Para cada caminho `/autores`, `/categorias`, `/editoras`:

| Método | Caminho | Corpo |
|---|---|---|
| GET | coleção | nenhum, lista por nome |
| POST | coleção | `{nome}` |
| PATCH | coleção `/:id` | `{nome}` |
| DELETE | coleção `/:id` | nenhum; FK rejeita vínculos existentes |

Os campos de ID são respectivamente `id_autor`, `id_categoria`, `id_editora`.

## Obras

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/obras` | lista com nomes e IDs de autores e categorias |
| GET | `/obras/:id` | detalhes |
| POST | `/obras` | título, descrição e vínculos |
| PATCH | `/obras/:id` | campos a alterar; cada lista enviada substitui os vínculos daquele tipo |
| DELETE | `/obras/:id` | exclui obra sem dependências; relações removidas na mesma transação |

```json
{"titulo":"A Metamorfose","descricao":"Novela","nomes_autores":["Franz Kafka"],"nomes_categorias":["Ficção","Clássicos"]}
```

Também aceita `ids_autores` e `ids_categorias` como arrays de IDs da conta. Nomes e IDs podem ser combinados, sem duplicação do vínculo. Se usar `[]` para uma lista, remove os vínculos correspondentes. Não apaga obras dependentes de livros.

## Google Books e edições

`GET /google-books?q=Kafka` busca até 20 resultados. Também aceita `q=isbn:9780000000000` com ISBN real. Retorna `{resultados, cadastro_manual, indisponivel}`; em falha retorna lista vazia e `mensagem`, permitindo cadastro manual. Resultado externo inclui `google_books_id`, `titulo`, `autores` (nomes), `categorias` (nomes), `editora` (nome), `isbn`, `total_paginas`, `idioma`, `ano_publicacao`, `descricao`, `capa_url`. Campos ausentes retornam `null` quando aplicável; revise e complete os dados antes de gravar. Nenhuma requisição ao Google cria registros automaticamente.

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/livros` | filtros `destino=estante/ceu`, `arquivados=true/false`, `q`, `ordem=titulo/cadastro/autor` |
| GET | `/livros/:id` | edição, nomes relacionados, `total_leituras`, `ja_lido`, `leitura_atual` |
| POST | `/livros` | cadastro completo e opcionalmente obra, exemplares e leitura inicial |
| PATCH | `/livros/:id` | metadados e marcadores |
| POST | `/livros/:id/mover` | `{destino,revisao?,exemplares?,leitura?}` |
| POST | `/livros/:id/arquivar` | `{confirmar:true}` |
| POST | `/livros/:id/restaurar` | `{confirmar:true,exemplares?}` |

Criação física na Estante (obra nova, dois exemplares):

```json
{
  "titulo":"Dom Casmurro",
  "formato":"fisico",
  "destino":"estante",
  "total_paginas":256,
  "nome_editora":"Penguin Companhia",
  "obra":{"titulo":"Dom Casmurro","nomes_autores":["Machado de Assis"],"nomes_categorias":["Clássicos"]},
  "exemplares":[{"codigo":"EX-100","nota":"Minha cópia"},{"codigo":"EX-101"}],
  "quero_ler":true,
  "quero_comprar":false
}
```

Criação virtual de outra edição vinculada:

```json
{"id_obra":"1","titulo":"Dom Casmurro – e-book","formato":"virtual","destino":"estante","total_paginas":180,"leitura":{"status":"em_andamento","maior_pagina":0}}
```

Pode enviar `id_editora` ou `nome_editora`, além de `isbn`, `capa_url`, `google_books_id`, `idioma`, `ano_publicacao`, `edicao`, `descricao`, `quero_ler`, `quero_comprar`. Ao importar retorno Google Books, pode enviar `autores`, `categorias`, `editora` no nível do livro se estiver criando uma obra nova sem objeto `obra` explícito. `titulo`, `formato`, `destino`, `total_paginas` são obrigatórios na criação. IDs pertencem à conta autenticada. `livros` não possui rota de exclusão física nesta fase; use arquivamento. Mudar obra ou destino via PATCH é proibido; use `/mover` para destino.

Mover Céu → Estante: exemplo `{"destino":"estante","revisao":{"total_paginas":250},"exemplares":[{"codigo":"EX-102"}]}`. Exemplares só para físicos. Estante → Céu exige ausência de histórico de leitura e empréstimo aberto. O front-end deve abrir revisão antes de confirmar.

## Exemplares

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/livros/:id/exemplares` | lista com estado derivado, pessoa, previsão e atraso do aberto |
| POST | `/livros/:id/exemplares` | `{codigo,nota?}` |
| GET | `/exemplares/:id` | registro e estado |
| GET | `/exemplares/:id/etiqueta` | `{titulo,codigo}` para impressão simples |
| PATCH | `/exemplares/:id` | `{nota}` |
| POST | `/exemplares/:id/baixar` | `{confirmar:true,motivo_baixa,data_baixa?,nota_baixa?}` |
| POST | `/exemplares/:id/reativar` | `{confirmar:true}` |
| DELETE | `/exemplares/:id` | `{confirmar:true}`; proibido se histórico ou último ativo |

Motivos `doacao`, `venda`, `perda`, `dano`, `outro`. Data padrão hoje. Estados `disponivel`, `emprestado`, `baixado`. Código não é editável/reutilizável. Baixa do último ativo arquiva automaticamente; restauração exige novo exemplar quando ainda não há ativos. Devolução de empréstimo será Fase 3.

## Leituras e progresso

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/livros/:id/leituras` | ciclos mais recentes primeiro |
| POST | `/livros/:id/leituras` | ciclo inicial ou releitura com confirmação |
| GET | `/leituras/:id` | leitura, status, ritmo e estimativa |
| PATCH | `/leituras/:id` | status, datas, avaliação, resenha |
| POST | `/leituras/:id/progresso` | maior página e distribuição manual |

Leitura em andamento com progresso inicial distribuído:

```json
{"status":"em_andamento","maior_pagina":50,"distribuicao":[{"data":"2026-01-01","quantidade":20},{"data":"2026-01-02","quantidade":30}]}
```

Se informar `status=concluida`, o progresso é igual ao total da edição e não se criam páginas/sessões automaticamente. `data_conclusao` pode ser data exata, `ano_conclusao` um ano, ou ambos `null` se desconhecidos. `data_inicio` pode ser `null`. Avaliação e resenha só aparecem em conclusão. Para nova releitura, `{"confirmar":true}` inicia ciclo atual em zero. Não há estado abandonada.

PATCH de status permite `em_andamento` e `pausada` na leitura atual não concluída. Concluir/reabrir é via progresso ou correção de histórico. Para concluir, atinja `total_paginas`. Para diminuir progresso, envie `confirmar:true` e corrija antes registros que ultrapassem o novo progresso; correção do próprio grupo pode atualizar ambos em uma transação. O status de leitura antiga concluída não muda. Exemplo de avaliação: `{"avaliacao":4.5,"resenha":"Muito bom"}`. `null` remove valor.

Progresso manual:

```json
{"maior_pagina":80,"distribuicao":[{"data":"2026-01-03","quantidade":10},{"data":"2026-01-04","quantidade":20}]}
```

Exemplo parte de progresso 50. Soma deve ser 30. Sem `distribuicao`, a diferença usa `data` ou hoje. Ao concluir, data padrão é o último dia da distribuição; pode indicar `data_conclusao` válida. `ritmo` contém `paginas_por_hora` e `segundos_restantes`, ou `null` quando não há amostra elegível.

## Sessões e cronômetro global

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/sessoes/ativa` | sessão ainda não finalizada ou `null` |
| GET | `/leituras/:id/sessoes` | histórico finalizado em ordem decrescente |
| POST | `/leituras/:id/sessoes` | `{pagina_inicial?}`; padrão progresso da leitura |
| GET | `/sessoes/:id` | sessão, `segundos_atuais`, `segmentos`, `rascunho`, `aviso_sessao_longa` |
| POST | `/sessoes/:id/pausar` | `{}` |
| POST | `/sessoes/:id/retomar` | `{}` |
| POST | `/sessoes/:id/congelar` | `{}`; cria rascunho de finalização |
| PUT | `/sessoes/:id/rascunho` | `{versao,payload}` |
| POST | `/sessoes/:id/finalizar` | `{versao,payload?}` |
| PATCH | `/sessoes/:id` | correção de sessão finalizada |
| DELETE | `/sessoes/:id` | `{confirmar:true}`; conserva páginas |

Estados: `ativa`, `pausada`, `finalizando`, `finalizada`. Uma sessão não finalizada por conta. Para pausar a leitura (status do livro), finalize a sessão antes. Pausar cronômetro não pausa a leitura. Navegação/recarregamento: consulte `/sessoes/ativa` e não inicie nova sessão. O banco computa tempo por segmentos. O frontend pode atualizar exibição entre consultas, sem enviar incremento a cada segundo.

Fluxo de finalização:

1. POST `/sessoes/7/congelar` congela tempo e retorna `rascunho` com versão.
2. PUT `/sessoes/7/rascunho` após alteração de campos, por exemplo:

```json
{"versao":"1","payload":{"pagina_inicial":50,"pagina_final":75,"nota":"Capítulo 3"}}
```

3. Use a versão devolvida pelo autosave, por exemplo POST `/sessoes/7/finalizar` com `{"versao":"2"}`. Também pode mandar `payload` final junto da versão. Uma versão obsoleta recebe 409; reconsultar o rascunho e solicitar confirmação antes de descartar alterações locais. Repetir finalização após sucesso retorna a sessão já finalizada, sem duplicar páginas. Não usar `localStorage` para recuperar esse formulário.

Payload aceita `pagina_inicial`, `pagina_final`, `nota`, `data`, `distribuicao`. A página final pode ser menor que inicial; o progresso não diminui. A distribuição da sessão soma somente o avanço ainda não contabilizado e fica dentro dos dias da sessão. Se não há avanço, omita a distribuição ou use `[]`. Se houve mistura de releitura com avanço, a sessão fica inelegível ao ritmo.

Correções PATCH: `pagina_inicial`, `pagina_final`, `nota`, `data`, `distribuicao`, `duracao_segundos` **ou** `segmentos`, e `confirmar` se reabrir a leitura atual. Para alterar data vinculada, envie `data` ou distribuição em novas datas; os segmentos são deslocados quando necessário. Para horários precisos, envie segmentos explícitos, com instantes válidos, sem sobreposição ou futuro:

```json
{"segmentos":[{"inicio":"2026-01-02T23:45:00-03:00","fim":"2026-01-03T00:15:00-03:00"}],"data":"2026-01-02","confirmar":true}
```

## Histórico de páginas

| Método | Caminho | Corpo/resultado |
|---|---|---|
| GET | `/leituras/:id/paginas` | dias com total e registros, ordem decrescente |
| GET | `/leituras/:id/paginas/grupos` | grupos de distribuição editáveis, com origem e vínculo |
| PATCH | `/leituras/:id/paginas/:grupo` | `pagina_final`, `data` ou `distribuicao`, `confirmar` quando necessário |
| DELETE | `/leituras/:id/paginas/:grupo` | `confirmar`, `corrigir_progresso`, `confirmar_exclusao_sessao` quando vinculada |

`grupo` é UUID retornado pela API, não o ID numérico do registro. A edição substitui a distribuição inteira de um grupo. Para grupos de múltiplas datas, envie distribuição completa ao alterar total/datas; não se descarta automaticamente a distribuição original. Exemplo, para grupo começando na página 50 e nova final 75:

```json
{"pagina_final":75,"distribuicao":[{"data":"2026-01-03","quantidade":10},{"data":"2026-01-04","quantidade":15}],"confirmar":true}
```

Exemplo de exclusão de grupo vinculado:

```json
{"confirmar":true,"corrigir_progresso":true,"confirmar_exclusao_sessao":true}
```

Uma sessão excluída deixa as páginas preservadas com `origem='sessao'` e `id_sessao=null`, distinguindo-as do progresso manual. Excluir páginas vinculadas exclui a sessão, respeitando a confirmação. Não há página contabilizada sem data. Faixas sobrepostas são rejeitadas para evitar dupla contagem; lacunas são permitidas, e a correção de sessões posteriores é opcional.

## Próxima fase

Estatísticas completas, objetivos/ciclos, pessoas, empréstimos, devolução múltipla, rascunhos de empréstimos, idempotência e avisos são Fase 3. Não há endpoints falsos para esses módulos. As tabelas já existem na Fase 1. Front-end e componentes visuais são Fases 4 e 5.
