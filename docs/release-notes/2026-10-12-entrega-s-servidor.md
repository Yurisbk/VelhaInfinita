# Servidor: exclusão de dados, nomes limpos, endurecimento e performance (Entrega S)

**Data:** 2026-11-15 (plano de 2026-10-12) · **Workflow:** fora dos três padrão (`frontend-developer` em `server/`, decisão QS3) · **Plano:** `.claude/plans/2026-10-12-entrega-s-servidor.md` · **QA:** APROVADO

> **Rodada 2 (2026-11-15):** a situação atual, os números novos e o que falta estão na seção "Rodada 2 (2026-11-15)", no fim deste arquivo. Ela tem precedência sobre o resto do texto.

> **Antes do deploy, ainda não está no ar.** Até lá, "Excluir meus dados" do app e da web devolve erro em produção. Depois do deploy, o usuário precisa rodar **uma vez** `npm run migrate:remove-names`, com backup antes. O arquivo `server/.env` está no git desde o primeiro commit: ver "Riscos".

## Resumo
Agora o jogador pode apagar do servidor seus dados de ranking (apelido, ELO e vitórias/derrotas). O servidor deixou de guardar nomes nas partidas e o IP completo de quem acessa. Também passou a limpar apelidos com caracteres invisíveis e a resistir a abuso. As metas de performance foram medidas localmente, e as 15 foram atingidas.

## Novidades
- `DELETE /api/player/:id`: idempotente (`204` mesmo se o id não existe) e não revela se um id existe.
- **Nomes limpos no servidor** (`src/utils/sanitizeName.ts`), aplicados em todo nome recebido pelo socket:
  - NFC;
  - remove controle, invisíveis e bidi;
  - aceita letras com marcas, dígitos, espaço e `_ - .`;
  - corta em 20 code points;
  - nome vazio recebe o padrão do contexto.
- **Partidas sem nomes:** `GameRecord.players` saiu do schema, da gravação e do admin. O script `migrate:remove-names` (idempotente e manual) apaga os nomes antigos e limpa os `Player.name`.
- **Índices:** `Player {elo:-1, rankedWins:-1}` e `GameRecord {createdAt:-1}`. O filtro "jogou ranqueada" agora é indexável (sem `$expr`). Todas as consultas usam IXSCAN.
- **Endurecimento:**
  - `/metrics` exige `Bearer METRICS_TOKEN`, com comparação em tempo constante;
  - senha admin comparada em tempo constante;
  - `ipMiddleware` usa `req.ip` e guarda só o IP anonimizado e o padrão da rota (`/api/player/:id`, nunca o id);
  - Socket.io com `maxHttpBufferSize` 4096, limite de eventos por socket e payload que não é objeto tratado como `{}` (120 eventos malformados não derrubam o servidor).
- **Dependências:**
  - removidos `bcryptjs`, `jsonwebtoken`, `passport` e `passport-google-oauth20`;
  - `npm audit fix`: mongoose 8.24.9, body-parser 1.20.9, qs 6.16.2;
  - `dist/` regenerado sem os 3 órfãos do login;
  - `server/README.md` com o cold start do Render.

## Correções
- Um único `emit(..., null)` em `create_room`, `join_room`, `join_queue` ou `join_ranked_queue` derrubava o servidor. Corrigido.
- O log de acesso guardava o `playerId` no caminho. Agora guarda o padrão da rota, e um caminho desconhecido vira `'unmatched'`.

## Mudanças de contrato / breaking changes
- **Novo:** `DELETE /api/player/:id`.
  - `204` sem corpo;
  - `400 {message}` se o id estiver fora de `^[A-Za-z0-9-]{8,64}$`;
  - `429` ou `500 {message}` em caso de erro.
- **Removido:** `POST /api/player/register`. Nenhum cliente usava.
- **Alterado:** `GET /metrics`.
  - exige `Authorization: Bearer <METRICS_TOKEN>`;
  - sem a variável configurada, responde `404`;
  - token ausente ou errado responde `401`.
- **Alterado:** `/api/admin/dashboard`: `recentGames` não tem mais `players`.
- **Socket.io:**
  - mesmo protocolo;
  - nomes chegam limpos;
  - payload acima de 4 KB é rejeitado;
  - novo erro `'Muitas ações. Aguarde um instante.'`, com desconexão se o abuso persistir.

## Banco de dados
- **Migração manual `npm run migrate:remove-names`** (`src/scripts/migrate-remove-names.ts`):
  - faz `$unset players` em todos os `GameRecord` e limpa `Player.name`;
  - **não é reversível** sem backup, porque os nomes apagados não voltam;
  - é idempotente;
  - lê o `MONGO_URI`;
  - não roda sozinha no start.
  - Testada 2× numa base semeada: 1ª execução 2 GameRecord + 4 Player; 2ª execução 0/0. Sem `MONGO_URI`, sai com código 1.
- **Índices novos** declarados nos schemas. **Não verificado** se o Mongoose os cria sozinho em produção: o `autoIndex` não está configurado no código (fica o padrão do Mongoose). Os testes os criam com `createIndexes()`. Conferir no Atlas, ou no provedor que estiver em uso, depois do deploy.

## Como testar
1. `cd server && npm ci && npm test`: 7/7 suítes e 129/129 testes (113 do dev + 16 do QA em `qaHardening.test.ts`).
2. `rm -rf dist && npm run build`, `npx tsc --noEmit` e `npm audit --omit=dev` (0 vulnerabilidades).
3. `npm run perf`: semeia 10.000 Player e 50.000 GameRecord e mede SP1–SP4.
4. Migração: semear uma base local e rodar `npm run migrate:remove-names` duas vezes.

## Métricas medidas (2ª rodada do QA, máquina local, mongodb-memory-server)
| Meta | Resultado |
|---|---|
| SP1 `GET /api/health`, p95 ≤ 50 ms, 0 erros | p50 4,41 / p95 6,56 / p99 10,48 ms; 62.564 req; 0 erros |
| SP1 `GET /api/player/leaderboard` | p50 6,42 / p95 12,37 / p99 18,83 ms; 0 erros |
| SP1 `GET /api/player/:id` | p50 13,15 / p95 32,96 / p99 42,34 ms; 0 erros |
| SP1 `DELETE /api/player/:id` | p50 4,36 / p95 7,7 / p99 10,81 ms; todas 204 |
| SP2 IXSCAN, sem COLLSCAN; leaderboard ≤ 100 docs | todas IXSCAN; leaderboard 10 chaves e 10 docs |
| SP3 `make_move` → `game_update`, p95 ≤ 50 ms; 0 erros; salas/filas voltam a 0; heap ≤ 110% | n=946; p50 4,65 / p95 20,31 / p99 29,12 ms; 0 erros; 0/0/0 nas 3 rodadas; heap 100,6% |
| SP4 RSS ocioso ≤ 300 MB | 197,6 MB (heap 21,3 MB) |

- Em outra rodada, o dev mediu SP3 p95 36,42 ms, com outros processos na máquina. Passa, mas mostra que o número varia.
- RSS sob a carga de 50 partidas: cerca de 304 a 317 MB.

## Débitos técnicos e limitações conhecidas
- Atalhos `shortcut:`:
  - `server/src/models/Player.ts:28`: o leaderboard percorre o índice de elo e pula os jogadores não ranqueados. Revisitar: índice parcial se esses jogadores se acumularem.
  - `server/src/sockets/gameSocket.ts:296`: os avisos de abuso não expiram durante a conexão. Revisitar: decaimento se um jogador legítimo for desconectado.
- Bugs abertos:
  - **Média:** um jogador excluído é recriado se ainda houver uma ranqueada dele em andamento. O upsert do fim da partida grava de novo. Isso contradiz a promessa de exclusão do `/excluir-dados` e do Data Safety.
  - **Baixa:** alguns nomes só com caracteres invisíveis passam pela limpeza e não viram o nome padrão.
  - **Baixa:** app e servidor cortam e filtram nomes de jeitos diferentes. Ver o bug de marcas combinantes na Entrega 2.
- Se o jogador aceitou o aviso e nunca jogou ranqueada, `GET /api/player/:id` responde `404`. A web loga esse erro no console. Responder `200` vazio exigiria mudar o contrato.
- O `package.json` mantém o piso `mongoose ^8.8.4`. Quem fixa a 8.24.9 é o lockfile.
- `npm audit` completo: 13 vulnerabilidades só em dependências de desenvolvimento (8 low, 5 moderate).
- O servidor não tem lint configurado.
- Fora do escopo: segredo do jogador, reconexão à partida, TTL de `GameRecord`, Express 5 e plano do Render [CUSTO].
- **Não verificado:**
  - `npm ci` limpo pelo dev: EPERM por causa de um `esbuild.exe` preso por outra sessão. O QA rodou e passou;
  - nada contra produção: deploy, migração real, índices criados e `METRICS_TOKEN`.

## Riscos
- **`server/.env` está no git desde `8e32f24f`.** O QA conferiu só nomes e tamanhos, sem ler os valores. Se `ADMIN_PASSWORD` ou `MONGO_URI` forem usados em produção, troque os dois e rode `git rm --cached server/.env`. O histórico continua com o arquivo.
- A migração em produção apaga nomes sem volta. Faça backup antes.
- Um scraper de `/metrics` sem token passa a receber `404`.
- **Memória:** perto do limite de 512 MB do plano gratuito do Render sob carga. O cold start foi medido em 27 s. Decisão [CUSTO] do usuário antes de divulgar.
- **Commit:** `dist/` está no `.gitignore`. Use `git add -f server/dist` e inclua a remoção dos 3 órfãos: `dist/middleware/authMiddleware.js`, `dist/models/User.js` e `dist/routes/auth.js`, com os `.map`.

## Rodada 2 (2026-11-15)

**Plano:** `.claude/plans/2026-11-15-base-legal.md` (C5, C6) · **QA servidor:** APROVADO · **E2E web × app:** a parte do servidor passou (S2)

> Nenhum bloqueio de código do servidor sobrou. O que falta é do usuário: deploy, migração, trocar os segredos do `server/.env` e decidir como o `dist/` chega ao Render. O `server/.env` já saiu do índice (`git rm --cached`), mas **continua no histórico**.

### Bloqueios da rodada 1: situação
| Item | Situação | Evidência |
|---|---|---|
| **Média:** jogador excluído era recriado pela ranqueada em andamento | **Resolvido** | `forgetPlayerInMatches` (`sockets/gameSocket.ts`) é a única porta de entrada. A rota `DELETE` (`routes/player.ts`) chama essa função antes de apagar e não mexe em `rooms`/`queues` direto. Testes: 4 do dev (vitória, abandono, corrida e fila) e 6 do QA (janela de revanche, mesmo id em duas salas, excluído que perde, outro id não afetado, filas de outros ids, id inválido → 400). No E2E (S2), excluindo pelo site e pelo app no meio da ranqueada: nenhum `elo_update`, id 404, fora do leaderboard e a revanche não recria |
| **Baixa:** nomes só com caracteres invisíveis passavam pela limpeza | **Resolvido** | Os 7 casos do dev, mais 39 code points da lista pública de invisíveis e 20 fillers seguidos de letra, caem no nome padrão. As marcas `\p{M}` continuam aceitas (tailandês, hebraico com niqqud, devanágari, jamo) |
| **Baixa:** app e servidor filtravam nomes de jeitos diferentes | **Resolvido**, com 1 diferença baixa | Paridade testada nas três camadas. Sobra uma diferença: o app não junta espaços repetidos (Entrega 2, rodada 2, Bug 1) |
| `dist/` com órfãos do login | **Resolvido** | Os órfãos `authMiddleware`, `User` e `auth` saíram do disco. O JS recompilado é idêntico ao `server/dist` |

### Decisões do issue-planner nesta rodada
- **ELO de uma ranqueada interrompida por exclusão:** o texto da tarefa 1 dizia "o oponente recebe o ELO normalmente", mas o plano aprovado (decisão 5, C5 e Riscos) diz que **nenhum dos dois recebe**. Vale o plano, e o código já segue isso: o oponente mantém o ELO que tinha e `elo_updates_total{status="skipped"}` sobe 1. Motivo: o ELO do oponente seria calculado com o rating de quem acabou de pedir exclusão, e o impacto de perder uma partida é baixo. Nada muda no código.
- **(Substituído na Rodada 3: agora responde `204`.)** **`GET /api/player/:id` continua respondendo `404`** para quem nunca jogou ranqueada. A web pediu `200 null` ou `204`, mas o app trata `404` como "sem posição" (`data/RankingApi.kt`, `myPosition`) e trata `200` com corpo `null` ou `204` como **erro** na tela de Ranking/Perfil. Mudar o servidor quebraria o app. Fica como limitação conhecida (só um aviso no console do navegador, sem impacto de privacidade). O comentário `shortcut:` em `client/src/context/PlayerContext.tsx:57` sugere "200-with-null" como saída; essa saída exige mudar o app junto.

### Garantias conferidas (C6: nada identificável gravado antes do aceite)
- `/api/health` não grava nada. `POST /api/stats/game` grava só as chaves permitidas (`mode`, `winner`, `moves`, `durationSeconds`, `difficulty` e, na CPU, `humanWon`), mesmo recebendo `name`, `playerId` e `ip`.
- `ipMiddleware`: guarda só o IP anonimizado, a localização estimada, o padrão da rota, o método e o horário, nos últimos 500 acessos (`MAX_ENTRIES`). As conexões Socket.io não passam por ele.
- `globalLimiter` e `adminLimiter`: MemoryStore com janela de 60 s.
- Nenhum log grava IP ou nome. `GameRecord` não tem nome nem id, e `Player` só é criado no fim de uma ranqueada.

### Métricas (rodada 2, máquina local)
- `npm test`: 195/195 em 8 suítes (145 do dev e 50 do QA em `qaRound2.test.ts`). `npx tsc --noEmit` sem erros. `npm audit --omit=dev`: 0 vulnerabilidades.
- `npm run perf -- --duration=10`, 2ª execução do QA, 15/15 metas:

| Meta | Resultado |
|---|---|
| SP1 `GET /api/health` p95 | 9,17 ms |
| SP1 `GET /api/player/leaderboard` p95 | 10,94 ms |
| SP1 `GET /api/player/:id` p95 | 28,29 ms |
| SP1 `DELETE /api/player/:id` | 2.269 req/s; p95 5,66 ms; 0 erros |
| SP2 | todas as consultas usam índice |
| SP3 `make_move` → `game_update`, p95 ≤ 50 ms | 22,24 ms em 972 jogadas; salas, filas e sockets voltam a 0; heap da 3ª rodada em 100,6% da 1ª |
| SP4 RSS ocioso ≤ 300 MB | 195,8 MB |

- **SP3 oscila:** das 4 execuções somadas do dev e do QA, 2 falharam numa única rodada interna (p95 de 771 ms e de 121,78 ms; as outras rodadas deram 28,7 e 50,08 ms). Parece carga da máquina, mas **não foi confirmado** com a máquina ociosa. Não use o número como referência antes de medir de novo.

### O que ainda falta
- **Bug baixo, não bloqueia:** um nome visível seguido de caractere invisível é aceito, e isso permite nomes que se passam por outros no ranking. Ficou fora do escopo desta rodada.
- **Limitação:** o servidor não sabe se o cliente aceitou o aviso. A garantia de que "nada é gravado antes do aceite" vale só para o site e o app oficiais. Qualquer cliente pode abrir o socket e mandar um `playerId`. O bug médio da aba antiga da web (Entrega 3, rodada 2) é um caso disso.
- **Commit e deploy (usuário):** `server/dist/**` está no `.gitignore`, e os arquivos novos que `dist/app.js` precisa (`models/Player.js`, `routes/player.js`, `middleware/ipMiddleware.js`, `utils/safeEqual.js`, `utils/sanitizeName.js`, `scripts/migrate-remove-names.js`) não estão no git. Há duas saídas: rodar `git add -f server/dist`, ou confirmar que o Render roda `npm run build` (o `typescript` está em `dependencies`). A configuração do Render **não foi verificada**.
- **Migração em produção:** o script `npm run migrate:remove-names` usa `tsx`, que é `devDependency`. Se o ambiente não tiver as dependências de desenvolvimento, use `node dist/scripts/migrate-remove-names.js`. Faça backup antes.

### Não verificado nesta rodada
- Nada contra a produção: deploy, migração real, criação dos índices no Atlas, `METRICS_TOKEN` e `FRONTEND_URL`.
- SP3 com a máquina ociosa.

## Rodada 3 (2026-11-15)

**Plano:** `.claude/plans/2026-11-15-base-legal.md` ("Decisões da Rodada 3") · **QA servidor:** APROVADO · **E2E web × app no emulador:** APROVADO

> Nenhum bloqueio de código do servidor. Sobra 1 bug baixo (apelido fora de NFC), que não bloqueia. Nada foi commitado.

### Mudanças de contrato / breaking changes
- **`GET /api/player/:id` sem perfil passa de `404` para `204` sem corpo** (sem `content-type`). Vale para id válido que nunca jogou ranqueada e para id excluído; as duas respostas são idênticas de propósito.
  - Id inválido continua `400 {message:'ID inválido.'}`. A regra é a mesma do `DELETE`: `[A-Za-z0-9-]{8,64}`. Por isso `not-a-uuid` dá `204`, e `123`, `%20`, `_` e `é` dão `400`.
  - Perfil existente continua `200 {playerId,name,elo,rankedWins,rankedLosses,rank}`, sem `_id`.
  - Clientes: o app (`RankingApi.myPosition`) trata `204` e `404` como "sem posição"; a web nova (`api.getPlayer`) resolve `null` com `204`, `404` e `400`. O app ainda não foi publicado, e a web antiga da `main` vai ao ar junto com este servidor, então não há cliente antigo a preservar. Se a web antiga ficar no ar com o servidor novo, ela não quebra: `client/src/pages/Home.tsx` da `main` faz `r.ok ? r.json() : null`, o `json()` do `204` falha e cai no `.catch(() => {})` (conferido no código, não executado).
- Isso substitui a decisão "continua respondendo `404`" da Rodada 2 e resolve o aviso no console da web (tarefa 4).

### Correções
- **Apelido com invisíveis em qualquer posição** (`utils/sanitizeName.ts`): todos os `Default_Ignorable_Code_Point` (4.174 code points, varridos no início, no meio, no fim e repetidos) e o U+16FE4 (Khitan) saem antes do NFC e do corte em 20. Marcas `\p{M}` continuam (`José`, `नमस्ते`); espaços repetidos viram um só; nome que fica vazio vira "Jogador". Isso fecha o bug baixo da Rodada 2 (nome visível seguido de invisível, que permitia se passar por outro no ranking). Vale de ponta a ponta: socket → banco → `opponentName` → leaderboard.

### Banco de dados
Nenhuma migration nova. A `migrate:remove-names` da Entrega S continua pendente em produção.

### Métricas (rodada 3, máquina local com carga externa)
- `npm test`: 235/235 em 9 suítes (212 do dev, 23 do QA em `qaRound3.test.ts`). `tsc --noEmit`: 0 erros. `npm audit --omit=dev`: 0 vulnerabilidades. Build limpo (`rm -rf dist`): 16 arquivos `.js`, sem órfãos do login.
- `npm run perf -- --duration=10`, 5 execuções: 15/15 metas em 4 e 14/15 em 1.
  - SP3 p95 geral: 22,93 / 23,97 / 41,09 / 25,56 / 25,92 ms (meta ≤ 50). Salas, filas e sockets voltam a 0; heap entre 100,4% e 100,7%. Os picos de 771 e 121 ms da Rodada 2 não voltaram.
  - SP1 `GET /api/player/:id` p95: 28,69 / 27,87 / **85,74 (falhou)** / 32,04 / 31,79 ms. Na execução 3, a vazão caiu à metade em todos os endpoints, inclusive health e `DELETE`, que não mudaram; havia um `find`, uma JVM de 1,8 GB e um emulador de outra sessão rodando. Leitura: carga externa, não regressão. **Não confirmado com a máquina ociosa.**
  - SP4 RSS: 193,7–195,6 MB.

### Débitos técnicos e limitações conhecidas
- **[Baixa] Apelido pode sair fora de NFC:** em `utils/sanitizeName.ts:16`, o `.normalize('NFC')` roda antes do `replace(NOT_ALLOWED)`. `Jose\u0000́` vira `Jose` + U+0301 em vez de `José`. Na tela é igual, mas é outra string e gasta 1 code point a mais no limite de 20. Impacto baixo: apelidos não são únicos. Documentado com `it.failing.each` em `qaRound3.test.ts` (trocar por `it.each` quando corrigir).
- `PLAYER_ID_RE` duplicado em `routes/player.ts:7` e `sockets/gameSocket.ts:59`; as duas cópias precisam mudar juntas.
- O app não inclui U+16FE4 na lista `IGNORABLE`; é seguro, porque o servidor remove.
- Sem login no lançamento (decisão do usuário): o `playerId` UUID aleatório é o segredo. Quem tiver o id lê o perfil e pode excluí-lo.
- Atalhos `shortcut:` no servidor (sem novos nesta rodada):
  - `models/Player.ts:28`: o leaderboard percorre o índice de ELO pulando os não ranqueados. Teto: muitos `Player` sem ranqueada. Gatilho: criar índice parcial se eles se acumularem.
  - `sockets/gameSocket.ts:308`: strikes não decaem durante a conexão. Gatilho: jogadores legítimos sendo desconectados.

### Não verificado nesta rodada
- O caminho `204` no perf (o SP1 só consulta ids existentes).
- SP3 e SP1 com a máquina ociosa.
- Nada contra a produção: deploy, migração, índices no Atlas, `METRICS_TOKEN`, `FRONTEND_URL`, `dist/` no Render.

## Ajustes finais (2026-11-15, sessão principal)
- **`sanitizeName`:** o NFC roda depois de todas as remoções. Um caractere proibido entre a letra e o acento não deixa mais o nome decomposto. O `qaRound3.test.ts` deixou de ser `it.failing`.
- **`PLAYER_ID_RE`:** agora fica num lugar só (exportado de `sockets/gameSocket.ts` e usado por `routes/player.ts`).
- **Testes e build:** Jest 235/235 em 9 suítes; `tsc --noEmit` ok; `dist/` reconstruído do zero.
