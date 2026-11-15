# Plano: Entrega 2 — Monetização do app + prontidão para publicação no Play

**Status:** APROVADO pelo usuário em 2026-10-12 (rev. 3 — ver "Revisão 2" e "Revisão 3" no fim) · **Workflow:** workflow-mobile
**Branch:** `feat/android-app` (por cima da Entrega 1; **sem commit** até o fim das Entregas S e 3) · **Repo:** `C:\Users\deskt\Documents\Repos\TicTacToeInfinite`
**Base:** plano da Entrega 1 (rev. 3) em `.claude/plans/2026-10-11-android-app-port-ranking.md` — continua valendo no que não for alterado aqui.

## Objetivo
1. Anúncios AdMob não personalizados e compra única "Remover anúncios" via Play Billing.
2. App **pronto para publicação segura** seguindo as regras atuais do Google Play: exclusão de dados no app, aviso de privacidade correto, AAB com upload key, 16 KB, PBL 8+, in-app updates, roteiro de publicação (Data Safety, classificação, declarações) e material da loja.

## Fora do escopo
Anúncios personalizados, rewarded, app open, assinaturas; verificação de compra no servidor; compra valendo entre app e web; qualquer mudança no servidor (Entrega S) ou na web (Entrega 3); bloqueio por versão mínima no servidor; reconexão à partida (melhoria pós-lançamento); arte final da loja; testes instrumentados de UI.

## Decisões do debate
1. **Sem contas ainda.** Debug **sempre** com IDs de teste oficiais do Google. Release lê `velha.admob.appId`, `velha.admob.bannerId`, `velha.admob.interstitialId` de `local.properties`/variáveis de ambiente e **falha o build se faltarem**; release com IDs de teste do Google imprime aviso. Teste de compra real fica com o usuário após criar as contas.
2. **Só anúncios não personalizados (NPA) para todos**; permissão `AD_ID` removida; conteúdo máximo **PG**; público-alvo **13+**; UMP só onde a lei exige (UE/Reino Unido/Suíça). Motivos: ECA Digital (Lei 15.211/2025) e LGPD — validar com jurídico.
3. **Posicionamento:** banner adaptativo no rodapé de Menu, Ranking, Perfil e lobbies online (pré-partida); **nunca** no tabuleiro, durante partida, no onboarding ou na tela de compra. Intersticial **só em Local e CPU**, no máximo 1 a cada 3 partidas terminadas e ≥ 3 min de intervalo, na transição "Jogar de novo"/"Voltar" após o resultado; nunca online. Intersticial não carregado → segue sem anúncio (nunca espera).
4. **Produto:** `remove_ads` (ID permanente), compra única não consumível, **R$ 1,99** no Play Console; app mostra o preço localizado do Play.
5. **Fluxo de compra [rev. 2: + flag `com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT=true` no manifest; verificado por captura de rede]:** card no Perfil + link "Remover anúncios" ao lado do banner; `PENDING` (Pix/boleto) → "Pagamento pendente", anúncios continuam; `PURCHASED` → acknowledge e anúncios somem na hora; consulta ao abrir e ao voltar (restaura; reembolso/revogação → anúncios voltam); cache do direito no DataStore para offline, Play é a fonte da verdade; **quem comprou não inicializa SDK de anúncios nem UMP**.
6. **Verificação só local** pelo Play Billing; compra ligada à conta Google, **nunca ao `playerId`**; risco de APK pirateado aceito.
7. **Web (Entrega 3):** compra não cruza plataformas; web publica `/privacidade`, `/excluir-dados` e `app-ads.txt` estático em `https://velha-infinita.vercel.app` (hoje `/app-ads.txt` devolve o HTML do SPA por causa do rewrite); web troca `playerId` para `crypto.randomUUID()`.
8. **Aviso de privacidade novo** (onboarding e Perfil): app exibe anúncios do Google AdMob; o Google coleta IP, informações do app/aparelho e App Set ID para anúncios não personalizados, medição e prevenção de fraude; o servidor do jogo guarda apelido, ELO e localização aproximada derivada do IP; quem compra deixa de receber anúncios e de ter dados enviados ao AdMob; link para a política; menção a "Excluir meus dados". Sai "não compartilhados com terceiros". Sem fluxo de re-aceite (app não publicado).
9. **M7.5 ajustado [rev. 2]:** "nenhuma WebView **própria** do app"; componentes de AdMob/UMP/Billing/WorkManager só se não exportados ou protegidos por permissão signature/privileged/development (ex.: `androidx.work.impl.diagnostics.DiagnosticsReceiver` com `DUMP`, `SystemJobService` com `BIND_JOB_SERVICE`); permissões aceitas: `INTERNET`, `ACCESS_NETWORK_STATE`, `com.android.vending.BILLING`, `WAKE_LOCK`, `FOREGROUND_SERVICE` (sem `foregroundServiceType`) e as exigidas pela lib de in-app update (cada uma verificada e justificada); **ausentes**: `AD_ID`, `ACCESS_ADSERVICES_TOPICS`, `ACCESS_ADSERVICES_ATTRIBUTION`, `ACCESS_ADSERVICES_AD_ID` (opt-out de Privacy Sandbox via `tools:node="remove"`); cleartext desligado; `playerId` nunca enviado ao AdMob (sem user ID nem parâmetros customizados).
10. **QS1:** "segredo do jogador" sai dos bloqueios — o `playerId` (UUID 122 bits, nunca exposto pelo servidor) já funciona como token secreto. Regra permanente: `playerId` nunca em tela, log ou resposta pública. Jogar contra si mesmo com dois aparelhos = limitação de integridade do ranking.
11. **QS2:** exclusão de dados: `DELETE /api/player/{playerId}` (Entrega S) + "Excluir meus dados" no Perfil do app + `/excluir-dados` na web (caminhos app, web e e-mail).
12. **QS3:** servidor (rota DELETE, sanitização de nomes, `GameRecord` sem nomes + migração dos antigos) = **Entrega S**, pelo `frontend-developer`, logo após esta entrega; o qa da Entrega S valida o botão do app contra a rota real.
13. **QS4:** reconexão à partida **não bloqueia** a publicação.
14. **QS5:** controle de versão via **In-App Updates** (fluxo flexível); versão mínima só quando o protocolo quebrar.
15. **QS6:** e-mail público dedicado e nome do controlador = **pendência do usuário**. O app não exibe e-mail.
16. **QS7:** dev gera `mobile/PUBLICACAO.md` e `mobile/store/`; issue-planner revisa o Data Safety contra o código antes do release note.
17. **QS8:** `app-ads.txt` em `velha-infinita.vercel.app`; domínio próprio só se o AdMob não verificar.
18. **Publicação:** AAB via `bundleRelease` assinado com a **upload key** (config de assinatura existente, documentada como upload key; Play App Signing guarda a chave do app); `versionCode` 1, `1.0.0`; target/compile 36 (exigido desde 31/08/2026); **Play Billing Library 8+** (exigida desde 31/08/2026); **páginas de 16 KB** verificadas.

## Contrato
**Novo — consumido pelo app, implementado na Entrega S:**

| Rota | Resposta | Significado |
|---|---|---|
| `DELETE /api/player/{playerId}` | `204` | Apagou **ou** não existia (idempotente; não revela se um id existe) |
| | `400 {message}` | `playerId` fora de `^[A-Za-z0-9-]{8,64}$` |
| | `429` / `5xx` | Erro |

Efeito: remove o documento `Player` (apelido, ELO, V/D). No app, qualquer resposta ≠ `204` — **inclusive `404`**, que é o que o servidor atual (sem a rota) devolve — ou erro de rede → "Não foi possível excluir agora. Tente de novo." e **nada é apagado localmente**.

REST e Socket.io da Entrega 1: sem mudança.

## Tarefas — mobile-developer
**M8. Seams de Billing e anúncios** — Duas interfaces pequenas, cada uma com adaptador real e fake: `EntitlementGateway` (`state: Flow<Entitlement>` = NONE/PENDING/OWNED, `refresh()`, `launchPurchase(activity)`, `price`) e `AdsGateway` (preparar consentimento/inicializar, banner, carregar/mostrar intersticial). O fake de Billing alimenta um **simulador de compra só em `src/debug`** (inexistente no release) para NONE/PENDING/OWNED/reembolso. **Aceite:** regras de produto (frequência, direito, "comprou não inicializa") testáveis na JVM sem SDK.

**M9. Play Billing** — PBL 8+, produto `remove_ads`, pending purchases habilitado, acknowledge de `PURCHASED`, consulta ao abrir e ao voltar, revogação, cache do direito no DataStore. Billing/produto indisponível → "Compra indisponível no momento" sem crash. Card no Perfil + link ao lado do banner. **Aceite:** testes JVM da máquina de estados (NONE→PENDING→OWNED, PENDING→cancelado, OWNED→revogado, offline com cache OWNED, acknowledge chamado uma vez); no emulador sem Play Console, "Compra indisponível" sem crash.

**M10. AdMob + UMP** — Google Mobile Ads + UMP. Só se o direito ≠ OWNED: atualizar consentimento → formulário se exigido → inicializar e carregar só se `canRequestAds`. Entrada "Opções de privacidade de anúncios" no Perfil quando o UMP exigir. Requisição NPA pelo mecanismo **atual e documentado** do SDK (dev confirma e registra). `maxAdContentRating` PG. `AD_ID` removida (`tools:node="remove"`). Banners e intersticial exatamente como a decisão 3. IDs de teste no debug; IDs do release via propriedades (decisão 1). Configuração de depuração do UMP (geografia/aparelho de teste) **só no debug**. **Aceite:** testes JVM da frequência com relógio injetável (3 partidas, 3 min, nunca online, não bloqueia sem anúncio) e de "OWNED não inicializa Ads nem UMP"; release sem IDs falha com mensagem clara; release com IDs de teste imprime aviso.

**M11. Privacidade e exclusão** — Texto novo (decisão 8) no onboarding e no Perfil. Link para `BuildConfig.PRIVACY_URL` (padrão `https://velha-infinita.vercel.app/privacidade`), abrindo no navegador externo (não WebView). "Excluir meus dados" no Perfil com diálogo de confirmação (o que é apagado; a compra fica na conta Google). Chama o `DELETE`: `204` → limpa dados do jogador e cache de direito no DataStore (re-consulta o Play) e volta ao onboarding com id novo; qualquer outra resposta/erro de rede → mensagem, nada apagado. **Aceite:** testes JVM com servidor HTTP fake (ex.: MockWebServer só em `testImplementation`) para 204, 400, 404, 500, 429 e queda de rede; contra o servidor local atual (sem a rota), erro e dados mantidos.

**M12. Atualizações** — In-App Updates, fluxo flexível na abertura; fora do Play (adb/emulador) falha em silêncio. **Aceite:** sem crash nem mensagem instalado por adb.

**M13. Build de publicação** — `bundleRelease` gera AAB assinado pela config existente, documentada como **upload key** em `mobile/README.md`. R8 com as regras dos SDKs. 16 KB verificado (todas as `.so` do AAB/APK, inclusive de Ads/UMP/Billing). `versionCode` 1, `1.0.0`. Manifest conforme decisão 9. **Aceite:** `.\gradlew.bat test assembleDebug lintDebug bundleRelease assembleRelease` passa com assinatura e IDs fornecidos; `zipalign -c -P 16 -v 4` no APK release passa; relatório lista permissões e componentes exportados do manifest mesclado.

**M14. Roteiro e material da loja** — `mobile/PUBLICACAO.md`: passo a passo cobrindo todas as tarefas manuais abaixo; **rascunho do Data Safety** baseado no código do app, do servidor (`server/src/middleware/ipMiddleware.ts`, `models/Player.ts`, `models/GameRecord.ts`) e na documentação oficial de dados de AdMob/UMP/Billing, citando fontes; respostas do IARC; declarações (público 13+, anúncios sim, acesso sem login, não destinado a crianças); textos da ficha em PT-BR (título, descrição curta e completa); URLs de política e exclusão; roteiro do teste fechado. `mobile/store/`: ícone 512×512 PNG, feature graphic 1024×500, ≥ 4 capturas de celular do emulador **sem anúncio de teste visível**. **Aceite:** arquivos existem com dimensões corretas; Data Safety cita a origem de cada item.

**Relatório do dev:** comandos e resultados; bibliotecas e versões (Ads, UMP, Billing, App Update); mecanismo NPA; permissões e componentes do manifest mesclado; resultado do 16 KB; critério a critério M8–M14; atalhos `shortcut:`; o que não foi verificado.

## Bloqueia a publicação e não é deste app
- **Entrega S (servidor Node, `frontend-developer`, antes da Entrega 3):** `DELETE /api/player/{playerId}`; `GameRecord` sem nomes + migração única removendo nomes antigos; sanitização de nomes (controle/invisíveis).
- **Entrega 3 (web):** `/privacidade` (controlador, dados de web/app/servidor/AdMob, base legal, direitos LGPD, contato); `/excluir-dados`; `app-ads.txt` estático; `crypto.randomUUID()` no `playerId` da web; botão de exclusão no Perfil da web; monetização web.
- **Repositório:** merge + deploy de `fix/telas-ranking-metricas`.

## Tarefas manuais do usuário
**Play Console:** (1) conta pessoal (US$ 25) e verificação de identidade; (2) registro do app na verificação de desenvolvedor Android (obrigatória no Brasil desde 30/09/2026); (3) criar `com.velhainfinita.app` com Play App Signing; (4) guardar upload key e senhas num gerenciador de senhas; (5) produto `remove_ads` a R$ 1,99 + testadores de licença; (6) Data Safety, IARC, público-alvo, anúncios, acesso ao app, URLs de política e exclusão (via `PUBLICACAO.md`); (7) ficha da loja com e-mail público; (8) **teste fechado com ≥ 12 testadores por 14 dias seguidos** (zera se cair abaixo de 12; uso real é verificado); (9) teste de compra real (pendente, comprado, reembolso).
**AdMob:** (10) conta, app e blocos banner + intersticial; (11) mensagem GDPR no UMP; (12) verificar `app-ads.txt`; (13) IDs reais em `local.properties` só para gerar o release.
**Outros:** (14) **informar e-mail público de contato e nome do controlador para a política de privacidade**; (15) validar com jurídico os pontos de ECA Digital/LGPD.

## Riscos e mitigação
| Risco | Mitigação |
|---|---|
| Clique no próprio anúncio real banir a conta AdMob | Debug só com IDs de teste; IDs reais só por propriedade no release |
| Publicar com IDs de teste (sem receita) | Aviso no build + checklist no `PUBLICACAO.md` |
| Data Safety incorreto (motivo de remoção) | Rascunho com fontes + revisão do issue-planner contra o código |
| Compra pendente liberada antes de paga, ou não confirmada e auto-reembolsada | Máquina de estados testada; acknowledge só em `PURCHASED` |
| Intersticial atrapalhando partida / clique acidental | Só offline, na transição, frequência limitada, sem banner no tabuleiro |
| Dados de quem pagou indo para o AdMob | OWNED não inicializa o SDK |
| Exclusão parcial (local sim, servidor não) | Só apaga local após `204` |
| Exclusão indisponível até a Entrega S | Bloqueia publicação; app trata o `404` atual como erro |
| Simulador de compra vazar para o release | Só em `src/debug`; qa verifica o dex do release |
| `.so` de SDK desalinhada a 16 KB | zipalign no release |
| `app-ads.txt` não verificado em `vercel.app` | Plano B: domínio próprio; app não muda |
| APK maior | Aceito; medido no relatório |
| Compra real só testável com Play Console | Usuário testa após criar a conta; registrado no release note |

## Plano de teste — qa
1. **Builds/testes:** `.\gradlew.bat test assembleDebug lintDebug`; `bundleRelease` e `assembleRelease` com keystore temporária fora do repo e IDs de teste do Google via propriedade (aviso aparece); sem IDs, release falha; `apksigner verify`; `zipalign -c -P 16 -v 4`. Testes JVM de M8–M11 verdes, sem regressão nos 80 da Entrega 1.
2. **Emulador android-36.1 (Play Store), um por vez** (regra global): checar `adb devices` e processos `emulator`/`qemu-system-*`; se houver um de outra sessão, aguardar sem enviar input; fechar ao terminar. Servidor e web locais como na Entrega 1. Nunca produção.
3. **Anúncios (debug, IDs de teste):** banner em Menu, Ranking, Perfil e lobbies online; **ausente** no tabuleiro, partida online, onboarding e tela de compra; intersticial após 3 partidas offline, na transição; nenhum intersticial online; sem rede o app joga normalmente.
4. **UMP:** geografia de depuração UE → formulário aparece e "Opções de privacidade" no Perfil; fora da UE → nada; recusar → app funciona.
5. **Compra (simulador debug):** NONE→PENDING ("Pagamento pendente", anúncios mantidos); PENDING→OWNED (banners e intersticial somem na hora); reabrir OWNED → logcat sem inicialização de Mobile Ads/UMP; revogação → anúncios voltam; Billing real sem Play Console → "Compra indisponível" sem crash.
6. **Privacidade e exclusão:** texto novo sem "não compartilhados com terceiros"; link abre `https://velha-infinita.vercel.app/privacidade` no navegador externo; "Excluir meus dados" contra o servidor local atual → erro e dados mantidos; 204/400/500/rede pelos testes JVM. E2E com a rota real fica para o qa da Entrega S.
7. **[rev. 2] Captura de rede** (emulador com `-tcpdump` ou proxy): com direito OWNED (abrir, navegar pelas telas com banner, jogar offline) e na UE antes do consentimento → **nenhuma** consulta DNS/conexão a domínios de anúncios/medição do Google (`googleads`, `doubleclick`, `googlesyndication`, `app-measurement.com` e afins); controle: com NONE e consentimento dado, o tráfego aparece. Listar domínios observados em cada caso.
8. **Release (AAB/APK):** manifest mesclado conforme decisão 9 (rev. 2), sem `AD_ID` nem as 3 permissões `ACCESS_ADSERVICES_*`; flag `DELAY_APP_MEASUREMENT_INIT=true` presente; permissões listadas e justificadas; só `MainActivity` exportada sem permissão; sem debuggable; cleartext desligado; **classes/strings do simulador ausentes no dex**; `playerId` ausente do logcat e das requisições de anúncio; `git status` sem keystore, `local.properties` ou IDs reais.
9. **In-App Updates:** instalado por adb, sem crash nem mensagem.
10. **Loja:** `PUBLICACAO.md` cobre todas as tarefas manuais (Data Safety inclui o SDK de medição `play-services-measurement-sdk-api`); `mobile/store/` com dimensões corretas e capturas sem anúncio de teste.
11. **Veredito** APROVADO/REPROVADO com bugs reproduzíveis; máximo 2 ciclos com o dev.

## Revisão 2 (2026-10-12, aprovada pelo usuário — "pode seguir")
Motivo: ao integrar o AdMob (M10), o manifest mesclado ganhou permissões fora da decisão 9 e o SDK de medição embutido envia eventos na abertura por padrão.
- **QP1:** remover `ACCESS_ADSERVICES_TOPICS`, `ACCESS_ADSERVICES_ATTRIBUTION`, `ACCESS_ADSERVICES_AD_ID` (opt-out documentado de Privacy Sandbox; Topics contradiz a decisão 2); aceitar `WAKE_LOCK` e `FOREGROUND_SERVICE` sem tipo (WorkManager/medição; o app não usa foreground service). Componentes exportados do WorkManager (`DiagnosticsReceiver`/`DUMP`, `SystemJobService`/`BIND_JOB_SERVICE`) já cabem na regra.
- **QP2:** `com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT=true` no manifest, para a medição só começar quando o app inicializar o SDK de anúncios (o que nunca acontece com OWNED nem antes do UMP). Verificação por captura de rede (OWNED e UE pré-consentimento → nenhum tráfego de anúncios/medição). **Se ainda houver tráfego, o dev para e reporta; não remover `MobileAdsInitProvider`** (não documentado).
- Confirmados: NPA via extra `npa=1` (`addNetworkExtrasBundle(AdMobAdapter)`) + `MAX_AD_CONTENT_RATING_PG`; versões Ads 25.5.0, UMP 4.0.0, Billing 9.1.0 (PBL 9 ≥ 8), App Update 2.1.0; `play-services-measurement-sdk-api` deve constar no Data Safety.

## Revisão 3 (2026-10-12) — Performance entra na definição de pronto
Motivo: o usuário definiu "pronto" como **seguro, seguindo as regras da Play Store e com performance** e pré-aprovou planos e entregas restantes. Nenhum critério de performance existia para as Entregas 1 e 2.

### Ciclo do dev (M15 — Performance), depois do veredito final do qa do ciclo 2
1. **Módulo `:baselineprofile`** (plugin `androidx.baselineprofile` + Macrobenchmark, só teste — não vai no APK) com:
   - gerador de **Baseline Profile + Startup Profile** cobrindo: abertura → Menu → partida Local completa (≥ 9 jogadas, inclui sumiço de peça) → Ranking (estado de erro offline serve) → Perfil → Menu;
   - `StartupBenchmark` (cold, `CompilationMode.None()` vs `CompilationMode.Partial(BaselineProfileMode.Require)`, ≥ 10 iterações);
   - `GameFrameBenchmark` (`FrameTimingMetric`) na partida Local + navegação Menu→Ranking→Perfil.
   - Emulador: `androidx.benchmark.suppressErrors=EMULATOR` permitido (números indicativos). Perfil gerado commitado em `app/src/main/generated/baselineProfiles/` (ou o caminho padrão do plugin).
2. **`ReportDrawn`/`reportFullyDrawn`** quando o Menu (ou o onboarding, no primeiro uso) estiver desenhado com dados reais (consentimento/apelido lidos do DataStore).
3. **StrictMode só no debug** (`detectDiskReads/Writes`, `detectNetwork`, `penaltyLog`) na `VelhaApp`; nenhuma violação de código do app no caminho de abertura e de jogo (violações dos SDKs são listadas, não corrigidas).
4. **Teste JVM de tempo da IA**: `chooseMove` em `insane` sobre um conjunto fixo de posições (abertura, meio, com 3 peças de cada lado) — p99 ≤ 100 ms na JVM da máquina de dev (a IA já roda em `Dispatchers.Default`).
5. Sem mudança no manifest do release (sem `profileable shell` no release; o plugin usa build types próprios de benchmark).

### Critérios de performance (metas; medidas no emulador android-36.1 x86_64 — indicativas, o relatório traz os números)
| # | Critério | Meta | Como medir |
|---|---|---|---|
| P1 | Cold start (TTID) com Baseline Profile | mediana ≤ 1000 ms; **não pior** que `CompilationMode.None` (delta reportado) | `StartupBenchmark`; conferência com `adb shell am start -W -S` (10 execuções, release, mediana de `TotalTime`) |
| P2 | Tempo até o Menu utilizável (TTFD via `ReportDrawn`) | mediana ≤ 1500 ms | `StartupBenchmark` (`timeToFullDisplayMs`) |
| P3 | Anúncios fora do caminho crítico | TTID com direito NONE ≤ 110% do TTID com OWNED; `MobileAds.initialize` fora da thread principal; 0 linhas `Choreographer: Skipped ≥ 30 frames` na abertura | `am start -W` nos dois estados (simulador debug/benchmark); revisão de código; logcat |
| P4 | Thread principal limpa | 0 violações StrictMode originadas no pacote `com.velhainfinita.app` (abertura, Local, CPU, Ranking, Perfil, lobby online) | logcat do debug |
| P5 | Fluidez | `gfxinfo`: janky frames ≤ 5% e **0 frozen frames** (> 700 ms) no roteiro do tabuleiro + navegação; `FrameTimingMetric` `frameDurationCpuMs` P90 ≤ 16 ms | `adb shell dumpsys gfxinfo com.velhainfinita.app reset` → roteiro → `dumpsys gfxinfo`; `GameFrameBenchmark` |
| P6 | IA não trava | `chooseMove` insane p99 ≤ 100 ms (JVM); nenhuma jogada da CPU > 1 s no emulador | teste JVM; observação E2E |
| P7 | Tamanho | APK release ≤ 5 MB; download estimado do AAB para o emulador/arm64 ≤ 5 MB | tamanho do arquivo; `bundletool build-apks` + `get-size total` |
| P8 | Baseline Profile entregue | `baseline.prof` presente no APK (`assets/dexopt/`) e no AAB (`BUNDLE-METADATA/com.android.tools.build.profiles/`); após `adb shell cmd package compile -f -m speed-profile com.velhainfinita.app`, o `ProfileVerifier`/`dumpsys package dexopt` indica compilação com perfil | inspeção do zip; adb |

Fora do escopo de performance: aparelhos físicos low-end, métricas de produção (Android vitals — acompanhar no Play Console após o lançamento), memória/vazamentos (sem sinal de problema; LeakCanary não entra).
