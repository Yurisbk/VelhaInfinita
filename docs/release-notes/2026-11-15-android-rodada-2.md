# App Android: rodada 2 de correções antes do Google Play

**Data:** 2026-11-15 · **Área:** `mobile/` · **Planos:** `.claude/plans/2026-10-12-android-monetizacao-publicacao.md` (rev. 3) e `.claude/plans/2026-11-15-base-legal.md` · **Anterior:** `2026-10-12-android-monetizacao-publicacao.md`

> **Não publicar ainda.** QA mobile: APROVADO (JVM, build e análise estática). E2E no emulador: REPROVADO. Faltam três coisas: (1) a meta P5 em aparelho físico; (2) a meta P1, que regrediu no emulador, com o perfil desatualizado; (3) as pendências P1–P3 do plano de base legal, que são do usuário. Nada foi commitado. Resumo da rodada: seção "Rodada 2 (2026-11-15)" de `2026-10-12-android-monetizacao-publicacao.md`.

## O que mudou
- **Apelidos iguais em app, servidor e web** (`security/InputValidation.kt`):
  - o app passa a aceitar marcas combinantes (`\p{M}`), como o servidor e a web: `José Ạ̈ 𐐷x` e `रवि` ficam iguais nas três camadas;
  - o nome precisa ter pelo menos um caractere visível, igual à regra `VISIBLE` de `server/src/utils/sanitizeName.ts`. Um apelido feito só de U+034F, U+FE0F, acento solto ou preenchedor Hangul (U+3164 e afins) é recusado. Se vier assim do servidor, aparece como "Jogador". Esta regra corrige a regressão do ciclo 1, quando o app mostrava em branco um nome que o servidor troca por "Jogador".
- **Textos de privacidade** (`privacy_server`, `privacy_legal`) e `mobile/PUBLICACAO.md` §0/§6/§7 seguem a redação do plano de base legal. `privacy_server` agora diz que o servidor guarda só o IP anonimizado.
- **"Excluir meus dados":** depois do `204`, o app limpa os dados locais na hora. O Billing é atualizado em seguida, sem bloquear essa limpeza.
- **Entitlement.refresh():** as compras são consultadas antes do preço, e a decisão de mostrar anúncios sai em até 10 s mesmo com o cache vazio.
- **P5 (fluidez):** a animação da peça que vai sumir roda só nessa casa (antes rodava nas 9, sempre). O alpha muda em `graphicsLayer`, sem recompor a casa a cada frame (`ui/Board.kt`, `FadingPiece`). O `PathEffect` do tracejado passou a ser uma constante e não é mais alocado por recomposição.
- **Journeys.kt (Baseline Profile/benchmarks):** o aviso de privacidade do onboarding ficou mais longo, e o botão "Aceitar e jogar" foi para baixo da dobra. A jornada agora rola o contêiner (`By.scrollable(true).scrollUntil(...)`) até achar o botão habilitado. Sem isso, o gerador e o `GameFrameBenchmark` falhavam com "Menu não apareceu" / "Não achei \"Local 2 Jogadores\"".
- **Baseline/Startup Profile** regenerados (22.323 regras) com o contorno abaixo.

## P5: números medidos
Todos os números são do emulador `Medium_Phone_API_36.1` (x86_64, GPU do host, RTX 4060), na variante `benchmarkRelease`, e são **indicativos**. Meta: gfxinfo janky ≤ 5%, 0 frozen, `frameDurationCpuMs` P90 ≤ 16 ms.

| Medição | Antes (código da rodada 1) | Depois (rodada 2) |
|---|---|---|
| `GameFrameBenchmark` `frameDurationCpuMs` P50 / P90 / P99 (5 iterações) | 6,4 / 21,2 / 23,0 ms | 6,8 / 23,7 / 62,5 ms |
| gfxinfo da jornada do app (Local, 10 jogadas, Ranking, Perfil com rolagem): janky | 2,22% (52 de 2.346) | 4,84% (109 de 2.251) |
| Causa principal dos frames janky (gfxinfo) | "Slow issue draw commands" 48 de 52; "Slow UI thread" 0 | "Slow issue draw commands" 101 de 109; "Slow UI thread" 5 |

**Rodada 1, para comparar:** janky 7,88% e P90 46,0 ms. Em outra sessão do emulador nesta rodada, também com GPU do host, o P90 ficou entre 34 e 38 ms tanto antes quanto depois da mudança. A sessão do emulador muda o número mais do que o código.

**Calibração:** o app Configurações do sistema rodou no mesmo emulador e na mesma sessão, com rolagens e a abertura de "Display". O janky ficou em 5,38% e 7,50% em duas rodadas, e "Slow issue draw commands" respondeu por 63 de 79 e 94 de 109 desses frames. Na rodada 1, a calibração deu 9,52%. Ou seja, um app do sistema também fica acima de 5% neste emulador, e a dispersão entre duas rodadas iguais é de cerca de 2 p.p.

**Análise de trace** (Perfetto, 2 iterações de cada lado, `thread_state` = Running):

| | Antes | Depois |
|---|---|---|
| UI thread (`doFrame`): tempo rodando P90 | 1,6–1,8 ms | 2,0–2,2 ms |
| RenderThread (`DrawFrame`): tempo rodando P90 | 5,0–6,1 ms | 5,3–5,7 ms |
| RenderThread: duração sem `dequeueBuffer` P90 | 5,4–6,1 ms | 5,6–5,8 ms |
| RenderThread: espera em `dequeueBuffer` P90 | 10,2–12,7 ms | 10,6–12,6 ms |
| Frames com `dequeueBuffer` > 8 ms | 49 e 58 | 47 e 61 |

Leitura do trace:
- No P90, o app usa cerca de 2 ms de CPU na UI thread e cerca de 6 ms na RenderThread. A soma fica abaixo de 9 ms, bem dentro dos 16 ms.
- O `frameDurationCpuMs` mede o tempo total das duas threads, incluindo as esperas, e não só o tempo rodando. O que leva o P90 a 21–24 ms é a RenderThread parada em `dequeueBuffer`, esperando o compositor do emulador liberar um buffer. Essa espera não é trabalho do app.
- No gfxinfo, quase todo frame janky vem de "Slow issue draw commands" (GPU/driver traduzido pelo emulador), e não de "Slow UI thread". O mesmo perfil aparece no app Configurações.
- O FrameTimeline do emulador marca cerca de 99% dos frames como jank, inclusive os de 1–2 ms. Por isso não serve de métrica aqui, e o janky % vem do gfxinfo.

**Conclusão:**
- No emulador, o janky ficou ≤ 5% (2,22% e 4,84%).
- O `frameDurationCpuMs` P90 ficou acima de 16 ms (21–24 ms), mas o trace mostra que o tempo que o app de fato gasta está abaixo de 9 ms, e o restante é espera do sistema.
- **A confirmação de P90 ≤ 16 ms em aparelho físico continua pendente:** nenhum aparelho estava conectado (`adb devices` vazio). É preciso rodar o mesmo `GameFrameBenchmark` num aparelho físico antes de publicar.

## Contorno para gerar o Baseline Profile no Windows
> **Procedimento corrigido na Rodada 3** (passos 1 e 3). O passo 1 antigo instalava pelo Gradle, que grava um `base.dm` com o perfil atual e as bibliotecas; a coleta devolvia esse perfil inteiro, e ele crescia a cada geração.

`:app:generateBaselineProfile` falha no Windows por causa do gRPC do UTP. O contorno, com um único emulador ou aparelho conectado e `ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`:
1. Rodar `.\gradlew.bat :app:assembleNonMinifiedRelease :baselineprofile:assembleNonMinifiedRelease` e instalar **sem `.dm`**, pelo `adb`: `adb install -r app/build/outputs/apk/nonMinifiedRelease/app-nonMinifiedRelease.apk` e `adb install -r baselineprofile/build/outputs/apk/nonMinifiedRelease/baselineprofile-nonMinifiedRelease.apk`. Não usar `:app:installNonMinifiedRelease`.
2. Rodar `adb shell am instrument -w -r -e class com.velhainfinita.baselineprofile.BaselineProfileGenerator -e androidx.benchmark.suppressErrors EMULATOR com.velhainfinita.baselineprofile/androidx.test.runner.AndroidJUnitRunner`. Num aparelho físico, tirar o `suppressErrors`. Leva uns 4,5 min.
3. Puxar as duas saídas com `adb pull` de `/storage/emulated/0/Android/media/com.velhainfinita.baselineprofile/`: `BaselineProfileGenerator_startup-startup-prof.txt` e `BaselineProfileGenerator_generate-baseline-prof.txt`. `app/src/release/generated/baselineProfiles/baseline-prof.txt` é a **união** das duas (sem linhas repetidas); `startup-prof.txt` é só a de startup (sem regras de `app/game` nem `BoardKt`). No Git Bash, prefixar o `adb` com `MSYS_NO_PATHCONV=1`.
4. Para medir, rodar `.\gradlew.bat :app:installBenchmarkRelease :baselineprofile:installBenchmarkRelease` e depois o mesmo `am instrument` com `-e class com.velhainfinita.baselineprofile.GameFrameBenchmark` (ou `StartupBenchmark`). Os traces ficam na mesma pasta `media/`.
5. Depois de gerar, conferir que `assets/dexopt/baseline.prof` está no APK de release e que `BUNDLE-METADATA/com.android.tools.build.profiles/baseline.prof` está no AAB. Conferido nesta rodada: 8.259 B nos dois.

O perfil foi gerado antes da correção final de `InputValidation.kt`. As duas funções privadas novas (`isMark`, `hasVisible`) não estão no perfil, mas rodam só ao salvar ou mostrar um apelido, fora da partida e do caminho de abertura do app. Vale regenerar o perfil na próxima mudança de código.

## Build
`.\gradlew.bat clean test assembleDebug lintDebug bundleRelease` (keystore temporária e IDs de teste do Google, apagados depois): BUILD SUCCESSFUL. Pelo dev: 151 testes JVM em debug e 151 em release, 0 falhas.

Pelo QA, com `clean test assembleDebug lintDebug bundleRelease assembleRelease`: **156 testes em debug e 156 em release, 0 falhas, 1 ignorado.** São 5 testes novos do QA:
- `QaNameEdgeParityTest`: 1 verde e 1 `@Ignore` que documenta o Bug 1, em que o app não junta espaços repetidos;
- `QaRefreshDecisionTest`: 3 testes.

Lint: "No issues found". `app-release.apk`: 4.339.379 B. `app-release.aab`: 8.752.831 B. `baseline.prof`: 8.259 B no APK (`assets/dexopt`) e no AAB (`BUNDLE-METADATA`).

## Verificação do QA e do E2E
- **Trace refeito pelo QA** (Perfetto, 5+5 iterações):
  - RenderThread: `dequeueBuffer` com P90 de 10,2–13,7 ms; `DrawFrame` sem `dequeueBuffer` com P90 de 4,8–6,3 ms.
  - UI thread: nos frames de `doFrame` acima de 8 ms, quase todo o tempo é *Sleeping* em `traversal > draw-VRI > postAndWait`, esperando a RenderThread travada no buffer. O tempo rodando fica em cerca de 1,7 ms por frame.
  - Isso confirma a leitura acima: o excesso sobre 16 ms é espera do compositor do emulador.
  - A mudança do tabuleiro não trouxe ganho mensurável: o P99 foi de 23,0 ms (antes) para 62,5 ms (depois), dentro do ruído.
- **E2E** (AVD temporário Android 16 Google APIs, já apagado):
  - `GameFrameBenchmark`: `frameDurationCpuMs` P50 8,1 / P90 23,4 / P95 24,5 / P99 25,3 ms.
  - gfxinfo da jornada: janky 2,47% e 2,54%; 0 frozen.
  - **P1 regrediu:** no StartupBenchmark, o TTID mediano de Partial foi 601,0 e 617,4 ms, contra 568,2 e 568,8 ms de None.
  - O E2E regenerou um perfil de 22.230 regras com `isMark` e `hasVisible` (no scratchpad do QA), mas ele **não** substituiu o perfil do repositório. Regenerar, recompilar e medir P1 de novo é bloqueio de publicação.
- **Journeys.kt** (correção do QA, só código de teste): a jornada procura o botão "Aceitar e jogar" com 1 s de espera e só rola se ele não aparecer. Antes, quebrava com NullPointerException em tela de tablet (1600x2560, densidade 160), onde não há nó rolável.

## Não verificado
- P5 e P1 em aparelho físico: nenhum estava conectado.
- Perfil regenerado depois do ciclo 2 da correção de `InputValidation.kt`: gerado no E2E, mas não aplicado ao repositório.
- Pendências P1–P3 do plano de base legal (jurídico; pessoa física ou jurídica e o Art. 15 do Marco Civil; destaque do Art. 9º, §3º).
- UMP na UE e a captura de rede de controle (Norton) foram verificados no E2E desta rodada. Ver a seção "Rodada 2" de `2026-10-12-android-monetizacao-publicacao.md`. Continuam sem verificação: compra real e release contra a produção.

## Rodada 3 (2026-11-15)

**QA mobile:** APROVADO · **E2E no emulador:** APROVADO · Resumo: seção "Rodada 3 (2026-11-15)" de `2026-10-12-android-monetizacao-publicacao.md`.

> Sem bloqueio de código. Faltam P1 e P5 em aparelho físico e as pendências do usuário (jurídico P1–P3, IDs reais do AdMob, compra real, deploy do servidor junto com a web).

### O que mudou
- **`security/InputValidation.kt`:** `validateName`/`displayName` iguais ao `sanitizeName.ts` (inclusive juntar espaços repetidos). Paridade: 18 valores do `QaNameEdgeParityTest` e 98 entradas do `QaServerSanitizeParityTest`, todos com a saída real do servidor.
- **`data/RankingApi.kt`:** `204` e `404` → `MyPosition(null)`. **Mudança de contrato do servidor:** `GET /api/player/:id` responde `204` sem corpo para id válido sem perfil (antes `404`; ver a Rodada 3 da Entrega S). `QaMyPositionContractTest` (MockWebServer, HTTP real) cobre `204`, `404`, `400`, `502/503` com HTML de proxy e `204` seguido de `200`.
- **Perfis regenerados** depois da última mudança de `InputValidation.kt`: `baseline-prof.txt` 24.632 linhas, `startup-prof.txt` 21.332 linhas (contido no baseline). `baseline.prof` 8.436 B no APK (`assets/dexopt`) e no AAB (`BUNDLE-METADATA`). Têm `stripInvisible`, `isIgnorable` e `hasVisible`, e nenhuma referência a `IGNORABLE_LETTERS`.

### P1 no emulador (StartupBenchmark, TTID mediano em ms [IC95 bootstrap], 10 iterações por modo, ordem alternada, host ocioso)
| Execução | None | Partial(Require) | Partial vs None |
|---|---|---|---|
| e1 (N→P) | 596,9 [576,9–639,8] | 592,7 [583,4–607,8] | −0,7% |
| e2 (P→N) | 811,8 [640,8–938,0] | 605,8 [585,1–619,8] | −25% |
| e3 (N→P) | 875,6 [834,3–914,0] | 757,1 [718,0–860,4] | −14% |
| e4 (P→N) | 850,0 [777,0–1020,4] | 785,2 [740,6–853,2] | −8% |
| e5 (N→P), AVD reiniciado | 538,4 [523,0–573,7] | 572,1 [471,3–611,9] | +6,3% (ICs sobrepostos) |
| e6 (P→N) | 584,0 [568,0–641,0] | 573,8 [559,9–607,6] | −1,7% |

- `am start -W -S` (10 aberturas por série), 2ª sessão: speed-profile 303,0 e 336,5 ms × verify 316,5 ms; ICs sobrepostos, sem ganho nem perda mensurável.
- Nas séries do dev, sem intercalar os modos, Partial saiu pior em fin3 e new1 (cerca de +23% a +27%). Por isso a confirmação em aparelho físico continua necessária.
- Perfil regenerado 3 vezes pelo E2E com `adb install` sem `.dm`: união de 24.340 e 24.368 linhas, startup de 21.024 a 21.168. Estável.

### Bugs abertos (baixos, não bloqueiam)
- `displayName` descarta letras que o servidor guarda quando o Unicode do aparelho é mais antigo (5.055 code points não atribuídos no JDK 21). O app é mais restritivo, nunca o contrário.
- O procedimento antigo do Baseline Profile inchava o perfil: **corrigido neste documento** (seção do contorno).

### Não verificado
- P1 e P5 em aparelho físico (nenhum conectado).
- No QA mobile, o primeiro bloco de `am start -W` abortou com `AttributeError`; o E2E refez as séries, mas o QEMU travou uma vez no meio.
