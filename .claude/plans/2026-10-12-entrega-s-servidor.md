# Plano: Entrega S — Servidor (Node) para publicação segura, conforme Play e com performance

**Status:** PRÉ-APROVADO pelo usuário ("já vou deixar minha aprovação da entrega e do plano"; DoD: "projeto seguro, seguindo as regras da playstore e com performance") · 2026-10-12
**Workflow:** fora dos três workflows padrão — executado pelo `frontend-developer` (TypeScript) com instruções explícitas de Express/Mongoose/Jest, decisão QS3 da Entrega 2.
**Branch:** `feat/android-app` (contém `fix/telas-ranking-metricas`, ainda não mergeada) · **sem commit/push** (a sessão principal commita e faz merge no fim de tudo).
**Repo:** `C:\Users\deskt\Documents\Repos\TicTacToeInfinite` — mexer **só em `server/`**.
**Relacionados:** `.claude/plans/2026-10-11-android-app-port-ranking.md` (Entrega 1), `.claude/plans/2026-10-12-android-monetizacao-publicacao.md` (Entrega 2; contrato do DELETE e QS1–QS8).

## Objetivo
Fechar os bloqueios de publicação que dependem do servidor (exclusão de dados exigida pelo Play/LGPD, nomes fora do `GameRecord`, sanitização de nomes) e endurecer segurança e performance do servidor com metas medidas.

## Fora do escopo
Segredo do jogador (descartado na QS1); reconexão à partida (pós-lançamento); verificação de compra no servidor; monetização web e páginas `/privacidade`/`/excluir-dados` (Entrega 3); mudança de hospedagem/plano do Render (ver "Decisão de custo"); TTL/expurgo de `GameRecord`; Express 5; qualquer mudança em `client/` ou `mobile/`.

## Fatos levantados no código
- `GameRecord.players` guarda nomes de todas as partidas online (`sockets/gameSocket.ts` → `recordFinishedGame`); exibido no admin (`routes/admin.ts`, `recentGames`), a UI (`client/src/pages/AdminDashboard.tsx`) só declara o tipo, não renderiza.
- Nomes só passam por `trim().slice(0, 20)` (`cleanName` em `gameSocket.ts`, `/register` em `routes/player.ts`).
- `POST /api/player/register` não é chamado por web nem app — escrita anônima sem uso (spam de documentos).
- Leaderboard e `rank` filtram com `$expr` (`rankedWins + rankedLosses > 0`) e ordenam por `elo` **sem índice em `elo`**; só `playerId` tem índice (único).
- `/metrics` (Prometheus) é público.
- Senha admin comparada com `!==` (não constante no tempo).
- `ipMiddleware` usa o 1º valor de `X-Forwarded-For` (falsificável pelo cliente; o rate limit já usa `req.ip` com `trust proxy 1`) e guarda **IP bruto** em memória (últimas 500 requisições), embora o admin só mostre o anonimizado.
- Socket.io sem limite de eventos por socket e com `maxHttpBufferSize` padrão (1 MB).
- Dependências do login removido continuam no `package.json`: `bcryptjs`, `jsonwebtoken`, `passport`, `passport-google-oauth20` (+ `@types/*`).
- `server/dist` é rastreado no git **apesar** de `dist/` no `.gitignore`, e contém arquivos órfãos do login removido: `dist/middleware/authMiddleware.js`, `dist/models/User.js`, `dist/routes/auth.js`.
- Testes: Jest + ts-jest + supertest + `mongodb-memory-server` (`src/__tests__/security.test.ts`, `matchmaking.test.ts`, `gameLogic.test.ts`); `security.test.ts` testa `/register`.

## Decisões (pela recomendação do issue-planner, dentro da pré-aprovação)
1. **`DELETE /api/player/:id`** conforme contrato da Entrega 2 (abaixo).
2. **`GameRecord` sem nomes:** o campo `players` sai do schema e do `recordFinishedGame`; o admin deixa de selecioná-lo. **Migração única e idempotente** (script manual) faz `$unset: { players: 1 }` em todos os `GameRecord` e sanitiza `Player.name` existentes.
3. **Sanitização de nomes no servidor** (mesma regra do app, M7.1): NFC; remove categorias Unicode `Cc`, `Cf` (inclui zero-width e bidi), `Zl`, `Zp`; remove tudo fora de letras (`\p{L}` + marcas `\p{M}`), dígitos (`\p{Nd}`), espaço e `_ - .`; colapsa espaços; trim; corta em 20 caracteres (por code point); vazio → fallback do contexto ("Jogador", "Jogador 1"…). Aplicada em **todo** nome que entra (socket) — função pura única, usada também pela migração.
4. **Remover `POST /api/player/register`** (sem uso, escrita anônima) e seus testes.
5. **Índices:** `Player { elo: -1, rankedWins: -1 }`; `GameRecord { createdAt: -1 }` (consultas do admin). Filtro de "jogou ranqueada" reescrito sem `$expr`: `{ $or: [{ rankedWins: { $gt: 0 } }, { rankedLosses: { $gt: 0 } }] }` (mesmo resultado, indexável).
6. **`/metrics` protegido:** exige `Authorization: Bearer <METRICS_TOKEN>`; sem `METRICS_TOKEN` no ambiente → `404`. Comparação em tempo constante. O painel `/admin` não depende de `/metrics` (lê o registry em memória).
7. **Senha admin** comparada em tempo constante (`crypto.timingSafeEqual` sobre SHA-256 dos dois lados) em `requireAdmin` e `/verify`.
8. **`ipMiddleware`:** usa `req.ip` (respeita `trust proxy 1`, não falsificável) e **não guarda IP bruto** — calcula geo e guarda só `anonymizedIp`, país/região/cidade, rota, método e horário (minimização LGPD).
9. **Socket.io endurecido:** `maxHttpBufferSize: 4096`; limite por socket (ex.: token bucket de 20 eventos/5 s): excedeu → `emit('error', 'Muitas ações. Aguarde um instante.')` e, se persistir (ex.: 3 estouros), `disconnect(true)`. Nada muda no protocolo para clientes normais.
10. **Dependências:** remover `bcryptjs`, `jsonwebtoken`, `passport`, `passport-google-oauth20` e os `@types` correspondentes; `npm audit --omit=dev` sem vulnerabilidade **high/critical** (corrigir com atualização compatível; se exigir major, reportar).
11. **`dist/` regenerado limpo:** apagar `server/dist` e rodar `npm run build`; os 3 órfãos somem. **Atenção sessão principal:** como `dist/` está no `.gitignore`, arquivos **novos** em `dist/` só entram no commit com `git add -f server/dist` — e os órfãos removidos precisam ir como remoção.
12. **Cold start do Render:** só documentado (medido: 27 s em 2026-10-11). Ver "Decisão de custo".

## Decisão de custo (marcar para o usuário — **[CUSTO]**)
O plano gratuito do Render dorme após inatividade: a primeira pessoa a abrir o app/web espera ~30 s para jogar online, e as salas em memória somem a cada sono/reinício. Opções: (a) manter gratuito (app e web já mostram "servidor acordando"); (b) plano pago sem sono (Render Starter, na faixa de US$ 7/mês — conferir preço atual); (c) "pinger" externo para não dormir (conta de terceiro e pode violar os termos do plano gratuito — não recomendado). **Recomendação: (a) agora; (b) antes de divulgar o app publicamente.** Não bloqueia a Entrega S.

## Contrato
**Novo:**
| Rota | Resposta | Observação |
|---|---|---|
| `DELETE /api/player/:id` | `204` sem corpo | apagou **ou** não existia (idempotente; não revela existência) |
| | `400 {message}` | `id` fora de `^[A-Za-z0-9-]{8,64}$` |
| | `429` / `500 {message}` | rate limit / erro |
Efeito: `Player.deleteOne({ playerId })` (apelido, ELO, V/D). Nenhum outro dado do servidor fica ligado ao `playerId` (`GameRecord` não tem `playerId` e, após a decisão 2, nem nomes). CORS: o pacote `cors` já permite `DELETE` para `FRONTEND_URL` (a web usará na Entrega 3) — confirmar em teste.

**Removido:** `POST /api/player/register`.
**Alterado:** `GET /metrics` → exige `Authorization: Bearer <METRICS_TOKEN>` (sem token configurado: `404`).
**Socket.io:** mesmo protocolo; nomes recebidos passam pela sanitização; novo erro `'Muitas ações. Aguarde um instante.'` em abuso.
**Sem mudança:** `GET /api/player/leaderboard`, `GET /api/player/:id`, `GET /api/health`, `/api/stats`, `/api/admin/*` (exceto o campo `players` sumir de `recentGames`).

## Tarefas — frontend-developer (em `server/` apenas)
**S1. Sanitização de nomes** — `src/utils/sanitizeName.ts` (função pura, decisão 3) usada em `cleanName` do socket e na migração. **Aceite:** testes Jest: acentos (`José`, `Ação`), `_ - .`, 20 caracteres exatos, corte em 21, emoji removido, `\u200B`, `\u202E`, `\u2066`, `\n`, `\t`, `\u0000`, só invisíveis → fallback, `<script>` → `script`, espaços múltiplos colapsados, nome com acento decomposto (NFD) normalizado.
**S2. `GameRecord` sem nomes + migração** — remover `players` do schema/escrita/admin; `src/scripts/migrate-remove-names.ts` + script npm `migrate:remove-names` (lê `MONGO_URI`; imprime contagens antes/depois; idempotente; **não roda sozinho no start**). **Aceite:** teste Jest com memory server: semear `GameRecord` com `players` e `Player` com nomes sujos → rodar a migração 2× → nenhum `players` restante, nomes sanitizados, segunda execução sem mudanças; partida online nova não grava nomes.
**S3. `DELETE /api/player/:id` + remoção do `/register`** — contrato acima; declarar a rota de forma que `leaderboard` continue funcionando. **Aceite:** supertest: 204 existente (documento some), 204 inexistente, 400 (curto, longo, caracteres inválidos), `GET /:id` → 404 depois; `POST /register` → 404; preflight CORS `OPTIONS` de `FRONTEND_URL` permite `DELETE`; testes antigos do `/register` removidos.
**S4. Índices e consultas** — decisão 5 nos schemas; filtro sem `$expr` no leaderboard, no `rank` e no admin. **Aceite:** teste Jest que roda `explain('executionStats')` nas consultas do leaderboard, do `rank`, de `findOne/deleteOne` por `playerId` e confirma `IXSCAN` (sem `COLLSCAN`) com ≥ 1000 jogadores semeados; resultados idênticos aos de antes (mesma ordem/top 10 e mesmo `rank`) num cenário semeado.
**S5. Endurecimento** — decisões 6, 7, 8 e 9. **Aceite:** supertest: `/metrics` sem env → 404; com env e sem/errado token → 401; com token → 200. Admin continua 401/200 como hoje. `ipMiddleware` não guarda IP bruto (teste chama `getRecentAccesses` e verifica ausência do campo `ip`) e ignora `X-Forwarded-For` forjado quando `trust proxy` não o valida. Socket: payload > 4 KB é rejeitado; rajada de eventos dispara o erro e, persistindo, desconecta; jogo normal (create/join/moves/rematch) não é afetado (os testes de `matchmaking.test.ts` continuam verdes).
**S6. Dependências e build** — decisão 10 e 11. **Aceite:** `npm ls` sem os pacotes de login; `npm audit --omit=dev` sem high/critical; `rm -rf dist && npm run build` sem erros; `dist/` sem os 3 órfãos e com `dist/utils/sanitizeName.js` e `dist/scripts/...`.
**S7. Performance medida** — scripts em `server/scripts/perf/` (rodados com `tsx`; `autocannon` como devDependency ou script próprio), contra o servidor local com `NODE_ENV=test` (desliga os rate limits só para a medição) e `mongodb-memory-server` semeado com **10.000 `Player`** (metade ranqueados) e **50.000 `GameRecord`**:
- **SP1 — REST:** 10 conexões, 30 s por rota: `GET /api/health`, `GET /api/player/leaderboard`, `GET /api/player/:id` (ids aleatórios existentes), `DELETE /api/player/:id` (ids descartáveis). **Meta: p95 ≤ 50 ms e 0 erros** por rota.
- **SP2 — Índices:** o teste do S4 (IXSCAN) + `totalDocsExamined` do leaderboard ≤ 100.
- **SP3 — Socket.io:** 50 partidas simultâneas (100 clientes `socket.io-client`) via `join_queue`, jogando até haver vencedor, 3 rodadas seguidas. **Metas:** p95 do tempo `make_move` → `game_update` ≤ 50 ms; 0 erros; `game_rooms_active` e filas voltam a 0; `heapUsed` após a 3ª rodada (com `global.gc()` via `--expose-gc`) ≤ 110% do valor após a 1ª.
- **SP4 — Memória em repouso:** RSS do processo ocioso após o boot reportado (contexto: plano gratuito do Render tem 512 MB; `geoip-lite` carrega a base em memória). **Meta:** ≤ 300 MB.
- **SP5 — Cold start do Render:** documentar em `server/README.md` (criar se não existir): 27 s medidos em 2026-10-11, como o app/web lidam, e a [CUSTO] acima. Sem medir produção de novo.
**Relatório:** números SP1–SP4 (p50/p95/p99, erros, heap, RSS), saída dos `explain`, `npm audit`, lista de arquivos alterados, comandos e resultados, o que não foi verificado, atalhos `shortcut:`.

## Riscos e mitigação
| Risco | Mitigação |
|---|---|
| Rodar a migração em produção apagar algo indevido | Script só faz `$unset players` e normaliza `name`; idempotente; imprime contagens; **quem roda em produção é o usuário**, depois do deploy (pendência) |
| Proteger `/metrics` quebrar um scraper externo existente | **[ATENÇÃO usuário]** se houver Prometheus/Grafana raspando `/metrics`, configurar `METRICS_TOKEN` no Render e no scraper |
| Limite de eventos do socket barrar jogador legítimo | Limite folgado (20/5 s) e teste de jogo normal; só desconecta com abuso persistente |
| Sanitização mudar nomes de jogadores existentes | Esperado e desejado (decisão 3); efeito só em nomes com caracteres inválidos |
| Remover `/register` quebrar cliente | Nenhum cliente chama (web e app verificados) |
| Arquivos novos de `dist/` fora do commit por causa do `.gitignore` | Nota para a sessão principal: `git add -f server/dist` |
| Medições locais não refletirem o Render | Metas locais servem como regressão; produção acompanhada depois pelo `/admin` e pelos logs do Render |

## Plano de teste — qa
1. `cd server && npm ci && npm test` (todos verdes, incluindo os novos S1–S5); `rm -rf dist && npm run build`; `npm audit --omit=dev`.
2. Rodar os scripts S7 e conferir SP1–SP4 contra as metas; repetir o `explain`.
3. Revisão de segurança: nenhuma rota nova sem validação; `/metrics` protegido; admin em tempo constante; IP bruto ausente; payload de socket limitado; nomes sanitizados em todas as entradas (inclusive `join_ranked_queue`); `players` ausente de novas partidas e do admin; `/register` ausente.
4. Migração: semear base local, rodar `npm run migrate:remove-names` 2×, conferir.
5. **E2E com o app (emulador — só depois que o mobile-developer e o qa de performance do app liberarem o emulador; um por vez, regra global):** servidor local desta branch; app debug; jogar uma ranqueada para criar o jogador; Perfil → "Excluir meus dados" → `204`; app volta ao onboarding com id novo; `GET /api/player/<id antigo>` → 404; Ranking não mostra mais o jogador; repetir a exclusão com o servidor fora do ar → erro e dados mantidos.
6. Regressão: crossplay app × web local (sala, rápida, ranqueada com ELO), leaderboard e `rank` corretos.
7. Veredito APROVADO/REPROVADO com bugs reproduzíveis; máximo 2 ciclos.

## Pendências do usuário geradas aqui
- Depois do deploy: rodar `npm run migrate:remove-names` com o `MONGO_URI` de produção (fazer backup antes).
- Configurar `METRICS_TOKEN` no Render se quiser `/metrics` (e no scraper, se existir).
- **[CUSTO]** decidir sobre o plano do Render antes de divulgar o app.
