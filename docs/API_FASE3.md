# API Fase 3
Todas as rotas têm prefixo /api e exigem Bearer token. IDs BIGINT devem ser enviados como strings. Datas YYYY-MM-DD. Erros seguem middleware da Fase 2.

## Estatísticas e objetivos
- GET /estatisticas?periodo=hoje|semana|mes|ano|todo: resumo, dias, streak.
- GET /objetivos: lista com ciclos e filtros; recalcula ciclos abertos.
- POST /objetivos: nome, tipo (livros/paginas), meta, periodo (semanal/mensal/anual/personalizado/sem_prazo), data_inicio e data_fim para personalizado, recorrente, metodo_paginas (registros/livros_concluidos), incluir_leituras (primeiras/releituras/ambas), retroativo, autores e categorias (arrays de IDs).
- PATCH /objetivos/:id: nome, recorrente, meta, metodo_paginas, incluir_leituras, retroativo, autores, categorias; campos estruturais bloqueados se houver progresso/histórico.
- POST /objetivos/:id/arquivar ou restaurar, DELETE /objetivos/:id: confirmar:true. Exclusão apenas sem ciclo encerrado.

## Pessoas e empréstimos
- GET /pessoas?arquivadas=true&busca=; POST /pessoas: nome, contato.
- GET/PATCH/DELETE /pessoas/:id; PATCH aceita nome e contato; DELETE exige confirmar:true.
- POST /pessoas/:id/arquivar ou restaurar: confirmar:true.
- GET /emprestimos: aba em_aberto/historico; filtro todos/atrasados/no_prazo/sem_previsao/devolvidos/cancelados; busca, id_livro, id_exemplar, pagina. Retorna total e itens (30 por página).
- GET /emprestimos/:id: dados e eventos.
- POST /emprestimos: confirmar:true, id_exemplar, id_pessoa ou nova_pessoa {nome,contato}, data_emprestimo, data_prevista, data_devolucao (histórico), nota, nota_devolucao, id_rascunho e versao opcionais.
- PATCH /emprestimos/:id: id_pessoa, data_emprestimo, data_prevista, nota, data_devolucao (somente histórico devolvido), nota_devolucao, motivo_cancelamento, motivo (auditoria). Confirmar correções históricas.
- POST /emprestimos/:id/devolver: confirmar:true, data_devolucao, nota_devolucao.
- POST /emprestimos/:id/cancelar: confirmar:true, motivo_cancelamento.
- POST /devolucoes-multiplas: confirmar:true, selecionados (IDs), data_geral, datas_individuais (objeto indexado pelo ID), nota, id_rascunho e versao opcionais.

POST de cadastro, devolução individual e múltipla exige header Idempotency-Key. Repetição com mesmo corpo retorna resultado previamente confirmado. Falhas revertem toda a transação incluindo registro da operação.

## Rascunhos
- GET/POST/PUT/DELETE /rascunhos/emprestimo ou /rascunhos/devolucao-multipla. POST recebe payload; PUT recebe id_rascunho, versao, payload; DELETE recebe id_rascunho, versao, confirmar:true.
- POST /rascunhos/devolucao-multipla/selecao: id_rascunho, versao, acao (selecionar/desmarcar/limpar), filtros (mesmos parâmetros da lista).
- GET /rascunhos/devolucao-multipla/validacao: valida seleção e datas, mantendo inválidos.

## Operações e avisos
- GET /operacoes?chave= : consulta resultados registrados.
- GET /avisos : lista não dispensada.
- POST /avisos/dispensar ou /avisos/desfazer: ids (array). Somente resolvidos; desfazer dentro de 10 segundos.

## Limites da implementação
Sem execução PostgreSQL neste ambiente. Recálculo de objetivos sob demanda, não no momento de cada alteração de leitura. Não há histórico persistente de tentativa falha ou aviso pendente visível durante transação; ausência da operação não comprova falha enquanto requisição estiver em trânsito. Rascunho novo de empréstimo ainda não tem endpoint específico de revalidação. Não há renovação automática em segundo plano, nem tentativa manual de ciclo encerrado. Autosave de um segundo e revisão visual são responsabilidades do front-end. Exclusão de objetivos com histórico é bloqueada pelo schema aprovado. Testes unitários existentes não cobrem as novas rotas.
