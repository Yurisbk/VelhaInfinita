# App Android: anúncios, "Remover anúncios" e prontidão para o Google Play (Entrega 2)

**Data:** 2026-11-15 (plano de 2026-10-12) · **Workflow:** workflow-mobile · **Plano:** `.claude/plans/2026-10-12-android-monetizacao-publicacao.md` (rev. 3) · **QA:** REPROVADO (E2E no emulador). A rodada JVM/estática foi APROVADA em 2026-11-15.

> **Rodada 2 (2026-11-15):** a situação atual, os números novos e o que falta estão na seção "Rodada 2 (2026-11-15)", no fim deste arquivo. Ela tem precedência sobre o resto do texto.

> **Não publicar e não mergear ainda.** O QA do E2E no emulador reprovou por três motivos:
> 1. Bug de nomes com marcas combinantes: o teste `QaNameMarksTest` está vermelho de propósito, então `gradlew test` falha.
> 2. Meta P5 (fluidez) não atingida no emulador.
> 3. Anúncios, UMP e a captura de rede de controle não foram verificados: o Norton do host intercepta o TLS do emulador.
>
> Nada foi commitado. Ver "Bloqueios" no fim.

## Resumo
O app passa a mostrar anúncios do Google, sempre não personalizados, e ganha a compra única "Remover anúncios" (R$ 1,99). Também ganha "Excluir meus dados" no Perfil, aviso de privacidade novo e atualização pelo Play. O pacote de publicação (AAB, roteiro do Play Console e material da loja) está pronto. Nada foi enviado ao Play.

## Novidades
- **Anúncios AdMob** (Ads 25.5.0, UMP 4.0.0):
  - sempre não personalizados (extra `npa=1`) e conteúdo máximo PG;
  - banner adaptativo no rodapé de Menu, Ranking, Perfil e lobbies online; nunca no tabuleiro, em partida, no onboarding ou na tela de compra;
  - intersticial só em Local e CPU, no máximo 1 a cada 3 partidas e com 3 min de intervalo, na transição depois do resultado;
  - UMP só onde a lei exige (UE, Reino Unido e Suíça), com "Opções de privacidade de anúncios" no Perfil quando exigido.
- **"Remover anúncios"** (Play Billing 9.1.0, produto `remove_ads`, compra única):
  - Pix/boleto pendente mostra "Pagamento pendente", e os anúncios continuam;
  - compra concluída faz os anúncios sumirem na hora;
  - reembolso ou revogação traz os anúncios de volta;
  - Billing indisponível mostra "Compra indisponível no momento", sem crash;
  - quem comprou **não inicializa** o SDK de anúncios nem o UMP. Verificado no emulador: 0 tráfego para domínios de anúncio ou medição com OWNED.
- **Privacidade:**
  - aviso novo no onboarding e no Perfil (AdMob, telemetria do Billing, servidor, compra, base legal e exclusão), com link para `https://velha-infinita.vercel.app/privacidade` no navegador externo;
  - removidos `AD_ID` e as três `ACCESS_ADSERVICES_*`;
  - `DELAY_APP_MEASUREMENT_INIT=true` no manifest.
- **"Excluir meus dados"** no Perfil:
  - confirmação, depois `DELETE /api/player/:id`;
  - só com `204` o app apaga os dados locais e volta ao onboarding com id novo;
  - qualquer outra resposta ou falta de rede mostra "Não foi possível excluir agora. Tente de novo." e mantém os dados.
  - Verificado E2E contra o servidor local: 204, depois 404 no id antigo; offline, DataStore idêntico byte a byte.
- **In-App Updates** (2.1.0, fluxo flexível). Instalado por adb, falha em silêncio.
- **Build de publicação:**
  - AAB assinado com upload key (`mobile/README.md`);
  - release sem IDs do AdMob falha em `checkReleaseConfig`; com IDs de teste, imprime aviso;
  - versionCode 1, 1.0.0, minSdk 26, target/compileSdk 36;
  - páginas de 16 KB: zipalign `-P 16` ok, e as 8 `.so` com LOAD align 16384.
- **Performance (M15):**
  - módulo `:baselineprofile` com Baseline e Startup Profile (regenerados no E2E: 22.324 regras), `StartupBenchmark` e `GameFrameBenchmark`;
  - `ReportDrawn`;
  - StrictMode só no debug;
  - teste JVM de tempo da IA.
- **Roteiro e loja:**
  - `mobile/PUBLICACAO.md`: Play Console, AdMob, Data Safety com fontes, IARC, ficha e teste fechado;
  - `mobile/store/`: ícone 512×512, feature graphic 1024×500 e 5 capturas 1080×1920, sem anúncio visível.

## Correções
- Ao reinstalar ou trocar de aparelho, o direito de compra fica desconhecido até o Play responder. Antes, o cache vazio virava NONE na hora e quem já tinha comprado iniciava UMP e Ads. Arquivo: `monetization/Entitlement.kt`; teste `QaRestoredOwnerTest`.
- Falha de disco (`IOException`) durante "Excluir meus dados" vira erro na tela, sem crash. Arquivo: `data/DataDeletion.kt`.
- `PUBLICACAO.md` §0, §6.1, §6.2 e Nota 1 alinhados ao servidor da Entrega S (IP só anonimizado, `GameRecord` sem nomes, rota DELETE real).

## Mudanças de contrato / breaking changes
Nenhuma no protocolo existente. O app passa a consumir `DELETE /api/player/:id` (implementado na Entrega S). Ele trata qualquer resposta diferente de `204` como erro, inclusive o `404` do servidor que está em produção hoje.

## Banco de dados
Nenhuma.

## Como testar
1. Em `mobile/`, rode `.\gradlew.bat clean test assembleDebug lintDebug bundleRelease assembleRelease`, com keystore temporária fora do repo e os IDs de teste do Google via propriedade.
   - Hoje o resultado é 145 testes com 3 falhas, todas do `QaNameMarksTest`. Antes desse teste eram 142/142 em debug e em release.
   - Lint: 0 erros e 12 avisos de versão.
2. Rode o release sem IDs: deve falhar com mensagem clara.
3. No APK release, rode `apksigner verify` e `zipalign -c -P 16 -v 4`.
4. Emulador android-36.1, um por vez: simulador de compra (só debug) NONE → PENDING → OWNED → revogado; Perfil → "Excluir meus dados" contra o servidor local da Entrega S.

## Métricas medidas
| Meta | Resultado | Situação |
|---|---|---|
| P1 TTID frio (StartupBenchmark, 10×), mediana ≤ 1000 ms e não pior que None | Partial 690,3 ms × None 699,4 ms (−1,3%); `am start -W -S` release 364,0 ms (após speed-profile 388,5 ms) | ok |
| P2 TTFD, mediana ≤ 1500 ms | 863,3 ms com perfil (957,4 ms sem) | ok |
| P3 NONE ≤ 110% de OWNED; 0 linhas `Skipped ≥ 30 frames` | NONE em 83–90% do OWNED; 0 em 20 aberturas a frio. Houve 1 ocorrência de 53 frames no 1º aceite após instalar, vinda do WebView do UMP | ok, com ressalva |
| P4 0 violações StrictMode do app | 0 do app; 1 do SDK do UMP (DiskRead de 14 ms) | ok |
| P5 janky ≤ 5%, 0 frozen, `frameDurationCpuMs` P90 ≤ 16 ms | janky 7,88%; 0 frozen; P90 46,0 ms. Calibração com o app Configurações no mesmo emulador: 9,52% janky | **não atingida** |
| P6 IA insane p99 ≤ 100 ms (JVM); nenhuma jogada > 1 s | release 33,8 ms e debug 70,5 ms; no emulador, máx. 686 ms | ok |
| P7 APK ≤ 5 MB; download do AAB ≤ 5 MB | APK 4.338.719 B; download arm64 3.654.554 B, x86_64 3.654.469 B (bundletool 1.18.3) | ok |
| P8 perfil no APK/AAB e compilado | `baseline.prof` 8.259 B; dexopt `speed-profile` | ok |

Os números do emulador x86_64 são indicativos, como diz o plano. Não houve medição em aparelho físico.

## Débitos técnicos e limitações conhecidas
- Atalho `shortcut:` em `mobile/app/src/main/java/com/velhainfinita/app/monetization/Ads.kt:81`: a contagem do intersticial fica só em memória e zera ao reabrir o app, então os 3 min não valem entre sessões. Revisitar: persistir no DataStore se isso incomodar.
- `:app:generateBaselineProfile` falha no Windows (gRPC do UTP). O perfil foi regenerado à mão com `am instrument` e precisa ser regenerado a cada mudança relevante de código.
- Depois de reinstalar, os anúncios ficam desligados até o Play responder. Isso pode passar dos 10 s do relatório e chegar a uns 20 s, porque o refresh espera o preço antes das compras (bug baixo).
- Bugs abertos:
  - **Média:** o app descarta marcas combinantes (`\p{M}`) que servidor e web aceitam. `José Ạ̈` aparece sem o trema no app, e `रवि` é rejeitado como apelido. Correção provável em `isAllowed` (`InputValidation.kt:36-37`), mais o comentário "limite em UTF-16, igual ao servidor", que está desatualizado.
  - **Baixa:** depois do `204`, a limpeza local espera o Play (7,2 s medidos). Se o processo morrer nesse intervalo, o aparelho mantém o id antigo. A ordem certa é limpar o jogador primeiro e consultar o Play depois.
  - **Baixa (texto):** `privacy_server` diz "registra o endereço IP", mas a política e o servidor guardam só o IP anonimizado.
- Fora do escopo (plano): anúncios personalizados, rewarded e app open; verificação de compra no servidor; compra valendo entre app e web; reconexão à partida; arte final da loja; testes instrumentados de UI.
- **Não verificado:**
  - posição dos banners, frequência do intersticial e formulário do UMP com geografia UE, pelo QA no emulador desta rodada;
  - captura de rede na UE antes do consentimento;
  - controle NONE com `googleads`/`doubleclick` (o TLS falha por causa do Norton);
  - repro do bug 1 com backup e reinstalação no aparelho;
  - bug 2 no aparelho (só na JVM);
  - compra real (exige Play Console);
  - release contra a produção;
  - aparelho físico;
  - tolerância de 60 s em segundo plano no Android ≤ 14 (pendente desde a Entrega 1).

## Riscos
- Publicar com P5 abaixo da meta: no emulador até o app Configurações fica acima de 5% de janky, então o número pode ser do emulador. Só um aparelho físico separa as duas coisas.
- Data Safety errado tira o app da loja. A revisão do issue-planner sobre o §6 está no release note da Entrega 3, que também lista as contradições encontradas.
- Publicar com IDs de teste deixa o app sem receita. O build avisa, e o §2b do `PUBLICACAO.md` tem o checklist.
- Clique no próprio anúncio real pode banir a conta AdMob. Por isso o debug usa sempre IDs de teste.
- APK pirateado pode liberar a remoção de anúncios. Risco aceito na decisão 6.
- O `applicationId` `com.velhainfinita.app` não pode mudar depois da primeira publicação.

## Rodada 2 (2026-11-15)

**Planos:** `.claude/plans/2026-11-15-base-legal.md` e a rev. 3 do plano da Entrega 2 · **QA mobile:** APROVADO (JVM, build e análise estática) · **E2E no emulador:** REPROVADO · **Detalhe técnico:** `docs/release-notes/2026-11-15-android-rodada-2.md`

> **Continua sem poder publicar.** Do lado do app faltam duas coisas: (1) regenerar o Baseline Profile e medir P1 de novo, porque no emulador o TTID com perfil ficou pior que sem; (2) confirmar P5 num aparelho físico. Nada foi commitado.

### Bloqueios da rodada 1: situação
| Bloqueio da rodada 1 | Situação | Evidência |
|---|---|---|
| Marcas combinantes (`QaNameMarksTest` vermelho) | **Resolvido** | `QaNameMarksTest` 3/3, `QaServerNameParityTest` 3/3 e `QaNameEdgeParityTest`, com valores tirados do `sanitizeName.ts` real. No E2E, `José Ạ̈ 𐐷x` e `रवि` aparecem iguais no app, na web, no servidor e no Top 10 do app |
| P5 (fluidez) | **Não confirmado** | No emulador, o janky fica em ≤ 5% (2,22%, 4,84%, 2,47% e 2,54%), mas o `frameDurationCpuMs` P90 fica entre 21 e 24 ms (meta: 16 ms). Ver "Métricas" |
| Anúncios, UMP e captura de rede de controle (Norton) | **Resolvido** | E2E com a raiz do Norton instalada como CA de sistema num AVD temporário. Ver "Verificado no E2E" |
| Bug baixo: a limpeza local esperava o Play | **Resolvido** | `DataDeletion.kt` limpa primeiro e chama o Billing num `launch` separado. No E2E, o DataStore foi de 97 B para 0 B, o onboarding voltou em ≤ 2,7 s e o Billing rodou uns 3 s depois, sem erro |
| Bug baixo: o refresh esperava o preço | **Resolvido** | `refresh()` decide o estado antes do acknowledge e do preço. Em `QaRefreshDecisionTest`, com Play, acknowledge e preço levando 10 s cada, o estado sai em 10.001 ms. No E2E, o direito virou NONE uns 2,1 s depois da abertura |
| Bug baixo de texto: `privacy_server` dizia "registra o endereço IP" | **Resolvido** | `privacy_server` e `privacy_legal` são idênticos byte a byte ao plano 1.6; `grep "registra o endereço IP"` dá 0 |

### Correções desta rodada
- **Apelido:** o app aceita `\p{M}` e exige pelo menos um caractere visível, com a mesma regra `VISIBLE` do servidor (`security/InputValidation.kt`). Um nome feito só de preenchedor Hangul (U+3164, U+FFA0, U+115F, U+1160) é recusado no app e, se vier do servidor, aparece como "Jogador".
- **"Excluir meus dados":** os dados locais são limpos logo depois do `204`, e o Billing roda depois, sem bloquear essa limpeza.
- **`Entitlement.refresh()`:** a decisão de mostrar anúncios sai em até 10 s, mesmo com o cache vazio.
- **Tabuleiro** (`ui/Board.kt`): só a peça que vai sumir é animada, o alpha muda via `graphicsLayer` e o `PathEffect` virou constante. No emulador, isso não trouxe ganho mensurável.
- **Textos:** `privacy_server`, `privacy_legal` e `PUBLICACAO.md` (§0 item 15, §6.1, §6.2, §6.3 e §7) passam a citar as duas bases legais, consentimento e legítimo interesse.
- **Código de teste** (`Journeys.kt`): a jornada procura o botão "Aceitar e jogar" e só rola a tela se ele não estiver visível. Antes, quebrava com NullPointerException em tela de tablet. A correção é do QA.

### Verificado no E2E (emulador Android 16 Google APIs, temporário)
- **Banner:** aparece em Menu, Ranking, Perfil e nos lobbies Ranqueado, Partida Rápida e Online com Amigo. Não aparece no tabuleiro, na partida online, no onboarding nem na tela de compra.
- **Intersticial** (`AdActivity`): só na 3ª partida offline; não aparece na 1ª, na 2ª nem na 4ª.
- **UMP com geografia UE:** o formulário aparece, "Opções de privacidade de anúncios" no Perfil abre o formulário, e "Do not consent" mantém o app funcionando.
- **Rede sem anúncios:** nenhum domínio de anúncio ou medição antes do aceite, com OWNED (abertura a frio, Ranking, lobby e 3 partidas Local) e na UE antes do consentimento. Na UE só aparece `fundingchoicesmessages`, do próprio UMP.
- **Rede com anúncios:** no controle NONE com consentimento aparecem `googleads.g.doubleclick.net`, `pagead2.googlesyndication.com`, `tpc.googlesyndication.com`, `pagead2.googleadservices.com` e `fundingchoicesmessages`.
- **Exclusão no meio da ranqueada** (pelo app e pelo site): nenhum `elo_update`, o id antigo dá 404, o jogador sai do ranking e a revanche não o recria.
- **Exclusão com o app na fila:** excluir o mesmo id em outro lugar dispara `queue_left`, e o app volta ao lobby.
- **M2:** os textos novos aparecem inteiros na rolagem do onboarding e do Perfil, e o botão fica alcançável.
- **Sem rede:** 3 partidas Local sem crash.
- **Release:** `apksigner` e `zipalign -P 16` ok, simulador de compra fora do dex, sem `AD_ID` e com `DELAY_APP_MEASUREMENT_INIT`. O APK debug só tem IDs de teste do Google (`ca-app-pub-3940256099942544`).

### Métricas (rodada 2, emulador, números indicativos)
| Meta | Resultado | Situação |
|---|---|---|
| P1 TTID frio, mediana ≤ 1000 ms e não pior que None | StartupBenchmark, duas execuções: Partial 601,0 e 617,4 ms × None 568,2 e 568,8 ms (+5,8% e +8,5%). `am start -W -S` (10×): speed-profile 431,5 ms × verify 631 ms; outra série de speed-profile deu 756 ms | **não atingida** (pior que None; medições contraditórias; perfil desatualizado) |
| P2 TTFD ≤ 1500 ms | 738,1–749,1 ms | ok |
| P3 NONE ≤ 110% de OWNED; 0 `Skipped ≥ 30 frames` | NONE em 99% do OWNED (debug). `benchmarkRelease`: 0 linhas em 10 aberturas. Debug: 16 e 15 linhas, iguais nos dois modos | ok no release |
| P4 0 violações StrictMode do app | 0 do app; 2 do SDK do UMP | ok |
| P5 janky ≤ 5%, 0 frozen, `frameDurationCpuMs` P90 ≤ 16 ms | gfxinfo janky: 2,22% e 4,84% (dev), 2,47% e 2,54% (E2E). 0 frozen pelo histograma (maior bucket: 57 ms). P90: 21,2 ms antes e 23,7 ms depois (dev), 23,4 ms (E2E). Calibração com o app Configurações: 4,22% a 7,50% | **não confirmada** (P90 acima da meta no emulador) |
| P7 APK ≤ 5 MB | APK 4.339.379 B; AAB 8.752.831 B. O download por ABI **não foi medido de novo** nesta rodada | ok (APK) |
| P8 perfil no APK/AAB e compilado | `baseline.prof` 8.259 B no APK e no AAB; dexopt `speed-profile` | ok, mas o perfil está desatualizado |

- **P5:** pelos traces do Perfetto, o app gasta menos de 9 ms por frame (UI thread rodando ~1,7–2,2 ms; `DrawFrame` sem `dequeueBuffer` com P90 de 4,8–6,3 ms). O que passa de 16 ms é a RenderThread esperando o compositor do emulador em `dequeueBuffer` (P90 de 10,2–13,7 ms). Isso aponta para um limite do emulador, mas **só um aparelho físico confirma**.
- **P1:** o perfil do repositório (22.323 regras) foi gerado antes da última mudança de `InputValidation.kt`. O E2E regenerou um perfil de 22.230 regras que já inclui `isMark` e `hasVisible`, mas não o colocou no lugar do perfil de produção. O StartupBenchmark e o `am start` apontam em direções opostas. O resultado é inconclusivo, mas o critério não foi cumprido.
- **Banner com cache vazio:** aparece 9,69 s depois do aceite; a frio, em 8.776, 9.703 e 14.665 ms. O direito sai em ~2,1 s, e o resto do tempo vai para o UMP, a inicialização do SDK e a carga do anúncio.
- **Testes:** 156 testes JVM em debug e 156 em release, 0 falhas, 1 ignorado (o Bug 1 abaixo). Lint: "No issues found".

### O que ainda falta
- **Código (bloqueia):** trocar `app/src/release/generated/baselineProfiles/baseline-prof.txt` e `startup-prof.txt` por um perfil regenerado a partir do código atual, recompilar, conferir `baseline.prof` no APK e no AAB e medir P1 de novo (Partial não pode ser pior que None).
- **Aparelho físico (bloqueia; o usuário precisa conectar um):** `GameFrameBenchmark` e gfxinfo para P5, e StartupBenchmark para P1.
- **Bug baixo, não bloqueia:** `validateName` não junta espaços repetidos como o `sanitizeName.ts` faz: `"a  b"` fica assim no app e vira `"a b"` no servidor. O teste com `@Ignore` em `QaNameEdgeParityTest` documenta o caso.
- **Achado do QA do servidor que não se confirmou:** o relatório diz que o app aceita apelido só com U+3164. **Isso não se reproduz no código atual:** `IGNORABLE_LETTERS` inclui U+3164, e o QA mobile cobre esse caso.
- **Manuais do usuário:** compra real no Play Console, release contra a produção, IDs reais do AdMob e validação jurídica P1–P3.

### Não verificado nesta rodada
- P1 e P5 em aparelho físico.
- Download do AAB por ABI (bundletool).
- Compra real e release contra a produção.
- Tolerância de 60 s em segundo plano no Android ≤ 14 (pendente desde a Entrega 1).

## Rodada 3 (2026-11-15)

**Plano:** `.claude/plans/2026-11-15-base-legal.md` ("Decisões da Rodada 3") · **QA mobile:** APROVADO · **E2E no emulador:** APROVADO · **Detalhe técnico:** seção "Rodada 3" de `docs/release-notes/2026-11-15-android-rodada-2.md`

> **Nenhum bloqueio de código do app.** Antes de publicar faltam só itens do usuário: P1 e P5 em aparelho físico, validação jurídica P1–P3, IDs reais do AdMob, compra real no Play Console e o deploy do servidor novo junto com a web. Nada foi commitado.

### Bloqueios da rodada 2: situação
| Bloqueio da rodada 2 | Situação | Evidência |
|---|---|---|
| Baseline Profile desatualizado e P1 pior que None | **Resolvido no emulador** | Perfis regenerados depois da última mudança de `InputValidation.kt` (24.632 linhas no baseline, 21.332 no startup, contido no baseline; sem regras de `app/game` nem `BoardKt` no startup). `baseline.prof` de 8.436 B no APK e no AAB. StartupBenchmark do E2E com ordem alternada: Partial melhor ou igual a None em 5 de 6 execuções; na outra (+6,3%), os ICs se sobrepõem. Regenerado 3 vezes pelo E2E: estável, não cresce entre gerações |
| P5 em aparelho físico | **Continua pendente** | Nenhum aparelho físico conectado |
| Bug baixo: o app não juntava espaços repetidos | **Resolvido** | `QaNameEdgeParityTest` sem `@Ignore` (4/4). E2E: `Ana␣␣U+3164␣U+200BLu` vira "Ana Lu" no app, no servidor e no Top 10 |

### Mudanças de contrato / breaking changes
- O app consome o contrato novo do servidor: `GET /api/player/:id` sem perfil responde `204` sem corpo. `RankingApi.myPosition` trata `204` e `404` como "sem posição" (`MyPosition(null)`); `400`, `429`, `5xx` e corpo inválido são "ranking indisponível". Como o app ainda não foi publicado, não há versão antiga dele que dependa do `404`. Ranking, Ranqueado e Perfil mostram "Jogue uma ranqueada para entrar no ranking", sem "Tentar de novo".

### Correções desta rodada
- **Apelido igual ao servidor** (`security/InputValidation.kt`): `validateName` e `displayName` seguem a mesma ordem do `sanitizeName.ts` (ignoráveis, NFC, Cc/Cf/Zl/Zp, juntar espaços, trim, corte em 20 code points, `VISIBLE`). Os intervalos de `IGNORABLE` batem com o `\p{Default_Ignorable_Code_Point}` do Node 24 (Unicode 16).
- **`Journeys.kt`:** a correção da rodada 2 continua (espera 1 s pelo botão e só rola se ele não aparecer).

### Verificado no E2E (AVD temporário Android 16 Google APIs, já apagado)
- **Exclusão no app:** `GET` 200 → `DELETE 204` → DataStore de 86 B para 0 B, onboarding de volta na hora → `GET` do id antigo `204`, fora do leaderboard.
- **Ranqueada app × web** com nomes cheios de invisíveis: o servidor grava "Ana Lu" e "Ana Bia", e o app mostra o mesmo nos dois lados.
- **Anúncios com IDs de teste:** banner no Menu; intersticial só ao fim da 3ª partida offline. Com OWNED, 54,7 s de captura sem nenhum domínio de anúncio.

### Métricas (rodada 3, emulador com o host ocioso, números indicativos)
| Meta | Resultado | Situação |
|---|---|---|
| P1 TTID frio, mediana ≤ 1000 ms e não pior que None | StartupBenchmark, 6 execuções alternadas: Partial 572,1–785,2 ms × None 538,4–875,6 ms; −0,7%, −25%, −14%, −8%, +6,3% (ICs sobrepostos) e −1,7%. `am start -W -S`: speed-profile e verify com ICs sobrepostos, tudo ≤ 1000 ms | **ok no emulador**; falta aparelho físico |
| P2 TTFD ≤ 1500 ms | Partial 690,8–1107,2 ms; None 707,1–1181,3 ms | ok |
| P3 NONE ≤ 110% de OWNED; 0 `Skipped ≥ 30 frames` | NONE em 96–99% do OWNED (debug); `benchmarkRelease`: 0 linhas em 10 aberturas | ok |
| P4 0 violações StrictMode do app | 0 do app; 2 do SDK do UMP | ok |
| P5 `frameDurationCpuMs` P90 ≤ 16 ms | Não medido nesta rodada | **pendente (aparelho físico)** |
| P7 APK ≤ 5 MB | APK 4.339.379 B; AAB 8.760.481–8.760.485 B | ok (APK) |
| P8 perfil no APK/AAB e compilado | `baseline.prof` 8.436 B no APK e no AAB; dexopt `speed-profile` | ok |

- No QA mobile, com os JSON do dev (sem intercalar None e Partial), o Partial saiu pior em fin3 (TTID 850 × 669 ms; TTFD 1.166 × 870 ms) e em new1 (+25,8%). O E2E, com ordem alternada e o host ocioso, não reproduziu. A sessão do emulador degradou entre e2 e e4 e depois travou (QEMU "hanging thread"), por isso os números são indicativos.
- **Testes:** 167 JVM em debug e 167 em release, 0 falhas, 0 ignorados. Lint: "No issues found". Build `clean test assembleDebug lintDebug bundleRelease assembleRelease` e variantes benchmark/nonMinified: BUILD SUCCESSFUL, com keystore temporária e IDs de teste do Google, ambos apagados.

### Débitos técnicos e limitações conhecidas
- **[Baixa] `displayName` descarta letras que o servidor guarda** quando o Unicode do aparelho é mais antigo que o do servidor: a varredura completa achou 5.055 de 1.112.064 code points que o JDK 21 (Unicode 15) ainda trata como não atribuídos. O app é sempre mais restritivo; nunca aceita algo diferente do que o servidor grava.
- `IGNORABLE` não tem o U+16FE4 (o servidor tem). Seguro: o servidor remove.
- Atalho `shortcut:` em `monetization/Ads.kt:81`: a contagem e o horário do intersticial ficam só em memória (os 3 min não valem entre sessões). Gatilho: persistir no DataStore se isso incomodar.
- Sem login no lançamento (decisão do usuário): o `playerId` aleatório guardado no DataStore é o segredo.

### O que ainda falta (só do usuário)
- **Aparelho físico:** `GameFrameBenchmark` para P5 (P90 ≤ 16 ms) e StartupBenchmark para P1.
- Validação jurídica P1–P3; IDs reais do AdMob; compra real no Play Console; release contra a produção; deploy do servidor junto com a web.

### Não verificado nesta rodada
- P1 e P5 em aparelho físico.
- Download do AAB por ABI (bundletool).
- Compra real e release contra a produção.
