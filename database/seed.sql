-- ==================================================
-- 01. DADOS DEMONSTRATIVOS
-- ==================================================


BEGIN;

SET TIME ZONE 'America/Sao_Paulo';

INSERT INTO usuarios(nome, email, senha_hash)
VALUES
    ('Conta demonstrativa', 'demo@example.invalid', '!login-desabilitado!');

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

INSERT INTO obra_autores
VALUES
    (1, 1, 1),
    (1, 2, 2),
    (1, 3, 3);

INSERT INTO obra_categorias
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

INSERT INTO objetivo_categorias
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

COMMIT;
