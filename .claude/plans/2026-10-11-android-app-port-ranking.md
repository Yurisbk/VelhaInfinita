# Plano: App Android "Velha Infinita" (Entrega 1 — port + ranking)

**Status:** APROVADO pelo usuário em 2026-10-11 (revisão 3 — ver "Revisão 3" no fim) · **Workflow:** workflow-mobile
**Branch:** `feat/android-app` (criada a partir de `fix/telas-ranking-metricas`) · **Repo:** `C:\Users\deskt\Documents\Repos\TicTacToeInfinite`

## Objetivo
App Android nativo em Kotlin com todos os modos de jogo da web, crossplay com a web nos modos online, tela de Ranking (Top 10 global + "Minha posição") e endurecimento de segurança no onboarding e na aplicação — consumindo o servidor atual **sem alterá-lo**.

## Fora do escopo
- Monetização no app (AdMob + Play Billing "Remover anúncios") → Entrega 2 (workflow-mobile).
- Monetização na web e qualquer mudança em servidor/frontend → Entrega 3 (outros workflows).
- Painel admin; login/contas (decisão consciente — ver decisão 15); vinculação perfil web ↔ app.
- Ranking paginado/busca, reconexão à mesma partida, timeout por jogada (exigem servidor).
- Segredo do jogador na ranqueada, sanitização de nomes no servidor, rota de exclusão de dados → servidor, **pré-requisitos de publicação**.
- Política de privacidade publicada, publicação no Play Store.
- Tablet, paisagem, tema claro, testes instrumentados de UI Compose.
- Certificate pinning, criptografia do `playerId` via Keystore, detecção de root/Play Integrity (decisão 17).

## Decisões do debate
1. Três entregas: esta = port + ranking; Entrega 2 = monetização do app; Entrega 3 = monetização web.
2. "Rankings de todos" = Top 10 global + card "Minha posição" com os endpoints existentes; ranking único web + app.
3. Todos os modos: Local 2 jogadores, vs CPU (easy/medium/hard/insane), Online com amigo (sala por código), Partida rápida, Ranqueado; + Perfil e Ranking. Sem admin. Regras e IA portadas 1:1 com testes espelhando os da web.
4. `playerId` = UUID por instalação no DataStore; Auto Backup ligado; sem vínculo com a web. **O `playerId` é a credencial do jogador: nunca em tela, logs, mensagens de erro ou relatório de crash.**
5. Stack: pasta `mobile/`, Gradle wrapper commitado, Kotlin, Jetpack Compose + Material 3, single-Activity + Navigation Compose, `io.socket:socket.io-client` 2.x, OkHttp/Retrofit, DataStore. minSdk 26, compile/targetSdk 36. Só PT-BR. Visual da web (fundo `#0f172a`, cards `#1e293b`, X ciano, O rosa, ELO em amarelo).
6. URL por build: debug `http://10.0.2.2:3001` (cleartext permitido **só** para esse host via network security config de debug); release `https://velhainfinita.onrender.com`, só HTTPS.
7. Plano pago (Entrega 2): compra única "Remover anúncios".
8. Compra vale só na plataforma onde foi feita.
9. Sem publicação. Release assinado com keystore local fora do git (`local.properties`/variáveis de ambiente).
10. Offline/cold start: Local e CPU 100% offline. Ao abrir, `GET /api/health` fire-and-forget. Telas online: "Conectando…" → após 5 s "O servidor está acordando, isso pode levar até 1 minuto"; reconexão automática; "Tentar de novo" e "Voltar". Cold start medido: 27 s.
11. **[rev. 3]** Segundo plano em partida online: tolerância de 60 s (depois, `leave_room`/`leave_queue`) **onde o sistema permitir (Android ≤ 14)**; no Android 15+ o sistema corta a rede do app em background em ~5 s e sair do app conta como abandono — limitação documentada no release note. Sem foreground service. Reconexão à partida no servidor vira pendência de alta prioridade. Aviso fixo "Sair do app durante a partida conta como derrota" nas telas de busca (Ranqueada, Partida rápida) e na sala por código. "Voltar" durante partida pede confirmação ("Sair agora conta como derrota" na ranqueada; "Seu adversário vence" nos outros). Mudanças de configuração não derrubam a conexão.
12. Só retrato, tema escuro fixo.
13. Onboarding obrigatório: apelido + aviso LGPD adaptado + "Aceitar e jogar".
14. `applicationId` `com.velhainfinita.app` (imutável após publicar), nome "Velha Infinita", 1.0.0 / versionCode 1, ícone adaptativo provisório.
15. **Sem login nesta entrega.** "Validação de segurança no login" = validar o onboarding e proteger o `playerId` no app. (O login e-mail/senha/JWT removido em `c71e5cc0` não volta.)
16. Endurecimento de segurança no app conforme M7.
17. Decisões conscientes de **não** fazer: certificate pinning (Render troca o certificado; pin velho derruba todos os apps); criptografar `playerId` com Keystore (chaves não entram no backup → perda de ELO ao reinstalar; sandbox já isola); detecção de root/Play Integrity (contornável no cliente; Integrity exige servidor).
18. Pendências de segurança no servidor = pré-requisitos para publicar: (a) segredo do jogador na ranqueada — prioridade alta; (b) sanitização de nomes; (c) rota de exclusão de dados.
19. QA: testes JVM, builds debug/release, checklist de segurança e E2E no emulador android-36.1 contra o servidor local desta branch com crossplay app × web local. Nunca contra produção.

## Contrato consumido (servidor inalterado)
Fonte da verdade: `server/src/sockets/gameSocket.ts` e `server/src/routes/player.ts` nesta branch; referência de cliente: `client/src/hooks/useMatchSocket.ts`. Todo dado do servidor é não confiável (M7.2).

**REST** (base `<URL>/api`)
| Rota | Sucesso | Erros |
|---|---|---|
| `GET /health` | `200 {status, timestamp}` | — |
| `GET /player/leaderboard` | `200 [{name, elo, rankedWins, rankedLosses}]` — até 10, por ELO desc, depois vitórias; lista vazia é válida | `500 {message}` |
| `GET /player/{playerId}` | `200 {playerId, name, elo, rankedWins, rankedLosses, rank}` | `404` = nunca jogou ranqueada (tratar como "sem posição"); `400` id inválido; `500` |

Rate limit global 120 req/min/IP → `429`. O app **não** chama `POST /stats/game` (Local/CPU do app fora das métricas — limitação).

**Socket.io** (transporte `websocket` com fallback `polling`)
| Cliente emite | Payload |
|---|---|
| `create_room` | `{name, symbol: "X"\|"O"}` |
| `join_room` | `{code, name}` — código validado por `^[A-HJ-NP-Z2-9]{4}$` antes de emitir |
| `join_queue` | `{name, symbol}` |
| `join_ranked_queue` | `{name, symbol, playerId}` — `playerId` casa `^[A-Za-z0-9-]{8,64}$` |
| `leave_queue` / `request_rematch` / `leave_room` | — |
| `make_move` | inteiro 0–8 |

| Servidor emite | Payload |
|---|---|
| `room_created` | `code` (string) |
| `queue_joined` | `{position}` |
| `queue_timeout` | — (60 s na fila) |
| `queue_left` | — |
| `game_start` | `{symbol, opponentName?}` |
| `game_update` | `GameState {board: (X\|O\|null)[9], queues: {X: number[], O: number[]}, currentPlayer, winner, fadingCell}` |
| `opponent_left` | `{winner: "X"\|"O"\|null}` — winner ≠ null = vitória por abandono |
| `rematch_requested` / `rematch_expired` | — (revanche expira em 30 s) |
| `elo_update` | `{newElo, delta}` |
| `error` | string PT-BR (exibir por 5 s) |

Na revanche os símbolos se invertem; X sempre começa. Queda do socket = servidor descarta sala/fila → app volta ao início do fluxo com "Conexão com o servidor perdida."

## Tarefas — mobile-developer
**M1. Esqueleto** — Projeto Gradle (wrapper commitado), Kotlin, Compose M3, `com.velhainfinita.app`, minSdk 26, compile/target 36, 1.0.0/1. `BuildConfig.SERVER_URL` por build type; network security config de debug liberando cleartext só para `10.0.2.2`. Release com R8 e assinatura lida de `local.properties`/env; sem config, falha com mensagem clara; nenhuma senha no repo. `.gitignore`: `local.properties`, `*.jks`, `*.keystore`, `build/`, `.gradle/`. Retrato, tema escuro, ícone provisório, Auto Backup incluindo o DataStore. **Aceite:** `./gradlew assembleDebug` passa; APK instala e abre.

**M2. Regras e IA** — Port 1:1 de `client/src/utils/gameLogic.ts` (incluindo `fadingCell` e "remove a mais antiga antes de checar vitória") e `aiLogic.ts` (`chooseMove(state, difficulty)`, 4 dificuldades), Kotlin puro, `Random` injetável. **Aceite:** testes JVM cobrindo todos os casos de `client/src/__tests__/gameLogic.test.ts` (12) e `aiLogic.test.ts` (6), mesmos tabuleiros e resultados, + caso "peça que some não compõe vitória".

**M3. Identidade e onboarding** — `playerId` UUID v4 criado uma vez no DataStore. Primeira abertura: tela obrigatória com apelido e aviso de privacidade (apelido e identificador aleatório ficam no aparelho; apelido enviado ao servidor e público no ranking ao jogar online/ranqueada; servidor registra IP para estatística e localização aproximada; base legal: consentimento, Art. 7º, I, LGPD; limpar dados/desinstalar remove tudo do aparelho). Apelido validado pelo M7.1 no onboarding e no Perfil. Perfil: editar apelido; ver ELO, V/D e posição. **Aceite:** sem consentimento não chega ao menu; onboarding não reaparece; `playerId` em nenhuma tela; apelido inválido mostra o motivo e não é salvo.

**M4. Modos offline** — Menu com 5 modos + Ranking + Perfil. Local: nomes validados pelo M7.1, X começa. CPU: símbolo + dificuldade, CPU joga com pequeno atraso. Tabuleiro com destaque da peça que vai sumir e da linha vencedora, "Jogar de novo"/"Voltar". **Aceite:** Local e CPU funcionam em modo avião.

**M5. Camada online** — Uma conexão de socket com escopo de app/ViewModel (não em composable), mesma máquina de estados de `useMatchSocket.ts` (`idle/searching/waiting/playing/ended`, revanche, adversário saiu, ELO, erro some em 5 s). Telas: Online com amigo (criar mostra código; entrar com código validado pelo M7.1), Partida rápida, Ranqueada (card do ELO + Top 10). Warm-up, mensagens de cold start e reconexão (decisão 10). Segundo plano 60 s + confirmação ao sair (decisão 11). Eventos passam pelo M7.2 antes da máquina de estados. **Aceite:** máquina de estados testada na JVM com socket falso (`game_start`, `game_update` com vencedor, `opponent_left` com/sem winner, `elo_update`, `queue_timeout`, `error`, queda); mudança de configuração (ex.: tema do sistema) não derruba a conexão; mensagens `error` do servidor ("Não é sua vez.") aparecem na UI; nenhum log com `playerId`.

**M6. Ranking** — Top 10 (posição, medalha top 3, nome, V/D, ELO) + card "Minha posição" (404 → "Jogue uma ranqueada para entrar no ranking"). Estados carregando, vazio ("Ninguém no ranking ainda — seja o primeiro!") e erro com "Tentar de novo"; atualiza ao voltar à tela. Respostas pelo parser defensivo (M7.2) e nomes pela sanitização (M7.1). **Aceite:** estados verificáveis com servidor local ligado, desligado e banco vazio.

**M7. Segurança**
1. **Validação de entrada** — Função pura de normalização/validação de nome (apelido, nomes do Local e exibição de nomes do servidor): trim; remover caracteres de controle, invisíveis e de direção (Unicode Cc e Cf, inclui zero-width e bidi) e quebras de linha; 1–20 caracteres após limpeza; permitido: letras (inclusive acentuadas), dígitos, espaço e `_ - .`. Entrada do usuário com caractere fora da lista → erro claro. Exibição de nome do servidor → remove não permitidos; se vazio, "Jogador". Código de sala: maiúsculas e `^[A-HJ-NP-Z2-9]{4}$` antes de emitir.
2. **Dados do servidor não confiáveis** — Parsing defensivo de todos os eventos socket e respostas REST. Descartar (sem crash, log sem dados pessoais): `board` ≠ 9 posições ou valores fora de X/O/null; índices de `queues`/`fadingCell` fora de 0–8; `symbol`/`currentPlayer`/`winner` inválidos; JSON quebrado ou campos ausentes/tipo errado; números fora de faixa em ELO/rank/V/D.
3. **Transporte** — Release só HTTPS; cleartext bloqueado pela network security config (debug: só `10.0.2.2`). Nenhum `TrustManager`/`HostnameVerifier` custom, nada que ignore erro de certificado. Sem pinning.
4. **Armazenamento e logs** — `playerId` só no DataStore privado, sem criptografia Keystore. Um único ponto de log; release remove debug/verbose via R8 (`-assumenosideeffects`). `playerId` nunca em log, tela, erro ou exceção exibida.
5. **Manifest e build** — **[rev. 3]** Só a Activity de entrada exportada sem permissão; componentes exportados por bibliotecas só são aceitos se protegidos por permissão de nível signature/privileged/development (ex.: `androidx.profileinstaller.ProfileInstallReceiver` com `android.permission.DUMP` — deve permanecer); `debuggable=false` e R8 no release; `usesCleartextTraffic` desligado no release; nenhuma WebView; nenhum segredo no código/APK; regras de backup incluindo só o arquivo do DataStore.
6. **Testes** — JVM: validação de nome — válidos (acentos, `_ - .`, 1 e 20 caracteres) e inválidos (vazio, ≥21, só espaços, emoji, `<script>`, `\n`, `\u200B`, `\u202E`, controle), e sanitização de nomes do servidor; código de sala — válidos, minúsculas convertidas, `I`/`O`/`0`/`1`, 3 e 5 caracteres, símbolos; payloads malformados no socket falso e no parser do ranking sem crash nem mudança de estado indevida.

**Aceite do M7:** testes acima passando; manifest do APK release confere com o item 5; busca no APK release sem `http://` fora de namespaces XML/bibliotecas; cleartext falha no release.

**Relatório do dev:** comandos de build/teste, decisões técnicas (bibliotecas e versões), atalhos `shortcut:`, o que não foi verificado.

## Riscos e mitigação
| Risco | Mitigação |
|---|---|
| Protocolo desta branch ainda não está em produção — release quebraria ranqueada/partida rápida | Distribuir só após merge + deploy de `fix/telas-ranking-metricas`; destacar no release note; qa testa contra servidor local |
| `playerId` é credencial sem segredo — quem souber o id de alguém joga ranqueada como ele | No app: nunca exposto (M7.4), verificado pelo qa. Correção real: segredo do jogador no servidor (pré-requisito de publicação) |
| Nomes com caracteres invisíveis/bidi vindos da web enganando a exibição | Sanitização na exibição (M7.1); sanitização no servidor é pré-requisito de publicação |
| Payload inesperado derrubar o app | Parsing defensivo (M7.2) |
| Versões antigas do app quando o protocolo mudar | Registrado; "versão mínima" quando houver publicação |
| Evento `error` com tratamento especial no `socket.io-client-java` | Verificado no socket falso e no E2E (M5) |
| Cold start ≥ 27 s | Warm-up e mensagem explícita |
| Abandono em segundo plano / queda de rede móvel | **[rev. 3]** Android 15+ corta rede em background em ~5 s (medido: `dumpsys netpolicy` → `blocked=APP_BACKGROUND`). Aviso na UI + 60 s em Android ≤ 14; correção real = reconexão à partida no servidor (pendência alta) |
| Keystore/senha commitada | `.gitignore` + verificação do qa |
| Regras divergentes app × web | Testes espelhados (M2) |

## Plano de teste — qa
1. `./gradlew test` (espelhados de `gameLogic.test.ts`/`aiLogic.test.ts`, máquina de estados online, testes de segurança M7.6). `./gradlew assembleDebug` e `assembleRelease` passam (release com keystore temporária gerada **fora** do repo).
2. Servidor local desta branch: `npm run dev:server` com MongoDB local; alternativa sem Docker: `mongodb-memory-server` (devDependency de `server/`) — criar `MongoMemoryServer`, setar `MONGO_URI`, carregar `server/src/index.ts` com `tsx/cjs`. Web local: `npm run dev:client` com `VITE_API_URL=http://localhost:3001`.
3. Emulador android-36.1, **um por vez**: checar `adb devices` e processos `emulator`/`qemu-system-*` antes; se houver um de outra sessão, aguardar, nunca enviar input a ele; fechar o seu ao terminar.
4. E2E com evidências (screenshots, logcat): onboarding obrigatório e persistente; Local até vitória com regra da 4ª peça; CPU nas 4 dificuldades; sala por código app × web nos dois sentidos; partida rápida app × web; ranqueada app × web com ELO atualizado nos dois lados e Ranking/"Minha posição" refletindo; "Minha posição" sem ranqueada; revanche aceita (símbolos invertidos) e expirada; abandono via "Voltar"; segundo plano < 60 s (continua) e > 60 s (abandono); servidor desligado (mensagens claras, sem crash, offline funcionando).
5. Checklist de segurança: apelido inválido rejeitado (vazio, 21 caracteres, `\u200B`, `\u202E`, emoji); jogador web com nome contendo invisíveis/bidi aparece limpo no app (adversário e ranking); código de sala inválido não é emitido; manifest do APK release inspecionado (`aapt dump xmltree`/`apkanalyzer`): só a Activity de entrada exportada sem permissão e demais exportados protegidos por permissão signature/privileged/development (`ProfileInstallReceiver` presente com `DUMP`), sem debuggable, cleartext desligado, regras de backup; busca no APK release por `http://`, senhas/chaves e caminho da keystore; release apontando para HTTP falha; `playerId` ausente de telas e logcat em todos os cenários; `git status` sem keystore nem `local.properties`.
6. Veredito APROVADO/REPROVADO com bugs reproduzíveis; reprovado → bugs ao mobile-developer, máximo 2 ciclos.

## Pré-requisitos para publicar (fora desta entrega)
1. Merge + deploy de `fix/telas-ranking-metricas`.
2. Servidor: segredo do jogador exigido na ranqueada (**prioridade alta**; depois ajustar web e app).
2b. **[rev. 3]** Servidor: reconexão à mesma partida com período de graça após queda do socket (**prioridade alta**; resolve app em background no Android 15+, troca de rede e abas da web).
3. Servidor: sanitização de nomes (controle/invisíveis).
4. Servidor: rota de exclusão de dados; política de privacidade publicada.
5. Conta Play Console (contas pessoais novas: teste fechado com 12 testadores por 14 dias).
6. Entrega 2: conta AdMob, perfil de comerciante, revisão dos avisos de privacidade de app e web.

Itens 2–4 são servidor Node; o agente `backend-developer` é .NET — exigem arranjo próprio.

## Revisão 3 (2026-10-11, aprovada pelo usuário)
Motivo: bloqueio reportado pelo mobile-developer — no Android 15+/16 o sistema corta a rede de apps em background (~5 s após HOME; `dumpsys netpolicy` → `blocked=APP_BACKGROUND`), tornando a decisão 11 original inviável sem foreground service.
- **Decisão 11** reescrita (acima): (b) aceitar a limitação no Android 15+, manter a lógica de 60 s para Android ≤ 14; (c) reconexão no servidor como pendência de alta prioridade. Foreground service rejeitado (notificação obrigatória, declaração/revisão no Play, não resolve queda de rede móvel).
- **Novo:** aviso fixo "Sair do app durante a partida conta como derrota" nas telas de busca da Ranqueada e da Partida rápida e na sala por código.
- **M7.5** ajustado: `ProfileInstallReceiver` (protegido por `DUMP`) deve permanecer — a remoção feita pelo dev é revertida (sem ele o baseline profile do Compose não é instalado e as primeiras execuções ficam mais lentas).
- **Desvios confirmados:** (2) partidas online usam o apelido do perfil, sem nome por partida; Local mantém os dois campos. (3) invisíveis removidos antes de validar; só invisíveis → "Digite um nome." (conforme M7.1). (4) override `-Pvelha.releaseServerUrl` permitido só para QA, com aviso impresso no build quando usado e fora do procedimento de release; padrão = produção. (5) `org.json` só em `testImplementation`.
