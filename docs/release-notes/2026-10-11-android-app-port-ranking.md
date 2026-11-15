# App Android "Velha Infinita" — port do jogo + ranking (Entrega 1)

**Data:** 2026-10-11 · **Workflow:** workflow-mobile · **Plano:** `.claude/plans/2026-10-11-android-app-port-ranking.md` (rev. 3) · **QA:** APROVADO (após 1 ciclo de correção)

> **Não distribuir o APK release antes de** mergear e deployar `fix/telas-ranking-metricas` no Render: o app segue o protocolo de socket dessa branch, e ranqueada/partida rápida quebram contra o servidor que está hoje na `main`. Ver "Riscos" e "Pré-requisitos para publicar".

## Resumo
A Velha Infinita agora tem um app Android nativo com todos os modos da web — inclusive partidas online contra quem joga no navegador — e uma tela de Ranking com o Top 10 global e a sua posição. Nada foi publicado na Play Store; esta entrega é o app pronto para teste.

## Novidades
- **App Android em `mobile/`** (Kotlin, Jetpack Compose + Material 3; minSdk 26, target/compileSdk 36; `com.velhainfinita.app`, versão 1.0.0). Só retrato, tema escuro, PT-BR, visual da web. Ícone provisório.
- **Todos os modos de jogo:** Local (2 jogadores), vs CPU (fácil, médio, difícil, insano), Online com amigo (sala por código), Partida rápida e Ranqueada. Regras e IA portadas 1:1 da web, com os mesmos casos de teste.
- **Crossplay com a web:** app e navegador caem nas mesmas salas e filas e no mesmo ranking. Verificado contra a UI web real: sala por código nos dois sentidos, partida rápida e ranqueada com ELO ±16 nos dois lados, revanche aceita (símbolos invertidos) e expirada.
- **Ranking:** Top 10 global (medalhas para os 3 primeiros, V/D, ELO) e card "Minha posição"; quem nunca jogou ranqueada vê "Jogue uma ranqueada para entrar no ranking". Estados de carregando, vazio e erro com "Tentar de novo".
- **Perfil:** apelido editável, ELO, vitórias/derrotas e posição.
- **Primeiro uso:** onboarding obrigatório com apelido e aviso de privacidade (LGPD, consentimento — Art. 7º, I).
- **Funciona sem internet:** Local e CPU rodam em modo avião.
- **Servidor dormindo (Render):** o app acorda o servidor ao abrir; nas telas online mostra "Conectando…" e, após 5 s, "O servidor está acordando, isso pode levar até 1 minuto" (cold start medido: 27 s), com reconexão automática.
- **Sair no meio da partida:** "Voltar" pede confirmação ("Sair agora conta como derrota" na ranqueada); aviso fixo "Sair do app durante a partida conta como derrota" nas buscas, na sala por código e enquanto espera o adversário.
- **Segurança no app:**
  - apelido e nomes validados/limpos — remove caracteres invisíveis e de direção (um nome como `Bo‮b​<i>` vindo da web aparece como "Bobi"); 1–20 caracteres de letras, dígitos, espaço e `_ - .`; código de sala validado antes de enviar;
  - todo dado do servidor é tratado como não confiável (payload malformado é descartado, sem crash);
  - release só HTTPS (HTTP bloqueado — confirmado em execução), sem bypass de certificado;
  - o identificador do jogador (`playerId`) nunca aparece em tela, logcat ou log do servidor;
  - manifest enxuto: só a `MainActivity` exportada sem permissão (o `ProfileInstallReceiver` do Compose fica, protegido por `DUMP`), sem `debuggable`, backup só do arquivo do jogador;
  - Auto Backup: reinstalar o app restaura o mesmo jogador (ELO e posição mantidos — verificado com `bmgr`).
- **Build release** assinado com keystore lida de `mobile/local.properties` ou variáveis de ambiente (nunca no repositório); sem assinatura, `assembleRelease`/`bundleRelease` falham com mensagem clara. Instruções em `mobile/README.md`.

## Mudanças de contrato / breaking changes
Nenhuma. O app consome as rotas e eventos existentes (`GET /api/health`, `GET /api/player/leaderboard`, `GET /api/player/:id` e o protocolo Socket.io de `server/src/sockets/gameSocket.ts` desta branch) sem alterar o servidor.

## Banco de dados
Nenhuma.

## Como testar
1. Servidor local desta branch: `npm run dev:server` (MongoDB local, ou `mongodb-memory-server` carregando `server/src/index.ts` com `tsx/cjs`). Web local: `npm run dev:client` com `VITE_API_URL=http://localhost:3001`.
2. Em `mobile/`: `.\gradlew.bat test assembleDebug lintDebug` → 80 testes JVM verdes (GameLogic 13, Ai 6, MatchController 27, InputValidation 20, RankingParsers 7, RankingApi 7); lint com 0 erros.
3. Instale o APK debug num emulador (um por vez) — ele aponta para `http://10.0.2.2:3001`.
4. Faça o onboarding, jogue Local e CPU em modo avião, depois crie uma sala no app e entre pelo navegador (e vice-versa), jogue uma ranqueada app × web e confira ELO, Ranking e "Minha posição".
5. Release: configure a assinatura conforme `mobile/README.md` e rode `.\gradlew.bat assembleRelease`.

## Débitos técnicos e limitações conhecidas
- **Segundo plano no Android 15+:** o sistema corta a rede de apps em background em ~5 s (medido no Android 16: `dumpsys netpolicy` → `blocked=APP_BACKGROUND`). Sair do app durante uma partida online derruba a conexão e conta como abandono (derrota na ranqueada). A tolerância de 60 s só vale no Android ≤ 14 — **não verificada em aparelho/emulador** (sem imagem API 34), apenas por testes JVM. Sem foreground service por decisão.
- Queda de rede (troca Wi-Fi/4G) também encerra a partida: não há reconexão à mesma partida nem tempo limite por jogada (exigem servidor).
- Web e app são perfis separados (dois ELOs para quem joga nos dois); sem login nem vínculo.
- Ranking só Top 10 + posição própria (sem paginação/busca).
- Partidas Local/CPU feitas no app não entram nas métricas do painel admin.
- Ícone provisório; só PT-BR; só retrato; sem layout para tablet.
- Sem testes instrumentados de UI (validação por E2E manual com adb).
- Lint: 11 avisos de versões de dependências que exigem compileSdk 37 (mantido 36 por decisão).
- **Não verificado:** a mensagem "Não é sua vez." pela UI (coberta por teste com socket falso); release apontando para a produção (proibido testar contra produção).
- Débitos `shortcut:`: nenhum marcador no código desta entrega.
- **Estado do git:** `mobile/` e `.claude/` ainda não rastreados na branch `feat/android-app`; nada commitado.

## Riscos
- **`playerId` é credencial sem segredo:** quem souber o id de alguém joga ranqueada como essa pessoa e altera o ELO dela. O app não o expõe, mas a correção real é no servidor.
- **Dependência da branch não mergeada:** o release aponta para `https://velhainfinita.onrender.com`; sem o deploy de `fix/telas-ranking-metricas`, os modos online do app quebram.
- **Versões antigas no ar:** quando o protocolo mudar, apps desatualizados podem quebrar; não há checagem de "versão mínima".
- **`applicationId` `com.velhainfinita.app` é definitivo** depois da primeira publicação.

## Pré-requisitos para publicar o app
1. Mergear e deployar `fix/telas-ranking-metricas`.
2. Servidor: segredo do jogador exigido na ranqueada — **prioridade alta**.
3. Servidor: reconexão à mesma partida com período de graça após queda do socket — **prioridade alta**.
4. Servidor: sanitização de nomes (caracteres de controle/invisíveis/bidi).
5. Servidor: rota de exclusão de dados; política de privacidade publicada (exigida pela Play Store).
6. Conta no Play Console (contas pessoais novas: teste fechado com 12 testadores por 14 dias).
7. Itens 2–5 são servidor Node/TypeScript — o agente `backend-developer` é especializado em .NET, então essas tarefas precisam de um arranjo próprio.

## Próximas entregas
- **Entrega 2 (workflow-mobile):** anúncios (AdMob) e compra única "Remover anúncios" (Play Billing) no app. Pré-requisitos: conta AdMob, perfil de comerciante, app numa trilha de teste e revisão dos avisos de privacidade de app e web ("não compartilhamos com terceiros" deixa de valer).
- **Entrega 3 (servidor + frontend):** monetização na web (anúncios e plano pago com gateway de pagamento; compra sem conta precisará de restauração, ex.: por e-mail).
