# Ranqueada: 5 partidas de classificação com bot (plano, 2026-12-29)

## Decisões do usuário
- Bot visível como CPU ("CPU · Difícil"), nunca disfarçado.
- Espera de 15 s na fila antes de cair contra o bot (só para quem está em classificação).
- ELO acelerado: K 64 nas 5 primeiras partidas (contra pessoa ou bot); bots com ELO fixo
  Fácil 800, Médio 1000, Difícil 1200, Insano 1400; nível em escada: começa no Médio, sobe 1 por vitória, desce 1 por derrota
  (índice = clamp(1 + vitórias − derrotas, 0, 3)).
- Padrões: classificado = vitórias + derrotas ≥ 5 (sem campo novo); partidas de classificação contam em V/D; sem revanche
  contra bot; sair contra o bot = derrota; app Android na mesma entrega; depois das 5, nunca mais bot.

## Feito
- server/src/utils/elo.ts: calcElo(winner, loser, kWinner, kLoser), PLACEMENT_K = 64.
- server/src/models/Player.ts: PLACEMENT_GAMES = 5, PLACED ($expr).
- server/src/models/GameRecord.ts: vsBot.
- server/src/utils/aiLogic.ts (cópia do client), aiWorker.ts e botMove.ts (Difícil/Insano em worker_threads:
  medido p95 136 ms / 817 ms por jogada, travaria o event loop).

## Concluído em 2026-12-29
Todos os itens de "Falta" foram entregues: gameSocket (fila, bot, K por lado, sem revanche), rotas de jogador/ranking,
painel admin, site (pt/en), app Android, testes (servidor 263+7 de índice, site 166, Android 175) e texto da loja.
Smoke do worker no dist: bot Insano respondeu em até 393 ms com /api/health em p50 6 ms e máx. 35 ms.
