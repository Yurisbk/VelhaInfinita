# Plano: Rodada 2 — Base legal LGPD separada (consentimento + legítimo interesse)

**Status:** PRÉ-APROVADO pelo usuário (meta "arrume tudo o que bloqueia a subida"; adotar a recomendação da rodada 1, item 1 da revisão no release note da Entrega 3) · 2026-11-15. Validação jurídica: **pendência do usuário** (P1).
**Branch:** `feat/android-app` · **sem commit, push ou merge**. Não adicionar keystore, `local.properties` nem IDs reais do AdMob. Não readicionar `server/.env` ao índice.
**Executores:** dev web (`client/`), dev servidor (`server/`, mesmo arranjo da Entrega S), dev mobile (`mobile/`: só `strings.xml` e `PUBLICACAO.md`), qa.
**Relacionados:** release notes `docs/release-notes/2026-10-12-entrega-3-web.md` (revisão QS7/M14, itens 1 a 7), `2026-10-12-entrega-s-servidor.md` (bug médio de exclusão), `2026-10-12-android-monetizacao-publicacao.md` (bug baixo de texto do `privacy_server`).

## Objetivo
Fazer a política web, o aviso do site, o aviso do app e o Data Safety dizerem a verdade sobre o que o código faz **antes** e **depois** do aceite, com duas bases legais:
- **Consentimento (Art. 7º, I):** apelido, identificador aleatório, partidas online (sala, rápida e ranqueada) registradas, ranking/ELO/V-D e, no app, anúncios (o SDK já só inicia depois do aceite).
- **Legítimo interesse (Art. 7º, IX):** estatística de acesso agregada (localização aproximada pelo IP, guardando só o IP anonimizado), segurança/antiabuso (rate limit pelo IP em memória, ~1 min), funcionamento técnico (`GET /api/health` de warm-up) e o resultado sem nome de partidas Local/CPU da web.

E fazer o código garantir que **nenhum dado pessoal identificável é gravado (no servidor ou em cookie) antes do aceite**.

## Fora do escopo
- Mudar o `ipMiddleware`, a geolocalização ou o rate limit (já estão minimizados; a decisão é mudar o texto, não o servidor).
- Parar de geolocalizar antes do aceite (alternativa rejeitada na rodada 1: perde estatística e exige mudar o servidor).
- Verificação de consentimento no servidor (o servidor não tem como saber se o cliente aceitou; ver Riscos).
- Validação jurídica (P1) e as decisões de P2/P3.
- Qualquer outro bloqueio da rodada 1 que não toque a base legal (P5 de fluidez, marcas combinantes, ordem da limpeza local etc.).

## Fatos levantados no código (2026-11-15)
- **Servidor:** `ipMiddleware` roda em toda rota Express (`server/src/app.ts:78`), faz `geoip-lite` local (o IP não vai a terceiros) e guarda em memória só `anonymizedIp` (IPv4 sem o último octeto; IPv6 até 4 grupos), país, região, cidade, padrão da rota, método e horário, nos últimos 500 acessos (`MAX_ENTRIES`). As conexões Socket.io não passam pelo `ipMiddleware`. `globalLimiter` (`express-rate-limit`, MemoryStore padrão, janela 60 s). `GameRecord` sem nome nem `playerId` (`models/GameRecord.ts`). `Player` só é criado no fim de uma ranqueada (`updateRankedElo`, upsert em `gameSocket.ts:212-218`).
- **Bug aberto (Entrega S):** `DELETE /api/player/:id` (`routes/player.ts:57`) apaga o `Player`, mas um jogador com ranqueada em andamento é recriado pelo upsert no fim da partida, porque `rooms`/`queues` (`gameSocket.ts:42,55`) ainda têm o `playerId`.
- **Web:** `PlayerProvider` cria e grava o cookie `ttt_player_id` **na primeira visita**, antes do aceite (`PlayerContext.tsx:54-60`, chamado no `useState` inicial). `api.warmUp()` roda no `main.tsx:7`. `useReportResult` envia Local/CPU sem checar o aceite (payload sem nome e sem id: `api.ts` `GameReport`; servidor valida em `routes/stats.ts:38`). `/online`, `/partida-rapida` e `/ranqueado` funcionam sem aceite: `useMatchSocket` abre o socket no mount e os eventos levam o apelido (e o `playerId` na ranqueada). Só a busca do ELO é condicionada (`Home.tsx:65`, `RankedMatch.tsx:25`). O aviso do Perfil (`Perfil.tsx:73-82`) declara "Base legal: consentimento".
- **App:** sem aceite não sai do onboarding (`AppNav.kt:47`); `playerId` só é criado em `acceptConsent` e só lido depois do aceite (`PlayerStore.kt`, `Online.kt:94`, `Ranking.kt:63`, `DataDeletion.kt:36`); `warmUp()` roda no `VelhaApp.onCreate` (`VelhaApp.kt:78`), antes do onboarding; Ads/UMP só com `consented` (`Ads.kt:116`). Só existe `res/values/strings.xml` (sem outras línguas). **O código do app não precisa mudar.**

## Decisões
1. **Bases legais** como no Objetivo. Anúncios do app ficam no consentimento, coerente com o código (SDK só depois do aceite).
2. **Web: partidas online só depois do aceite**, igual ao app. Um único guarda na camada de rotas (`RequireConsent`) envolve `/online`, `/partida-rapida` e `/ranqueado`; sem aceite a página online **não monta** (portanto o socket não abre). Local e CPU continuam sem aceite.
3. **Web: o cookie `ttt_player_id` só é gravado no aceite.** Antes disso o id existe só em memória. Um cookie `ttt_player_id` antigo (de quem jogou antes desta regra) continua sendo lido, para a exclusão e o ELO não se perderem.
4. **Resultado de Local/CPU da web continua indo sem aceite**, no legítimo interesse (estatística): não tem nome nem id e não é ligado a ninguém.
5. **Exclusão completa:** `DELETE /api/player/:id` também tira o `playerId` das filas e das salas em andamento, para o fim da partida não recriar o `Player` (corrige o item 3 da revisão). Na ranqueada interrompida assim, o ELO **não** é aplicado a nenhum dos dois (caminho `skipped` que já existe).
6. **Retenção precisa** no texto: últimos 500 acessos, até o servidor reiniciar, podendo durar dias com pouco movimento (item 5 da revisão).
7. **Direito de oposição** (Art. 18, § 2º) ao legítimo interesse declarado na política e nos avisos, pelo e-mail de contato.
8. **Teste de balanceamento (LIA)** registrado no Anexo A deste plano, para o jurídico revisar. Sem ADR separado.

## Contrato
Nenhuma mudança de rota, payload ou status. Comportamento novo, interno ao servidor: depois de `DELETE /api/player/:id` responder `204`, nenhuma partida em andamento ou fila grava `Player` com aquele `playerId`.

---

## (1) Redação exata dos textos

Regra para os devs: os trechos abaixo substituem os atuais **palavra por palavra**. O que não aparece aqui não muda. Componentes (`<Code>`, `<ContactEmail />`, `<Link>`, `<strong className="text-white">`) seguem o padrão do arquivo.

### 1.1 `client/src/legal/config.ts`
```ts
export const POLICY_VERSION = '15 de novembro de 2026';
```

### 1.2 `client/src/pages/Privacidade.tsx`

**"Em resumo"** — a lista inteira passa a ser:
- Não há cadastro: você escolhe um apelido e, ao aceitar o aviso de privacidade, recebe um identificador aleatório.
- Partidas online e ranqueadas só depois do aceite. Sem aceitar, no site, você ainda pode jogar local e contra a CPU.
- Mesmo antes do aceite, o servidor estima a localização aproximada pelo IP, guarda só o IP anonimizado e usa o IP por cerca de 1 minuto para se proteger contra abuso.
- O site não tem anúncios nem cookies de terceiros.
- O app Android mostra anúncios do Google, sempre não personalizados.
- Você pode apagar seus dados quando quiser, no app, no site ou por e-mail: `<Link to="/excluir-dados">veja como excluir</Link>`.

**"No site"** — o item do `ttt_player_id` passa a ser:
> `<Code>ttt_player_id</Code>`: identificador aleatório criado quando você aceita o aviso de privacidade, usado no ranking e na exclusão dos dados.

O parágrafo de Local/CPU passa a ser:
> Quando termina uma partida local ou contra a CPU, o site envia ao servidor só o resultado (modo, vencedor, jogadas, duração, dificuldade e, contra a CPU, com qual símbolo você jogou, para saber se você venceu), sem nome e sem identificador, para estatística. Isso acontece mesmo sem o aceite, porque o resultado não é ligado a você.

(O parágrafo dos cookies de terceiros e do `sessionStorage` não muda. A frase "O site guarda três cookies próprios, válidos por 1 ano:" não muda.)

**"No servidor do jogo (site e app)"** — a lista inteira passa a ser:
- Funcionamento: ao abrir, o site e o app fazem uma chamada ao servidor para acordá-lo, porque ele dorme quando ninguém joga. Essa chamada acontece antes do aceite e não leva apelido nem identificador.
- Partidas online (sala com amigo, partida rápida e ranqueada), só depois do aceite: o apelido é enviado para aparecer ao adversário e fica só na memória do servidor enquanto a sala existir. A partida é registrada sem nome e sem identificador, só com modo, vencedor, jogadas, duração e se houve abandono.
- Partida ranqueada, só depois do aceite: o servidor guarda o identificador aleatório, o apelido, o ELO e as vitórias e derrotas. O apelido e o ELO aparecem no ranking público.
- Localização aproximada, inclusive antes do aceite: a cada acesso, o servidor estima país, região e cidade pelo endereço IP, com uma base de dados que fica no próprio servidor, sem enviar o IP a ninguém. Ele guarda só essa estimativa, o IP anonimizado (sem a parte final), o tipo de página acessada e o horário, apenas na memória e entre os últimos 500 acessos: os mais antigos são descartados e tudo se perde quando o servidor reinicia. Com pouco movimento, isso pode durar alguns dias. O IP completo não é guardado, e esse registro não é ligado ao apelido nem ao identificador.
- Segurança, inclusive antes do aceite: o endereço IP também é usado, só na memória e por cerca de 1 minuto, para limitar o excesso de requisições e proteger o servidor contra abuso.

**"Para que usamos e com que base legal"** — o conteúdo inteiro da seção passa a ser:
> Cada uso dos dados tem uma base legal da LGPD:
- `<strong className="text-white">Consentimento (Art. 7º, I)</strong>`, dado ao aceitar o aviso de privacidade no site ou no app: apelido e identificador aleatório, partidas online, ranking com ELO, vitórias e derrotas e, no app, a exibição de anúncios. Você pode retirar o consentimento a qualquer momento excluindo seus dados (`<Link to="/excluir-dados">veja como excluir</Link>`).
- `<strong className="text-white">Legítimo interesse (Art. 7º, IX)</strong>`: estatística de uso agregada (localização aproximada pelo IP anonimizado e resultado sem nome das partidas locais e contra a CPU), segurança e prevenção de abuso (limite de requisições pelo IP, só na memória) e funcionamento técnico do servidor (a chamada que o acorda). Esses usos acontecem mesmo antes do aceite, usam o mínimo de dados, não são ligados ao seu apelido nem ao identificador e não servem para traçar perfil. Você pode se opor a eles pelo e-mail `<ContactEmail />`; como são necessários para o servidor funcionar com segurança, atender à oposição pode exigir que você deixe de usar o jogo.

> No app Android, o aceite é necessário para usar o app. No site, sem o aceite você ainda pode jogar local e contra a CPU.

**"Crianças e adolescentes"** — acrescentar ao fim do parágrafo:
> Os dados de adolescentes são tratados no seu melhor interesse (Art. 14 da LGPD): só o mínimo para o jogo funcionar, sem perfil de publicidade.

**"Por quanto tempo guardamos"** — o item "Localização aproximada e IP anonimizado: só na memória do servidor, por pouco tempo." é substituído por três itens:
- Apelido durante uma partida online: só na memória do servidor, enquanto a sala existir.
- Localização aproximada e IP anonimizado: só na memória do servidor, entre os últimos 500 acessos, até serem descartados ou o servidor reiniciar. Com pouco movimento, isso pode durar alguns dias.
- IP usado contra abuso: só na memória do servidor, por cerca de 1 minuto.

O item do cookie passa a ser:
- Cookies do site: 1 ano a partir do aceite, ou até você excluir seus dados ou limpar os cookies do navegador.

**"Seus direitos"** — depois da lista "Para exercer esses direitos" e antes do parágrafo da ANPD, acrescentar:
> Você também pode se opor ao tratamento feito com base no legítimo interesse (Art. 18, § 2º), pelo e-mail `<ContactEmail />`. Se você não der o consentimento, no site continua podendo jogar local e contra a CPU; no app, não é possível usar o app.

Seções "Quem é o responsável", "No app Android", "Com quem os dados são compartilhados" e "Alterações desta política": **sem mudança**.

### 1.3 `client/src/pages/ExcluirDados.tsx`
Em "O que é apagado", depois do item "Partidas registradas sem nome…", acrescentar:
- O registro de acesso na memória do servidor (IP anonimizado e localização aproximada) não é ligado a você e some sozinho: fica entre os últimos 500 acessos e se perde quando o servidor reinicia.

### 1.4 `client/src/pages/Perfil.tsx` (aviso LGPD do site)
A lista do aviso passa a ser:
- `<strong>Cookies deste navegador (1 ano):</strong>` criados quando você aceita: um identificador aleatório, seu apelido e o registro deste aceite.
- `<strong>Servidor do jogo, depois do aceite:</strong>` recebe o apelido quando você joga online e guarda identificador, apelido, ELO e vitórias/derrotas se você jogar a ranqueada. As partidas online são registradas sem nome.
- `<strong>Mesmo sem o aceite:</strong>` o servidor estima país, região e cidade pelo IP para estatística de acesso e guarda só o IP anonimizado, em memória; o IP completo não é guardado. O IP também é usado por cerca de 1 minuto contra abuso, e os resultados de partidas locais e contra a CPU vão sem nome, só para estatística.

O parágrafo pequeno passa a ser:
> O site não tem anúncios nem cookies de terceiros, e seus dados não são compartilhados com terceiros: só os provedores que hospedam o site e o servidor os processam. Bases legais (LGPD): consentimento (Art. 7º, I) para apelido, identificador, partidas online e ranking; legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor.

### 1.5 Tela de aceite das páginas online (nova, `RequireConsent`)
- Título (h2): **Aceite o aviso para jogar online**
- Texto: Nas partidas online, seu apelido vai para o servidor e para o adversário, e a ranqueada guarda seu ELO. Por isso, antes, precisamos do seu aceite. Local e contra a CPU funcionam sem ele.
- Botão primário (link para `/perfil`, levando a rota de origem): **Ler o aviso e aceitar**
- Botão secundário (link para `/`): **Voltar**

### 1.6 App — `mobile/app/src/main/res/values/strings.xml`
Mudam só estas duas strings (as demais `privacy_*`, `onboarding_*` ficam como estão):

```xml
<string name="privacy_server">Servidor do jogo: nas partidas online, recebe seu apelido para mostrar ao adversário e registra a partida sem nome. Se você jogar ranqueadas, guarda seu identificador, apelido, ELO e vitórias/derrotas. A cada acesso, estima país, região e cidade pelo endereço IP para estatística e guarda só o IP anonimizado (sem a parte final), em memória; o IP completo não é guardado. O IP também é usado por cerca de 1 minuto, só em memória, para proteger o servidor contra abuso.</string>
<string name="privacy_legal">Bases legais (LGPD): consentimento (Art. 7º, I), dado ao aceitar este aviso, para apelido, identificador, partidas online, ranking e anúncios; legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor, que acontecem mesmo antes do aceite e não são ligados ao seu apelido. Para retirar o consentimento, use Perfil, \"Excluir meus dados\"; para se opor ao legítimo interesse, use o contato da política. Limpar os dados do app ou desinstalá-lo remove tudo deste aparelho.</string>
```

### 1.7 `mobile/PUBLICACAO.md`

**§0, item (15)** passa a ser:
> - [ ] **(15)** Validar com jurídico os pontos de ECA Digital (Lei 15.211/2025) e LGPD: público 13+, anúncios não personalizados para todos, as bases legais (consentimento, Art. 7º, I, para apelido, identificador, partidas online, ranking e anúncios; legítimo interesse, Art. 7º, IX, para estatística de acesso, segurança e funcionamento do servidor, inclusive antes do aceite), o teste de balanceamento do Anexo A de `.claude/plans/2026-11-15-base-legal.md` e, se o controlador for pessoa jurídica, o Art. 15 do Marco Civil da Internet (guarda de registros de acesso por 6 meses).

**§6.1, "Há como pedir a exclusão?"** — depois de "…então nada ligado ao jogador sobra no servidor." acrescentar:
> Um jogador excluído no meio de uma ranqueada ou na fila não é recriado no fim da partida: a exclusão tira o `playerId` das filas e salas em andamento (`server/src/routes/player.ts`, `server/src/sockets/gameSocket.ts`; plano `2026-11-15-base-legal.md`, C5).

**§6.2, linha "Localização > Localização aproximada (derivada do IP) | Servidor do jogo"** — a célula "Obrigatório?" passa a ser:
> **Obrigatória**: o app chama `GET /api/health` em toda abertura, antes do onboarding, e o `ipMiddleware` roda em todas as rotas HTTP (`server/src/app.ts`). Base legal: legítimo interesse (Art. 7º, IX), por isso acontece antes do aceite

As demais células da linha e as demais linhas da tabela **não mudam** (o Data Safety não pergunta base legal; os tipos, finalidades e o "Opcional" de Nome e `playerId` continuam certos: o app só envia apelido e id depois do aceite e só no online).

**§6.3** — acrescentar um item ao fim da lista:
> - **IP usado no limite de requisições:** `express-rate-limit` com armazenamento em memória e janela de 1 min (`server/src/app.ts`, `globalLimiter`), no legítimo interesse (segurança). O IP não é um tipo de dado próprio do Data Safety, e a localização derivada dele já está declarada na seção 6.2, então não há linha nova. A política cita esse uso.

**§7** — o item "a base legal (consentimento, Art. 7º, I, LGPD);" passa a ser:
> - as bases legais: consentimento (Art. 7º, I) para apelido, identificador, partidas online, ranking e anúncios, e legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor, mesmo antes do aceite, com o direito de oposição;

e o item "o que o servidor guarda;" passa a ser:
> - o que o servidor guarda (o IP só anonimizado, em memória; o IP completo não é guardado);

---

## (2) O que o código precisa garantir

| # | Camada | Garantia | Onde |
|---|---|---|---|
| C1 | web | `/online`, `/partida-rapida` e `/ranqueado` só montam a página com `hasConsented === true`. Sem aceite, renderizam a tela 1.5 e **não** chamam `io()` nem emitem eventos. O guarda é um módulo só (`RequireConsent`), aplicado nas três rotas em `App.tsx`; as páginas não ganham checagem própria. | `client/src/App.tsx`, novo `client/src/components/RequireConsent.tsx` |
| C2 | web | "Ler o aviso e aceitar" leva a `/perfil` com a rota de origem (`state.from`). Depois do aceite, o Perfil navega para essa rota; sem origem, para `/` como hoje. Só aceita origem interna começando por `/`. | `client/src/pages/Perfil.tsx` |
| C3 | web | Nenhum cookie é escrito antes do aceite. `ttt_player_id`: lido se existir; se não existir, o id é gerado só em memória e **gravado no `giveConsent`** junto com `ttt_player` e `ttt_consent`. `forgetPlayer` apaga os três e gera um id novo só em memória. `Secure` em HTTPS continua. | `client/src/context/PlayerContext.tsx` |
| C4 | web | Antes do aceite, as únicas chamadas ao servidor são `GET /api/health` (warm-up) e `POST /api/stats/game` sem nome e sem id (o Top 10 só é buscado no `/ranqueado`, que C1 passa a guardar). Nenhuma leva `playerId` ou apelido. O painel admin (`getStats`) não conta: é da equipe. | `main.tsx`, `useReportResult.ts`, `Home.tsx`, `RankedMatch.tsx` |
| C5 | servidor | `DELETE /api/player/:id` (antes de responder `204`) remove das filas `quickmatch`/`ranked` toda entrada com aquele `playerId` e apaga o `playerId` dos `RoomPlayer` das salas em andamento, para `updateRankedElo` cair no `skipped` e nenhum upsert recriar o `Player`. Expor pelo módulo do socket uma função única (ex.: `forgetPlayerInMatches(playerId)`); a rota não mexe em `rooms`/`queues` direto. | `server/src/sockets/gameSocket.ts`, `server/src/routes/player.ts` |
| C6 | servidor | Sem mudança no `ipMiddleware` e no `globalLimiter`; manter: IP bruto nunca entra no `accessLog`; rota guardada como padrão; MemoryStore no rate limit; nada de IP/geo em `GameRecord` ou `Player`. Os testes atuais (`qaHardening.test.ts:65-70`) continuam verdes. | — |
| C7 | app | Sem mudança de código. Continua valendo: `playerId` só criado em `acceptConsent`; apelido/id só saem do aparelho depois do aceite; o único acesso antes do onboarding é `warmUp()`; Ads/UMP só com aceite. Só os textos 1.6 mudam. | `mobile/app/src/main/res/values/strings.xml` |
| C8 | docs | Política (1.2), exclusão (1.3), aviso web (1.4), aviso app (1.6) e `PUBLICACAO.md` (1.7) dizem a mesma coisa. O comentário de `Privacidade.tsx` ("Content mirrors mobile/PUBLICACAO.md…") continua valendo. | — |

## Tarefas por agente

**dev servidor** (`server/`): C5 + teste. Não tocar em `ipMiddleware`/rate limit (C6).
- Aceite: teste novo — dois sockets em ranqueada com `playerId` A e B, `DELETE /api/player/A` → `204`, a partida termina (vitória ou abandono) → `Player.findOne({playerId: A})` é `null`, `B` não muda de ELO, `eloUpdatesTotal{status="skipped"}` incrementa. Outro: A na fila `ranked`, DELETE, depois B entra na fila → não pareia com A carregando `playerId`; o `Player` A não existe depois. `npm test`, `npx tsc --noEmit` e `npm run build` verdes.

**dev web** (`client/`): C1–C4 + textos 1.1–1.5 + testes.
- Aceite: ver W1–W6 abaixo. `npm test` e `npm run build` verdes; JS inicial gzip continua ≤ 100 KB (o guarda entra no chunk principal; as páginas online seguem lazy).

**dev mobile** (`mobile/`): textos 1.6 e 1.7. Sem código Kotlin.
- Aceite: M1–M3 abaixo. `.\gradlew.bat lintDebug assembleDebug` sem erro novo (aspas escapadas).

**qa**: plano de teste abaixo, depois dos três devs (os devs podem rodar em paralelo: não há contrato novo entre camadas).

## (3) Critérios de aceite verificáveis

**Web**
- W1: sem `ttt_consent`, abrir `/partida-rapida`, `/online` e `/ranqueado` mostra "Aceite o aviso para jogar online", e `socket.io-client` `io` **não** é chamado (teste com mock); nenhum `join_*`/`create_room` é emitido.
- W2: com `ttt_consent=true`, as três rotas mostram o `PlayerSetup` como hoje.
- W3: na tela de aceite, "Ler o aviso e aceitar" → `/perfil`; aceitar com apelido → volta para a rota de origem (testado com `/ranqueado`). Origem externa ou ausente → `/`.
- W4: primeira visita sem aceite: `document.cookie` não contém `ttt_player_id`, `ttt_player` nem `ttt_consent`, inclusive depois de jogar Local/CPU até o fim. Depois do `giveConsent`, os três existem (com `Secure` em HTTPS). Cookie `ttt_player_id` legado sem `ttt_consent` é preservado e reutilizado no aceite. Atualizar `playerIdentity.test.tsx` para essa regra.
- W5: `legalPages.test.tsx` passa a exigir também os fragmentos `legítimo interesse`, `Art. 7º, IX`, `Art. 7º, I`, `Art. 18, § 2º`, `últimos 500 acessos`, `IP anonimizado` e `criado quando você aceita`; o fragmento `IP completo não é guardado` continua.
- W6: `grep -n "Base legal: consentimento (Art. 7º, I, LGPD)" client/src` não retorna nada; `grep -n "Bases legais (LGPD)" client/src/pages/Perfil.tsx` retorna 1 linha. `POLICY_VERSION` = `'15 de novembro de 2026'`.

**Servidor**
- S1: testes de C5 (acima) verdes; suíte inteira verde.
- S2: E2E local: aceitar no site, entrar na ranqueada contra o app, excluir os dados do site no meio da partida, terminar → `GET /api/player/<id antigo>` responde `204` (era `404` até a Rodada 3; ver "Decisões da Rodada 3") e o jogador não aparece no `/api/player/leaderboard`.

**App**
- M1: `grep -c "registra o endereço IP" mobile/app/src/main/res/values/strings.xml` = 0; `privacy_server` contém "IP anonimizado" e "o IP completo não é guardado".
- M2: `privacy_legal` contém "Art. 7º, I" e "Art. 7º, IX"; o onboarding e o Perfil mostram os textos novos no emulador sem corte (texto longo dentro do scroll).
- M3: `PUBLICACAO.md` com os cinco trechos de 1.7; `grep -n "consentimento como base legal" mobile/PUBLICACAO.md` não retorna nada.

**Coerência (qa, leitura cruzada)**
- K1: para cada dado (apelido, identificador, ELO/V-D, partida online, resultado Local/CPU, localização/IP anonimizado, IP do rate limit, warm-up, anúncios), a base legal e o momento (antes/depois do aceite) são os mesmos em `Privacidade.tsx`, `Perfil.tsx`, `strings.xml` e `PUBLICACAO.md` §6/§7, e batem com o código (tabela C1–C7).
- K2: captura de rede (DevTools) numa primeira visita sem aceite, navegando por `/`, `/cpu` (uma partida até o fim), `/ranqueado`, `/partida-rapida`, `/online`, `/privacidade`: só `GET /api/health` e `POST /api/stats/game`; nenhum WebSocket; nenhum corpo/URL com `playerId` ou apelido.

## Plano de teste do qa
1. `cd server && npm test`; `cd client && npm test && npm run build` (conferir orçamento WP3); `cd mobile && .\gradlew.bat test lintDebug assembleDebug` (o vermelho conhecido do `QaNameMarksTest` não conta contra este plano, se ainda existir).
2. K2 com o servidor local e `vite preview`.
3. S2 (web × app, um emulador por vez, conforme a regra global).
4. M2 no emulador: onboarding e Perfil.
5. K1: leitura cruzada; listar qualquer frase que contradiga o código.

## Riscos e mitigação
- **Jurídico pode discordar do legítimo interesse** (P1). Mitigação: LIA no Anexo A; a alternativa técnica (não geolocalizar antes do aceite) segue disponível e é local ao `ipMiddleware`.
- **Marco Civil, Art. 15 (P2):** se o controlador for pessoa jurídica com fins econômicos (o app tem anúncios), a lei exige guardar registros de acesso (IP + data/hora) por 6 meses, sob sigilo. Isso contradiz "o IP completo não é guardado". Se o controlador for pessoa física, o Art. 15 não se aplica. Decisão do usuário + jurídico **antes de publicar**; se for PJ, o texto e o servidor mudam (fora deste plano).
- **Consentimento como condição de uso no app (P3):** o app só funciona depois do aceite, que inclui anúncios. A LGPD (Art. 9º, § 3º) exige destaque quando o consentimento é condição do serviço. O texto já diz "o aceite é necessário para usar o app"; o jurídico decide se basta ou se anúncios devem ir para outra base.
- **O servidor confia no cliente:** qualquer cliente pode chamar o socket sem ter aceitado. A garantia é dos clientes oficiais (web e app); declarar isso como limitação no release note.
- **Ranqueada interrompida por exclusão** não dá ELO ao adversário (decisão 5). Baixo impacto; quem exclui perde o próprio registro.
- **Ordem de publicação:** a política nova só vale depois do deploy do servidor (C5, Entrega S e migração `migrate:remove-names`) e da web (C1/C3). Publicar a política junto com o deploy da web, não antes.

## Pendências do usuário
- P1: validar com jurídico as bases legais e o Anexo A.
- P2: controlador é pessoa física ou jurídica? (Marco Civil, Art. 15.)
- P3: jurídico decide se anúncios no consentimento-condição bastam.
- As pendências antigas continuam: `VITE_CONTROLLER_NAME`, `VITE_CONTACT_EMAIL` e o provedor do MongoDB.

---

## Anexo A — Teste de balanceamento do legítimo interesse (Art. 10 da LGPD), rascunho para o jurídico

| Uso | Finalidade legítima e concreta | Necessidade / minimização | Expectativa do titular e impacto | Salvaguardas | Oposição |
|---|---|---|---|---|---|
| Estatística de acesso (localização aproximada) | Saber de onde vêm os acessos para dimensionar o servidor e o produto | IP bruto só durante a requisição; geolocalização local (sem terceiros); guarda só IP anonimizado, país/região/cidade, padrão de rota, método e horário; 500 entradas em memória | Esperado num serviço online; não identifica, não liga a apelido/id, não gera perfil; visível só no painel admin | Memória volátil; sem `playerId` na rota; painel com senha e comparação em tempo constante | Pelo e-mail; atender implica não usar o serviço |
| Segurança / antiabuso | Proteger o serviço gratuito contra excesso de requisições | IP em memória por 60 s (`express-rate-limit`), sem log | Esperado; impacto mínimo | Não persiste; nada além da contagem | Idem |
| Funcionamento técnico (warm-up) | Acordar o servidor do plano gratuito antes do jogo | Requisição sem corpo, sem apelido nem id | Esperado; impacto mínimo | Cai no mesmo registro anonimizado acima | Idem |
| Resultado Local/CPU (web) | Estatística de uso dos modos | Só modo, vencedor, jogadas, duração, dificuldade e, na CPU, o símbolo do humano (grava só `humanWon`); sem nome e sem id | Dado anonimizado; impacto nulo | Validação do payload no servidor (`routes/stats.ts`) | Idem |

Adolescentes (13–17): o tratamento acima segue o melhor interesse (Art. 14; Enunciado CD/ANPD nº 1/2023 admite as bases do Art. 7º para esse público), sem perfil e sem publicidade comportamental.

## Decisões pós-QA (2026-11-15)
- **Decisão 5 confirmada:** numa ranqueada interrompida por exclusão, nenhum dos dois jogadores recebe ELO. O texto da tarefa 1 ("o oponente recebe o ELO normalmente") estava errado; vale este plano. O código já segue a decisão.
- **Decisão 9 (substituída na Rodada 3, ver abaixo):** `GET /api/player/:id` continua respondendo `404` para quem nunca jogou ranqueada. O app (`data/RankingApi.kt`, `myPosition`) trata `404` como "sem posição", e trataria `200 null` ou `204` como erro. A tarefa 4 da web fica como limitação conhecida: um aviso no console, sem impacto de privacidade.
- **Novo bloqueio (E2E):** uma aba aberta antes da exclusão recria o jogador. A correção é no client: ler os cookies de novo antes de `join_ranked_queue` e mandar um `BroadcastChannel` na exclusão. Não usar uma lista de ids excluídos no servidor. Critério: `client/src/__tests__/qaStaleTabDeletion.test.tsx` verde.

## Decisões da Rodada 3 (2026-11-15)
- **Decisão 9 revista: `GET /api/player/:id` responde `204` sem corpo quando o id é válido e não tem perfil** (nunca jogou ranqueada ou foi excluído; as duas situações são indistinguíveis de propósito). Id inválido (fora de `[A-Za-z0-9-]{8,64}`) continua `400`; perfil existente continua `200`. Motivo da revisão: o app ainda não foi publicado, então não há versão antiga dele a preservar; o app (`RankingApi.myPosition`) passou a tratar `204` e `404` como "sem posição", e a web (`api.getPlayer`) resolve `null` com `204`, `404` e `400`. A web antiga da `main` em produção será publicada junto com o servidor novo.
- **Sem login no lançamento** (decisão do usuário): o `playerId` UUID aleatório continua sendo o segredo que dá acesso ao perfil e à exclusão.
- **Aba antiga:** resolvido no client (`confirmConsent` antes de `search`, `createRoom` e `joinRoom`, mais `BroadcastChannel` e o fallback `localStorage['ttt_player_deleted']`). Continua valendo: nada de lista de ids excluídos no servidor.
- **Texto da política:** o resultado da CPU também leva o símbolo do humano, e o servidor grava `humanWon`. `/privacidade` e o Anexo A passaram a dizer isso. O app não envia resultados de Local/CPU, então `PUBLICACAO.md` e `strings.xml` não mudam.
