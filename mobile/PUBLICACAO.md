# Publicação no Google Play: Velha Infinita (Android)

Roteiro das tarefas manuais da Entrega 2 (plano `2026-10-12-android-monetizacao-publicacao.md`). O app em si já está pronto
(AdMob não personalizado, "Remover anúncios", exclusão de dados, in-app updates, AAB com upload key). O que falta são as
contas, o preenchimento do Play Console e as dependências de servidor e web.

Nunca publicou na Play Store? Comece pelo [`PASSO-A-PASSO-PLAY-STORE.md`](PASSO-A-PASSO-PLAY-STORE.md), que segue a ordem
dos cliques e aponta para as seções deste arquivo.

## 0. Bloqueios: nada vai para a loja antes disto
- [ ] **Entrega S (servidor) no ar:** deploy feito em 29/12/2026 (`DELETE /api/player/:id` respondendo e CORS liberado para
      `https://www.velhainfinita.com.br`). Falta rodar **uma vez** a migração `npm run migrate:remove-names`
      (`server/src/scripts/migrate-remove-names.ts`, com backup antes), que apaga os nomes dos `GameRecord` antigos. A
      seção 6 descreve o servidor **depois** dessa migração.
- [ ] **Entrega 3 (web):** publicada em 29/12/2026: `https://www.velhainfinita.com.br/privacidade`,
      `https://www.velhainfinita.com.br/excluir-dados` e `app-ads.txt` estático (`200 text/plain`). Faltam
      `VITE_CONTROLLER_NAME` e `VITE_CONTACT_EMAIL` na Vercel (hoje as páginas legais mostram "[definir antes de publicar]")
      e a linha do AdMob no `app-ads.txt`. `/privacidade` deve explicar que o app sempre solicita anúncios não
      personalizados, mesmo que o formulário de consentimento do Google (UE) mencione personalização.
- [x] Merge e deploy de `fix/telas-ranking-metricas` (o protocolo online do app é o dessa branch).
- [ ] **(14)** Informar o e-mail público de contato e o nome do controlador, que vão para a política de privacidade e para a
      ficha da loja. O app não mostra e-mail.
- [ ] **(15)** Validar com jurídico os pontos de ECA Digital (Lei 15.211/2025) e LGPD: público 13+, anúncios não personalizados
      para todos, as bases legais (consentimento, Art. 7º, I, para apelido, identificador, partidas online, ranking e
      anúncios; legítimo interesse, Art. 7º, IX, para estatística de acesso, segurança e funcionamento do servidor, inclusive
      antes do aceite), o teste de balanceamento do Anexo A de `.claude/plans/2026-11-15-base-legal.md` e, se o controlador
      for pessoa jurídica, o Art. 15 do Marco Civil da Internet (guarda de registros de acesso por 6 meses).

## 1. Play Console
1. **Conta de desenvolvedor pessoal** (taxa única de US$ 25) e **verificação de identidade**.
2. **Verificação de desenvolvedor Android:** registrar o app (`com.velhainfinita.app`). É obrigatória no Brasil desde 30/09/2026.
3. **Criar o app** "Velha Infinita" (jogo, gratuito, PT-BR) com **Play App Signing** ligado. O `applicationId`
   `com.velhainfinita.app` é **imutável** depois da primeira publicação.
4. **Upload key:** gere uma keystore só para isso, guarde arquivo e senhas num **gerenciador de senhas** e configure conforme o
   `README.md` ("Upload key"). Nunca coloque a keystore no git.
5. **Produto `remove_ads`** (Monetizar > Produtos > Produtos no app): ID `remove_ads` (permanente, igual ao código), produto
   único não consumível, **R$ 1,99**. Cadastre **testadores de licença** (Configuração > Teste de licença) com as contas
   Google que vão testar a compra.
6. **Conteúdo do app:** preencha com as seções 4 a 7 deste arquivo (Data Safety, IARC, público-alvo, anúncios, acesso ao
   app, URLs de política e de exclusão).
7. **Ficha da loja:** textos da seção 3, material de `store/` e o **e-mail público** do item 14.
8. **Teste fechado:** ver seção 8. São **12 ou mais testadores por 14 dias seguidos**; a contagem zera se cair abaixo de 12, e o
   uso real é verificado.
9. **Teste de compra real** com testador de licença, no build baixado do teste fechado: compra pendente (Pix/boleto mostra
   "Pagamento pendente" e os anúncios continuam), compra concluída (os anúncios somem na hora) e reembolso pelo Play Console
   (os anúncios voltam ao reabrir o app).

## 2. AdMob
10. **Conta AdMob**, app Android "Velha Infinita" (ligar ao app do Play quando ele existir) e **dois blocos**: banner
    adaptativo e intersticial.
    - Em Bloqueio de conteúdo, deixe a classificação máxima em **PG**. O app já pede PG, mas o painel também conta.
    - **Não** ative anúncios personalizados: o app pede sempre não personalizados (extra `npa`).
    - **Intervalo de atualização (refresh) do banner:** no bloco de banner **real**, confira no painel do AdMob o
      intervalo de atualização (refresh), com **mínimo de 30 s**. O SDK renova o banner sozinho; no teste com o bloco
      de teste do Google isso aconteceu a cada 45 a 70 s.
11. **Privacidade e mensagens > GDPR:** crie a mensagem de consentimento (UE/Reino Unido/Suíça). O UMP do app só mostra o
    formulário onde a lei exige. Não é preciso criar mensagem para os estados dos EUA, a menos que o jurídico peça.
12. **`app-ads.txt`:** depois da Entrega 3, confira no AdMob se `velhainfinita.com.br/app-ads.txt` foi verificado. O site do
    desenvolvedor na ficha da loja deve ser `https://www.velhainfinita.com.br`, nunca o `vercel.app`.
13. **IDs reais** só em `mobile/local.properties` (ou variáveis de ambiente), e só na hora de gerar o release. Nunca no debug.

## 2b. Gerar o release
```
.\gradlew.bat test bundleRelease
```
- [ ] O build **não** pode mostrar o aviso "IDs de TESTE do Google AdMob". Se mostrar, você está publicando sem receita.
- [ ] Envie `app/build/outputs/bundle/release/app-release.aab`.
- [ ] `versionCode` 1 e `versionName` 1.0.0 nesta primeira versão; aumente o `versionCode` a cada envio.
- [ ] O override de servidor usado só em QA **não** pode estar na linha de comando (o build imprime um aviso se estiver).

## 3. Textos da ficha (PT-BR)
- **Título (até 30):** `Velha Infinita` (14 caracteres).
- **Descrição curta (até 80):** `Jogo da velha sem empate: só 3 peças. Jogue offline, online e suba no ranking!` (78)
- **Descrição completa:**

> A Velha Infinita é o jogo da velha com uma regra que muda tudo: cada jogador tem só 3 peças. Na 4ª jogada, a peça mais
> antiga desaparece, e por isso a partida nunca empata.
>
> • Dois jogadores no mesmo aparelho, sem internet.
> • Contra a CPU, em quatro níveis: Fácil, Médio, Difícil e Insano. Também funciona offline.
> • Online com um amigo: crie uma sala e compartilhe o código de 4 letras.
> • Partida rápida: encontre alguém para jogar na hora.
> • Ranqueada: ganhe ELO e suba no ranking. Jogue contra quem está no app ou no site. As 5 primeiras partidas são de
>   classificação: se não houver ninguém online, você joga contra a CPU, num nível que acompanha seus resultados.
> • A peça que vai sumir fica destacada, para você planejar a próxima jogada.
>
> Sem cadastro: você escolhe um apelido e começa a jogar. O app tem anúncios não personalizados, e uma compra única,
> "Remover anúncios", tira os anúncios para sempre neste aparelho Android.
>
> Privacidade: você pode apagar seus dados a qualquer momento em Perfil > "Excluir meus dados".

## 4. Público-alvo e conteúdo
- **Faixas etárias:** 13–15, 16–17 e 18+. **Não** marque menores de 13. O app **não é destinado a crianças** e não entra no
  programa Famílias.
- **Atrai crianças?** Responda com honestidade. O visual é simples, mas o público-alvo declarado é 13+. Se o Play
  classificar como "pode atrair crianças", revise com o jurídico antes de seguir.
- **Anúncios:** **Sim, o app contém anúncios** (AdMob; banner e intersticial, só não personalizados).
- **Acesso ao app:** **todas as funções estão disponíveis sem credenciais**. Não há login. O onboarding pede só um apelido.
- **Compras no app:** sim (`remove_ads`).
- **URL da política de privacidade:** `https://www.velhainfinita.com.br/privacidade`.
- **URL de exclusão de dados** (Data Safety > exclusão): `https://www.velhainfinita.com.br/excluir-dados`.
- **Declaração de ID de publicidade:** responda **"Sim"**, com as finalidades **Publicidade**, **Análise** e **Prevenção de
  fraude/segurança**. O app suporta Android 8 em diante (minSdk 26). Remover a permissão `AD_ID` do manifest só faz o Google
  Play services zerar o ID nas versões recentes do Android; em aparelhos antigos, o SDK do AdMob pode ler o ID de publicidade.
- **Permissões e foreground service:** o manifest só tem `INTERNET`, `ACCESS_NETWORK_STATE`, `com.android.vending.BILLING`,
  `WAKE_LOCK` e `FOREGROUND_SERVICE` sem tipo (estas duas vêm do WorkManager e da medição do AdMob). Não há permissões
  `FOREGROUND_SERVICE_*` com tipo, então a declaração de foreground service não se aplica.
- **`com.velhainfinita.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`** (também no manifest mesclado): não é pedida ao
  usuário nem aparece na ficha. É uma permissão **própria do app**, com `protectionLevel="signature"`, que o
  `androidx.core` declara (origem: `androidx.core:core:1.18.0`, conferida no relatório do manifest merger) e concede ao próprio app para que `ContextCompat.registerReceiver(..., RECEIVER_NOT_EXPORTED)`
  funcione abaixo do Android 13: o receiver dinâmico é registrado exigindo essa permissão, e só apps com a mesma assinatura
  podem enviar broadcasts a ele. Ou seja, ela **fecha** receivers que, sem ela, seriam acessíveis por outros apps nas
  versões antigas. Não dá acesso a dado nenhum e não precisa de declaração no Play Console. Cabe na decisão 9 (permissão
  `signature` de componente interno de biblioteca); não remover com `tools:node="remove"`, porque isso deixaria os
  receivers dinâmicos sem proteção no Android 8 a 12.

## 5. Questionário IARC (classificação indicativa), respostas propostas
| Pergunta | Resposta | Por quê |
|---|---|---|
| Categoria | Jogo (casual, tabuleiro) | Jogo da velha |
| Violência, sangue, medo, sexo, nudez, linguagem imprópria, drogas, álcool, tabaco | Não | Só X e O |
| Jogos de azar simulados ou com dinheiro | Não | Não há apostas nem prêmios |
| Usuários interagem ou trocam conteúdo | **Sim**, de forma limitada | Partidas online contra outras pessoas; o **apelido** de um jogador aparece para o adversário e no ranking público. Não há chat, imagem nem texto livre além do apelido (1 a 20 caracteres: letras, números, espaço e `_ - .`) |
| Compartilha a localização do usuário com outros usuários | Não | O servidor estima a localização pelo IP só para estatística; ela nunca aparece para outros jogadores |
| Compras digitais | Sim | `remove_ads` |
| Navegação irrestrita na internet | Não | Só abre a política de privacidade no navegador externo |

## 6. Data Safety: rascunho com fontes
> **Rascunho a ser revisado pelo issue-planner contra o código antes do envio.** Declaração errada pode tirar o app da loja.
> Definições usadas (Play Console Help, *Provide information for Google Play's Data safety section*,
> https://support.google.com/googleplay/android-developer/answer/10787469): **coletar** é transmitir dados do aparelho
> para fora; **compartilhar** é transferir a terceiros (prestador de serviço que processa em nome do desenvolvedor não conta
> como compartilhamento); **processamento efêmero** é manter só em memória pelo tempo necessário para atender aquela
> requisição.

### 6.1 Respostas gerais
- **O app coleta ou compartilha dados do usuário?** Sim.
- **Os dados são criptografados em trânsito?** Sim. O release só fala HTTPS com o servidor: o cleartext é bloqueado pela
  network security config (`app/src/main/res/xml/network_security_config.xml`), e `SERVER_URL` usa https
  (`app/build.gradle.kts`). O AdMob usa TLS: "All of the user data collected by Google Mobile Ads SDK … is encrypted in
  transit using … TLS" (https://developers.google.com/admob/android/privacy/play-data-disclosure).
- **Há como pedir a exclusão?** Sim. No app: Perfil > "Excluir meus dados" (`ui/Profile.kt`, `data/RankingApi.kt`
  `deletePlayer`), que chama `DELETE /api/player/:id` (`server/src/routes/player.ts`: apaga o `Player` com apelido, ELO e
  V/D; `204` também quando o id não existe). Os `GameRecord` não têm nome nem `playerId`, e o log de acesso em memória só
  tem IP anonimizado, então nada ligado ao jogador sobra no servidor. Um jogador excluído no meio de uma ranqueada ou na
  fila não é recriado no fim da partida: a exclusão tira o `playerId` das filas e salas em andamento
  (`server/src/routes/player.ts`, `server/src/sockets/gameSocket.ts`; plano `2026-11-15-base-legal.md`, C5). Na web: `/excluir-dados` (Entrega 3). **Só marque
  depois da Entrega S no ar.**

### 6.2 Tipos de dados
| Categoria do Play > tipo | Coletado por | Compartilhado? | Obrigatório? | Finalidades | Origem no código / documentação |
|---|---|---|---|---|---|
| Informações pessoais > **Nome** (o Play inclui apelido) | App → servidor do jogo | Não (aparece para outros jogadores no ranking/partida, mas não vai para terceiros) | **Opcional**: só nas partidas online/ranqueadas | Funcionalidade do app | App: `online/MatchController.kt` (`create_room`, `join_room`, `join_queue`, `join_ranked_queue` levam `name`). Servidor: só `server/src/models/Player.ts` (`name`, apagado pelo `DELETE /api/player/:id`). `server/src/models/GameRecord.ts` **não** guarda nomes (os antigos saem com `migrate-remove-names`, seção 0) |
| Identificadores do dispositivo ou outros IDs > **Device or other IDs** (`playerId`: UUID aleatório por instalação) | App → servidor do jogo | Não | Opcional: só ranqueada e "Minha posição" | Funcionalidade do app (ranking) | App: `data/PlayerStore.kt` (gera o UUID), `online/MatchController.kt` (`join_ranked_queue`), `data/RankingApi.kt` (`GET/DELETE /api/player/{id}`). Servidor: `server/src/models/Player.ts` (`playerId`) |
| Atividade no app > **Outras ações** (ELO, vitórias/derrotas, partidas online: jogadas, vencedor, duração, modo) | App → servidor do jogo | Não | Opcional (só online) | Funcionalidade do app; Análise | Servidor: `server/src/models/Player.ts` (`elo`, `rankedWins`, `rankedLosses`), `server/src/models/GameRecord.ts` (`mode`, `winner`, `moves`, `durationSeconds`, `abandoned`), gravados em `server/src/sockets/gameSocket.ts` (`recordFinishedGame`). Local e CPU **não** são enviados (o app não chama `POST /stats/game`) |
| Localização > **Localização aproximada** (derivada do IP) | Servidor do jogo | Não | **Obrigatória**: o app chama `GET /api/health` em toda abertura, antes do onboarding, e o `ipMiddleware` roda em todas as rotas HTTP (`server/src/app.ts`). Base legal: legítimo interesse (Art. 7º, IX), por isso acontece antes do aceite | Análise (estatística de acesso) | `server/src/middleware/ipMiddleware.ts`: o IP bruto só é usado durante a requisição para o `geoip-lite`; fica guardado **em memória** (últimas 500 requisições, perdidas ao reiniciar) apenas o **IP anonimizado** (IPv4 sem o último octeto; IPv6 com no máximo os 4 primeiros grupos) com país, região, cidade, rota (o padrão `/api/player/:id`, nunca o `playerId`), método e horário, exibidos no painel admin (`server/src/routes/admin.ts`, `recentAccesses`). Não fica ligado ao apelido nem ao `playerId`. Como fica além da requisição, **não** é processamento efêmero |
| Localização > **Localização aproximada** (IP) | **SDK do AdMob + UMP (Google)** | **Sim** (Google) | **Obrigatória** (ver nota 1) | Publicidade, Análise, Prevenção de fraude, segurança e conformidade | "Collects device's IP address, which may be used to estimate the general location of a device" (https://developers.google.com/admob/android/privacy/play-data-disclosure) |
| Atividade no app > **Interações no app** | SDK do AdMob + UMP (Google) (inclui a medição embutida `play-services-measurement-sdk-api`) | Sim (Google) | **Obrigatória** (ver nota 1) | Publicidade, Análise, Prevenção de fraude, segurança e conformidade | "User product interactions … app launches, taps, and video views" (mesma fonte). O `DELAY_APP_MEASUREMENT_INIT=true` no manifest faz a medição só começar quando o app inicializa o SDK de anúncios |
| Informações e desempenho do app > **Diagnóstico** | SDK do AdMob + UMP (Google); **Play Billing Library** (telemetria `datatransport` para `firebaselogging.googleapis.com`, enviada inclusive para quem comprou) | Sim (Google) | **Obrigatória** (ver nota 1; a telemetria do Billing vai para todos, inclusive quem comprou) | Publicidade, Análise, Prevenção de fraude, segurança e conformidade (AdMob + UMP); **Análise** (Play Billing Library) | AdMob: "Diagnostic information … app launch time, hang rate, and energy usage" (mesma fonte). Billing: o componente `com.google.android.datatransport` do manifest mesclado vem da Billing Library, e a QA observou o envio a `firebaselogging.googleapis.com`. Não há forma documentada de desligar essa telemetria |
| Identificadores do dispositivo ou outros IDs > **Device or other IDs** (App Set ID e ID de publicidade) | SDK do AdMob + UMP (Google) | Sim (Google) | **Obrigatória** (ver nota 1) | Publicidade, Análise, Prevenção de fraude, segurança e conformidade | "Collects Android advertising ID, app set ID, and account-related identifiers" (mesma fonte). A permissão `com.google.android.gms.permission.AD_ID` foi removida (`app/src/main/AndroidManifest.xml`), mas isso só faz o Google Play services zerar o ID de publicidade nas versões recentes do Android. Como o app suporta Android 8 em diante (minSdk 26), em aparelhos antigos o SDK do AdMob pode ler o ID de publicidade. Por isso ele é declarado aqui e na seção 4 |

**Nota 1 (explicação, fora do formulário):** quem compra "Remover anúncios" não inicializa o SDK do AdMob nem o UMP, e ninguém
os inicializa antes de aceitar o aviso de privacidade (`monetization/Ads.kt`, `AdsCoordinator.onAppReady`). Ao reinstalar
ou trocar de aparelho, o cache da compra está vazio (fica fora do backup) e o direito fica desconhecido até o Play responder,
então quem já comprou também não inicializa nada nesse intervalo (`monetization/Entitlement.kt`, teste `QaRestoredOwnerTest`). Mesmo assim, as
linhas do Google ficam como **Obrigatória**, porque, para quem não comprou, não há como usar o app sem essa coleta.

### 6.3 O que não declarar, e por quê
- **Compra "Remover anúncios" e histórico de compras:** quem coleta é o Google Play Billing, diretamente do usuário; o app só lê
  o estado da compra **no aparelho** e não envia nada a servidor próprio (`monetization/PlayBillingPort.kt`,
  `monetization/Entitlement.kt`; a compra nunca é ligada ao `playerId`). Fonte: "If your app uses … Google Play's billing
  system … you don't need to declare collection of the data that the payment service collects …" (Play Console Help acima).
  **Essa exceção cobre só os dados de pagamento da transação**, e **não** a telemetria de diagnóstico que a Play Billing
  Library envia por conta própria (`datatransport` para `firebaselogging.googleapis.com`). Essa telemetria está declarada na
  linha "Diagnóstico" da seção 6.2.
- **UMP (consentimento):** não precisa de item próprio. O UMP é do mesmo fornecedor (Google AdMob, "Privacidade e mensagens")
  e é chamado para todos que não compraram, inclusive fora da UE (captura (c) da QA: `fundingchoicesmessages.google.com`).
  Ele envia IP e dados do aparelho, que já estão declarados nas linhas "SDK do AdMob + UMP (Google)" da seção 6.2.
- **Apelido no aparelho, consentimento e cache da compra:** ficam só no DataStore local e não são "coletados", porque não saem
  do aparelho (o backup do Android é do próprio usuário).
- **IP usado no limite de requisições:** `express-rate-limit` com armazenamento em memória e janela de 1 min
  (`server/src/app.ts`, `globalLimiter`), no legítimo interesse (segurança). O IP não é um tipo de dado próprio do Data
  Safety, e a localização derivada dele já está declarada na seção 6.2, então não há linha nova. A política cita esse uso.

### 6.4 Fontes
- Data Safety (definições, Billing, efêmero, exclusão): https://support.google.com/googleplay/android-developer/answer/10787469
- Divulgação de dados do Google Mobile Ads SDK 25.5.0: https://developers.google.com/admob/android/privacy/play-data-disclosure
- Opt-out das APIs de Privacy Sandbox (permissões `ACCESS_ADSERVICES_*` removidas): https://developers.google.com/admob/android/privacy/sandbox
- Anúncios não personalizados (extra `npa`): https://developers.google.com/admob/android/next-gen/migration/migrate-ad-requests

## 7. Aviso de privacidade no app (já implementado)
O texto do onboarding e do Perfil (`res/values/strings.xml`, `privacy_*`) cobre:
- AdMob não personalizado: o Google coleta IP, informações do app e do aparelho e identificadores como o App Set ID e, em
  versões antigas do Android, o ID de publicidade, para exibir e medir os anúncios e prevenir fraude;
- que a biblioteca de compras do Google Play pode enviar dados técnicos de diagnóstico ao Google;
- o que o servidor guarda (o IP só anonimizado, em memória; o IP completo não é guardado);
- que quem compra deixa de receber anúncios e de ter dados enviados ao AdMob;
- as bases legais: consentimento (Art. 7º, I) para apelido, identificador, partidas online, ranking e anúncios, e legítimo
  interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor, mesmo antes do aceite, com o
  direito de oposição;
- o caminho "Excluir meus dados";
- o link para a política no navegador externo.

A política publicada (Entrega 3) tem de dizer o mesmo.

## 8. Teste fechado: roteiro
1. Crie a faixa **Teste fechado**, envie o AAB e adicione uma lista com **12 ou mais testadores** (contas Google). Eles
   precisam aceitar o convite e instalar pelo Play.
2. Durante os **14 dias seguidos**, cada testador deve abrir o app de verdade, de preferência em dias diferentes:
   - uma partida Local e uma contra a CPU (o intersticial aparece no máximo 1 vez a cada 3 partidas, com 3 minutos entre eles);
   - uma partida online com outro testador (sala por código ou partida rápida);
   - uma ranqueada e conferir o Ranking;
   - testadores de licença: o teste de compra do item 9.
3. Peça retorno pelo próprio Play (avaliações privadas do teste) ou por um formulário. Anote crash, tela travada e anúncio em
   lugar errado: **nunca** pode haver banner no tabuleiro, na partida online, no onboarding ou na tela de compra.
4. Se o número de testadores cair abaixo de 12, a contagem dos 14 dias recomeça.
5. No fim: peça acesso à produção no Play Console e responda o questionário de teste com o que foi verificado.

## 9. Material da loja (`store/`)
| Arquivo | Tamanho | Observação |
|---|---|---|
| `store/icon-512.png` | 512×512 | Mesmo desenho do ícone adaptativo provisório (X ciano, O rosa) |
| `store/feature-graphic-1024x500.png` | 1024×500 | Provisório |
| `store/screenshots/01-menu.png` … `05-sala.png` | 1080×1920 (9:16) | Capturas reais do emulador com "Remover anúncios" ativo: **nenhum anúncio de teste visível**. Ranking com nomes fictícios |

A arte final da loja está fora do escopo desta entrega.

## 10. Checklist final antes de "Enviar para revisão"
- [ ] Seção 0 inteira concluída (Entregas S e 3 no ar, e-mail e controlador informados, jurídico ok).
- [ ] AAB gerado **sem** o aviso de IDs de teste e com a upload key certa.
- [ ] Produto `remove_ads` ativo a R$ 1,99.
- [ ] Data Safety revisado pelo issue-planner (seção 6), com a exclusão marcada **só** com a rota DELETE no ar.
- [ ] Política e exclusão abrindo nas URLs da seção 4.
- [ ] `app-ads.txt` verificado no AdMob.
- [ ] Teste fechado: 12 ou mais testadores por 14 dias seguidos.
- [ ] Teste de compra real (pendente, concluída e reembolso) feito.
- [ ] Reabrir no envio a página de divulgação de dados do Google Mobile Ads SDK
      (https://developers.google.com/admob/android/privacy/play-data-disclosure) e conferir se a versão usada (25.5.0) bate
      com a seção 6.2; repetir a cada atualização do SDK.
