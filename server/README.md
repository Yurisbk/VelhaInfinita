# Servidor — Velha Infinita

Express 4 + Socket.io 4 + MongoDB (Mongoose 8). Serve a API REST (`/api/*`), as partidas online (Socket.io), o painel `/admin` (via `/api/admin`) e, opcionalmente, as métricas Prometheus (`/metrics`).

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor em modo dev (nodemon + tsx), lê `server/.env` |
| `npm run build` | compila `src/` para `dist/` |
| `npm start` | roda `dist/index.js` (produção) |
| `npm test` | Jest + supertest + MongoDB em memória (nenhum banco externo) |
| `npm run perf` | medição de performance local (ver abaixo); exige `npm run build` antes |
| `npm run migrate:remove-names` | migração manual única (ver abaixo) |

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `MONGO_URI` | conexão MongoDB |
| `PORT` | porta HTTP (padrão 3001) |
| `FRONTEND_URL` | origem liberada no CORS (REST e Socket.io) |
| `ADMIN_PASSWORD` | senha do painel `/admin` (comparada em tempo constante) |
| `METRICS_TOKEN` | habilita `/metrics`; sem ela a rota responde `404` |
| `NODE_ENV` | `production` no Render; `test` só em testes/medição (sobe os limites de taxa) |

### `/metrics` (Prometheus)
Desligado por padrão. Para habilitar, defina `METRICS_TOKEN` (string longa e aleatória) no Render e configure o scraper com o cabeçalho:

```
Authorization: Bearer <METRICS_TOKEN>
```

Token ausente ou errado → `401`. O painel `/admin` não depende de `/metrics` (lê as métricas em memória).

### Painel `/admin` e contadores diários
`GET /api/admin/dashboard?days=1|7|30|90` (padrão 7). Os dias seguem o horário de Brasília (`utils/day.ts`).
- **Partidas e ranking** vêm do MongoDB (`GameRecord`, `Player`): por dia, por hora, por modo, X contra O (sem abandonos e
  sem CPU), CPU por dificuldade e símbolo, distribuição de ELO e ranqueadas por jogador.
- **Filas, salas, conexões, reinícios e erros HTTP** ficam na coleção `DailyStat`, um documento por dia com contadores
  anônimos (sem id, IP ou localização). Eles são somados em memória e gravados com `$inc` a cada minuto, no `SIGTERM` e
  antes de cada leitura do painel (`utils/dailyStats.ts`). Assim sobrevivem aos reinícios do Render.
- **Agora, latência por rota e acessos por país** vêm da memória e zeram no reinício. O registro de acessos ignora
  `/api/admin` e `/metrics`, para o painel não empurrar os visitantes para fora dos últimos 500.

## Exclusão de dados do jogador
`DELETE /api/player/:playerId` apaga o documento `Player` (apelido, ELO, vitórias/derrotas). Responde `204` tanto se apagou quanto se o id não existia (não revela quais ids existem) e `400` se o id não casa com `^[A-Za-z0-9-]{8,64}$`. Partidas (`GameRecord`) não guardam `playerId` nem nomes.

## Migração `migrate:remove-names` (rodar uma vez, depois do deploy)
Remove `players` (nomes) de todos os `GameRecord` antigos e sanitiza os `Player.name` existentes com a mesma regra dos nomes novos. É idempotente (rodar de novo não muda nada), imprime as contagens antes/depois e **nunca roda sozinha** no start. O script **não lê o `.env`**: o `MONGO_URI` tem que ser passado explicitamente.

1. Faça backup antes:
   ```bash
   mongodump --uri="<MONGO_URI de produção>" --out=backup-$(date +%F)
   ```
2. Rode a partir desta pasta (`server/`, com as dependências instaladas):
   ```bash
   MONGO_URI="<MONGO_URI de produção>" npm run migrate:remove-names
   ```
   Confira o banco impresso na primeira linha antes de seguir. Para desfazer, use `mongorestore` com o backup.

## Cold start do Render
O plano gratuito do Render dorme após um período sem acesso. A primeira requisição depois do sono acorda o servidor: **27 s medidos em 2026-10-11**. Nesse sono/reinício, as salas, filas e métricas em memória são perdidas (ranking e partidas no MongoDB ficam).

Como os clientes lidam com isso:
- **App Android:** ao abrir, dispara um "warm-up" (`RankingApi.warmUp`) para acordar o servidor sem esperar resposta; HTTP com timeouts folgados (connect 20 s, read 60 s, total 75 s); nas telas online mostra "Conectando…" e, depois de 5 s sem conexão, "O servidor está acordando, isso pode levar até 1 minuto".
- **Web:** o Socket.io reconecta sozinho e mostra "Não foi possível conectar ao servidor. Tentando novamente…" até o servidor responder.

### Decisão de custo — [CUSTO]
| Opção | Efeito |
|---|---|
| (a) Manter o plano gratuito | ~30 s de espera para quem chega com o servidor dormindo; salas somem a cada sono |
| (b) Plano pago sem sono (Render Starter, na faixa de US$ 7/mês — conferir preço atual) | sem cold start |
| (c) "Pinger" externo para não dormir | conta de terceiro e pode violar os termos do plano gratuito — **não recomendado** |

**Recomendação:** (a) agora; (b) antes de divulgar o app publicamente. A decisão é do dono do projeto.

## Performance (`npm run perf`)
Roda **só localmente**: sobe um MongoDB em memória, semeia 10.000 `Player` (metade ranqueados) e 50.000 `GameRecord`, inicia `dist/index.js` com `NODE_ENV=test` num processo filho e mede:

| Meta | Alvo |
|---|---|
| SP1 REST (health, leaderboard, `GET /:id`, `DELETE /:id`), 10 conexões × 30 s | p95 ≤ 50 ms, 0 erros |
| SP2 índices | `IXSCAN` (sem `COLLSCAN`); leaderboard examina ≤ 100 documentos |
| SP3 Socket.io: 50 partidas simultâneas (100 clientes), 3 rodadas | p95 `make_move` → `game_update` ≤ 50 ms; 0 erros; salas/filas voltam a 0; heap da 3ª rodada ≤ 110% da 1ª |
| SP4 memória ociosa após o boot | RSS ≤ 300 MB (o plano gratuito do Render tem 512 MB) |

`npm run perf -- --duration=5` faz uma rodada rápida. O processo sai com código 1 se alguma meta falhar.

### Última medição (2026-10-12, máquina de desenvolvimento Windows, Node 24, MongoDB em memória)
| Medida | Resultado |
|---|---|
| `GET /api/health` | 12.740 req/s · p50 0,77 ms · p95 1,13 ms · p99 1,45 ms · 0 erros |
| `GET /api/player/leaderboard` | 3.100 req/s · p50 3,05 ms · p95 4,09 ms · p99 6,58 ms · 0 erros |
| `GET /api/player/:id` | 1.243 req/s · p50 5,85 ms · p95 18,07 ms · p99 20,02 ms · 0 erros |
| `DELETE /api/player/:id` | 3.140 req/s · p50 2,58 ms · p95 5,85 ms · p99 11,98 ms · 0 erros |
| Leaderboard (`explain`) | `IXSCAN` em `{elo:-1, rankedWins:-1}` · 10 chaves e 10 documentos examinados |
| Socket.io, 3 × 50 partidas | `make_move` → `game_update`: p50 2,5 ms · p95 29,3 ms · p99 90,2 ms · 0 erros · salas/filas/sockets voltam a 0 |
| Heap após GC | 23,5 MB (rodada 1) → 23,6 MB (rodada 3), 100,4% |
| RSS ocioso após o boot | 196,8 MB (geoip-lite incluso) |

Números locais servem para detectar regressão; no Render a referência é o painel `/admin` e os logs.
