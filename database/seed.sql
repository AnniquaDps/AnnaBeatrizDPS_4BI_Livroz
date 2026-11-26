-- LIVROZ | Carga inicial de demonstração (PostgreSQL)
-- Executar uma única vez, após schema.sql, em um banco vazio de testes.
-- Não executar em uma biblioteca pessoal com dados reais.
-- Conta principal: demo@example.invalid | Senha: LivrozTeste123
-- A senha é exclusivamente de teste e está armazenada como hash bcrypt.
-- leitor1@example.invalid também utiliza a mesma senha de teste.
-- As outras nove contas têm login desabilitado.
-- Os IDs fixos da demonstração original pressupõem sequências novas.

BEGIN;

SET TIME ZONE 'America/Sao_Paulo';

-- 01. CONTA E BIBLIOTECA DEMONSTRATIVA ORIGINAL
INSERT INTO usuarios(nome, email, senha_hash)
VALUES
    ('Conta demonstrativa', 'demo@example.invalid', '$2b$10$UM8XXIILUDZ/rz2nrlO0xOUahFyYeq4wgMd29CFz1y3sXgHkeOvEi');

INSERT INTO autores(id_usuario, nome)
VALUES
    (1, 'Machado de Assis'),
    (1, 'Franz Kafka'),
    (1, 'Mary Shelley');

INSERT INTO categorias(id_usuario, nome)
VALUES
    (1, 'Clássicos'),
    (1, 'Ficção');

INSERT INTO editoras(id_usuario, nome)
VALUES
    (1, 'Penguin Companhia'),
    (1, 'Antofágica');

INSERT INTO obras(id_usuario, titulo)
VALUES
    (1, 'Dom Casmurro'),
    (1, 'A Metamorfose'),
    (1, 'Frankenstein');

INSERT INTO obra_autores (
    id_usuario,
    id_obra,
    id_autor
)
VALUES
    (1, 1, 1),
    (1, 2, 2),
    (1, 3, 3);

INSERT INTO obra_categorias (
    id_usuario,
    id_obra,
    id_categoria
)
VALUES
    (1, 1, 1),
    (1, 2, 1),
    (1, 2, 2),
    (1, 3, 2);

INSERT INTO livros(id_usuario, id_obra, id_editora, titulo, formato, destino, total_paginas, quero_ler, quero_comprar)
VALUES
    (1, 1, 1, 'Dom Casmurro', 'fisico', 'estante', 256, FALSE, FALSE),
    (1, 2, 2, 'A Metamorfose', 'virtual', 'estante', 96, FALSE, FALSE),
    (1, 3, 1, 'Frankenstein', 'fisico', 'estante', 304, FALSE, FALSE),
    (1, 3, 2, 'Frankenstein — outra edição', 'fisico', 'ceu', 320, TRUE, TRUE),
    (1, 2, 1, 'A Metamorfose — edição física', 'fisico', 'estante', 112, FALSE, FALSE);

INSERT INTO exemplares(id_usuario, id_livro, codigo)
VALUES
    (1, 1, 'EX-001'),
    (1, 1, 'EX-002'),
    (1, 1, 'EX-003'),
    (1, 3, 'EX-004'),
    (1, 5, 'EX-005');

UPDATE exemplares
    SET data_baixa = CURRENT_DATE-2, motivo_baixa = 'doacao'
    WHERE codigo IN ('EX-003', 'EX-005');

INSERT INTO leituras(id_usuario, id_livro, numero, status, maior_pagina, data_inicio, data_conclusao, avaliacao, resenha)
VALUES
    (1, 1, 1, 'concluida', 256, CURRENT_DATE-100, CURRENT_DATE-80, 4.5, 'Uma narrativa fascinante.'),
    (1, 1, 2, 'em_andamento', 40, CURRENT_DATE-2, NULL, NULL, NULL),
    (1, 2, 1, 'pausada', 20, CURRENT_DATE-10, NULL, NULL, NULL);

INSERT INTO sessoes_leitura(id_usuario, id_leitura, estado, inicio, fim, duracao_segundos, pagina_inicial, pagina_final, progresso_anterior, nota)
VALUES
    (1, 2, 'finalizada', (CURRENT_DATE-2)+TIME '23:45', (CURRENT_DATE-1)+TIME '00:15', 1800, 0, 30, 0, 'Sessão noturna'),
    (1, 2, 'finalizada', (CURRENT_DATE-1)+TIME '18:00', (CURRENT_DATE-1)+TIME '18:10', 600, 5, 15, 30, 'Releitura de trecho');

INSERT INTO segmentos_sessao(id_usuario, id_sessao, inicio, fim)
    SELECT id_usuario, id_sessao, inicio, fim
    FROM sessoes_leitura;

INSERT INTO registros_paginas(id_usuario, id_leitura, id_sessao, data, quantidade, origem, pagina_inicial, pagina_final)
VALUES
    (1, 2, 1, CURRENT_DATE-2, 30, 'sessao', 0, 30),
    (1, 2, NULL, CURRENT_DATE-1, 10, 'manual', 30, 40),
    (1, 3, NULL, CURRENT_DATE-10, 20, 'manual', 0, 20);

INSERT INTO objetivos(id_usuario, nome, tipo, meta, periodo, data_inicio, data_fim, recorrente, metodo_paginas, retroativo)
VALUES
    (1, 'Ler 100 páginas', 'paginas', 100, 'mensal', date_trunc('month', CURRENT_DATE)::DATE, (date_trunc('month', CURRENT_DATE)+INTERVAL '1 month - 1 day')::DATE, TRUE, 'registros', TRUE),
    (1, 'Clássicos concluídos', 'livros', 1, 'personalizado', CURRENT_DATE-120, CURRENT_DATE-60, FALSE, NULL, TRUE);

INSERT INTO objetivo_ciclos(id_usuario, id_objetivo, inicio, fim, meta, realizado, encerrado_em, snapshot)
    SELECT id_usuario, id_objetivo, data_inicio, data_fim, meta, CASE WHEN id_objetivo = 1 THEN (SELECT coalesce(sum(quantidade), 0)
    FROM registros_paginas
    WHERE data >= data_inicio AND data <= data_fim) ELSE 1 END, CASE WHEN id_objetivo = 2 THEN now() ELSE NULL END, CASE WHEN id_objetivo = 2 THEN '{"realizado":1}'::JSONB ELSE NULL END
    FROM objetivos;

INSERT INTO objetivo_categorias (
    id_usuario,
    id_objetivo,
    id_categoria
)
VALUES
    (1, 2, 1);

INSERT INTO pessoas_emprestimo(id_usuario, nome, contato)
VALUES
    (1, 'Marina Costa', 'marina@example.invalid'),
    (1, 'Pedro Lima', NULL),
    (1, 'Clara Souza', NULL);

INSERT INTO emprestimos(id_usuario, id_exemplar, id_pessoa, data_emprestimo, data_prevista, data_devolucao, nota)
VALUES
    (1, 2, 1, CURRENT_DATE-20, CURRENT_DATE-10, CURRENT_DATE-8, 'Histórico'),
    (1, 2, 2, CURRENT_DATE-8, CURRENT_DATE-1, NULL, 'Em atraso'),
    (1, 4, 1, CURRENT_DATE-3, NULL, NULL, 'Sem prazo'),
    (1, 3, 3, CURRENT_DATE-30, NULL, CURRENT_DATE-5, 'Antes da baixa');

INSERT INTO emprestimos(id_usuario, id_exemplar, id_pessoa, data_emprestimo, cancelado_em, motivo_cancelamento)
VALUES
    (1, 1, 3, CURRENT_DATE-4, now(), 'Desistência');

UPDATE pessoas_emprestimo
    SET arquivado_em = now()
    WHERE id_pessoa = 3;

INSERT INTO rascunhos_emprestimo(id_usuario, payload)
VALUES
    (1, jsonb_build_object('id_exemplar', 1, 'id_pessoa', 1, 'data_emprestimo', CURRENT_DATE));

INSERT INTO rascunhos_devolucao_multipla(id_usuario, payload)
VALUES
    (1, jsonb_build_object('selecionados', jsonb_build_array(2, 3), 'data_geral', CURRENT_DATE, 'datas_individuais', '{}'::JSONB, 'nota', '', 'etapa', 'formulario'));

INSERT INTO operacoes_idempotentes(id_usuario, chave, tipo, estado, hash_requisicao, resultado)
VALUES
    (1, 'demo-001', 'novo_emprestimo', 'concluida', 'demo', '{"id_emprestimo":2}');

INSERT INTO avisos_conta(id_usuario, tipo, estado, referencia_tipo, referencia_id)
VALUES
    (1, 'emprestimo', 'resolvido', 'emprestimo', 2),
    (1, 'rascunho', 'resolvido', 'rascunho_emprestimo', 1);

-- ==================================================
-- 02. CARGA COMPLEMENTAR (10 CONTAS FICTÍCIAS)
-- ==================================================
-- Uma pequena biblioteca por conta, para testar isolamento e garantir
-- ao menos dez linhas inclusive nas tabelas com relação 1:1.
-- generate_series(1, 10) produz os números de 1 a 10.
INSERT INTO usuarios (nome, email, senha_hash)
SELECT 'Leitor teste ' || n, 'leitor' || n || '@example.invalid', '!login-desabilitado!'
FROM generate_series(1, 10) AS g(n);

-- Segunda conta acessível para testar o isolamento entre bibliotecas.
UPDATE usuarios SET senha_hash = '$2b$10$UM8XXIILUDZ/rz2nrlO0xOUahFyYeq4wgMd29CFz1y3sXgHkeOvEi'
WHERE email = 'leitor1@example.invalid';

-- Cada conta recebe seu próprio catálogo de teste.
INSERT INTO autores (id_usuario, nome)
SELECT id_usuario, 'Autor fictício' FROM usuarios WHERE id_usuario <> 1;

INSERT INTO categorias (id_usuario, nome)
SELECT id_usuario, 'Ficção' FROM usuarios WHERE id_usuario <> 1;

INSERT INTO editoras (id_usuario, nome)
SELECT id_usuario, 'Editora fictícia' FROM usuarios WHERE id_usuario <> 1;

INSERT INTO obras (id_usuario, titulo)
SELECT id_usuario, 'Caderno de histórias ' || id_usuario FROM usuarios WHERE id_usuario <> 1;

INSERT INTO obra_autores (id_usuario, id_obra, id_autor)
SELECT o.id_usuario, o.id_obra, a.id_autor
FROM obras o JOIN autores a USING (id_usuario)
WHERE o.id_usuario <> 1;

INSERT INTO obra_categorias (id_usuario, id_obra, id_categoria)
SELECT o.id_usuario, o.id_obra, c.id_categoria
FROM obras o JOIN categorias c USING (id_usuario)
WHERE o.id_usuario <> 1;

INSERT INTO livros (id_usuario, id_obra, id_editora, titulo, formato, destino, total_paginas)
SELECT o.id_usuario, o.id_obra, e.id_editora, o.titulo, 'fisico', 'estante', 120
FROM obras o JOIN editoras e USING (id_usuario)
WHERE o.id_usuario <> 1;

-- O trigger reserva o código; não inserir em codigos_exemplares diretamente.
INSERT INTO exemplares (id_usuario, id_livro, codigo)
SELECT id_usuario, id_livro, 'TESTE-' || id_usuario
FROM livros WHERE id_usuario <> 1;

-- Leitura e uma sessão em finalização por conta.
INSERT INTO leituras (id_usuario, id_livro, numero, status, maior_pagina, data_inicio)
SELECT id_usuario, id_livro, 1, 'em_andamento', 10, CURRENT_DATE - 5
FROM livros WHERE id_usuario <> 1;

INSERT INTO sessoes_leitura (id_usuario, id_leitura, estado, inicio, fim, duracao_segundos, pagina_inicial, progresso_anterior)
SELECT id_usuario, id_leitura, 'finalizando', CURRENT_DATE - 1 + TIME '14:00',
       CURRENT_DATE - 1 + TIME '14:15', 900, 10, 10
FROM leituras WHERE id_usuario <> 1;

INSERT INTO segmentos_sessao (id_usuario, id_sessao, inicio, fim)
SELECT id_usuario, id_sessao, inicio, fim FROM sessoes_leitura WHERE id_usuario <> 1;

INSERT INTO rascunhos_finalizacao_sessao (id_usuario, id_sessao, payload)
SELECT id_usuario, id_sessao, '{"pagina_final":20}'::jsonb
FROM sessoes_leitura WHERE id_usuario <> 1;

INSERT INTO registros_paginas (id_usuario, id_leitura, data, quantidade, origem, pagina_inicial, pagina_final)
SELECT id_usuario, id_leitura, CURRENT_DATE - 5, 10, 'manual', 0, 10
FROM leituras WHERE id_usuario <> 1;

-- Objetivo sem prazo, com filtros de autor e categoria.
INSERT INTO objetivos (id_usuario, nome, tipo, meta, periodo, data_inicio, metodo_paginas, retroativo)
SELECT id_usuario, 'Ler 100 páginas', 'paginas', 100, 'sem_prazo', CURRENT_DATE - 5, 'registros', TRUE
FROM usuarios WHERE id_usuario <> 1;

INSERT INTO objetivo_ciclos (id_usuario, id_objetivo, inicio, fim, meta, realizado)
SELECT id_usuario, id_objetivo, data_inicio, data_fim, meta, 10
FROM objetivos WHERE id_usuario <> 1;

INSERT INTO objetivo_autores (id_usuario, id_objetivo, id_autor)
SELECT o.id_usuario, o.id_objetivo, a.id_autor
FROM objetivos o JOIN autores a USING (id_usuario) WHERE o.id_usuario <> 1;

INSERT INTO objetivo_categorias (id_usuario, id_objetivo, id_categoria)
SELECT o.id_usuario, o.id_objetivo, c.id_categoria
FROM objetivos o JOIN categorias c USING (id_usuario) WHERE o.id_usuario <> 1;

INSERT INTO pessoas_emprestimo (id_usuario, nome)
SELECT id_usuario, 'Contato fictício' FROM usuarios WHERE id_usuario <> 1;

-- Cada empréstimo gera automaticamente um evento de auditoria.
INSERT INTO emprestimos (id_usuario, id_exemplar, id_pessoa, data_emprestimo, data_prevista)
SELECT e.id_usuario, e.id_exemplar, p.id_pessoa, CURRENT_DATE - 2, CURRENT_DATE + 5
FROM exemplares e JOIN pessoas_emprestimo p USING (id_usuario) WHERE e.id_usuario <> 1;

-- Rascunho inicial sem exemplar escolhido (o exemplar está emprestado).
INSERT INTO rascunhos_emprestimo (id_usuario, payload)
SELECT id_usuario, jsonb_build_object('id_pessoa', id_pessoa, 'data_emprestimo', CURRENT_DATE)
FROM pessoas_emprestimo WHERE id_usuario <> 1;

INSERT INTO rascunhos_devolucao_multipla (id_usuario, payload)
SELECT id_usuario, jsonb_build_object('selecionados', jsonb_build_array(id_emprestimo),
       'data_geral', CURRENT_DATE, 'datas_individuais', '{}'::jsonb, 'nota', '', 'etapa', 'formulario')
FROM emprestimos WHERE id_usuario <> 1;

INSERT INTO operacoes_idempotentes (id_usuario, chave, tipo, estado, hash_requisicao, resultado)
SELECT id_usuario, 'teste-001', 'novo_emprestimo', 'concluida', 'teste',
       jsonb_build_object('id_emprestimo', id_emprestimo)
FROM emprestimos WHERE id_usuario <> 1;

INSERT INTO avisos_conta (id_usuario, tipo, estado, referencia_tipo, referencia_id)
SELECT id_usuario, 'rascunho', 'pendente', 'rascunho_emprestimo', id_rascunho
FROM rascunhos_emprestimo WHERE id_usuario <> 1;

COMMIT;

-- ==================================================
-- 03. CONFERÊNCIA DA CARGA (não altera dados)
-- ==================================================
SELECT 'usuarios' AS tabela, count(*) AS registros FROM usuarios
UNION ALL
SELECT 'autores' AS tabela, count(*) AS registros FROM autores
UNION ALL
SELECT 'categorias' AS tabela, count(*) AS registros FROM categorias
UNION ALL
SELECT 'editoras' AS tabela, count(*) AS registros FROM editoras
UNION ALL
SELECT 'obras' AS tabela, count(*) AS registros FROM obras
UNION ALL
SELECT 'obra_autores' AS tabela, count(*) AS registros FROM obra_autores
UNION ALL
SELECT 'obra_categorias' AS tabela, count(*) AS registros FROM obra_categorias
UNION ALL
SELECT 'livros' AS tabela, count(*) AS registros FROM livros
UNION ALL
SELECT 'leituras' AS tabela, count(*) AS registros FROM leituras
UNION ALL
SELECT 'sessoes_leitura' AS tabela, count(*) AS registros FROM sessoes_leitura
UNION ALL
SELECT 'segmentos_sessao' AS tabela, count(*) AS registros FROM segmentos_sessao
UNION ALL
SELECT 'rascunhos_finalizacao_sessao' AS tabela, count(*) AS registros FROM rascunhos_finalizacao_sessao
UNION ALL
SELECT 'registros_paginas' AS tabela, count(*) AS registros FROM registros_paginas
UNION ALL
SELECT 'objetivos' AS tabela, count(*) AS registros FROM objetivos
UNION ALL
SELECT 'objetivo_ciclos' AS tabela, count(*) AS registros FROM objetivo_ciclos
UNION ALL
SELECT 'objetivo_autores' AS tabela, count(*) AS registros FROM objetivo_autores
UNION ALL
SELECT 'objetivo_categorias' AS tabela, count(*) AS registros FROM objetivo_categorias
UNION ALL
SELECT 'codigos_exemplares' AS tabela, count(*) AS registros FROM codigos_exemplares
UNION ALL
SELECT 'exemplares' AS tabela, count(*) AS registros FROM exemplares
UNION ALL
SELECT 'pessoas_emprestimo' AS tabela, count(*) AS registros FROM pessoas_emprestimo
UNION ALL
SELECT 'emprestimos' AS tabela, count(*) AS registros FROM emprestimos
UNION ALL
SELECT 'emprestimo_eventos' AS tabela, count(*) AS registros FROM emprestimo_eventos
UNION ALL
SELECT 'rascunhos_emprestimo' AS tabela, count(*) AS registros FROM rascunhos_emprestimo
UNION ALL
SELECT 'rascunhos_devolucao_multipla' AS tabela, count(*) AS registros FROM rascunhos_devolucao_multipla
UNION ALL
SELECT 'operacoes_idempotentes' AS tabela, count(*) AS registros FROM operacoes_idempotentes
UNION ALL
SELECT 'avisos_conta' AS tabela, count(*) AS registros FROM avisos_conta
ORDER BY tabela;
