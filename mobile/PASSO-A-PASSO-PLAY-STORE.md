# Passo a passo: publicar a Velha Infinita na Google Play

Guia para quem nunca publicou nada na Play Store. Siga na ordem. As respostas exatas dos formulários (Data Safety,
classificação, público-alvo, textos da loja) já estão prontas em [`PUBLICACAO.md`](PUBLICACAO.md). Este guia diz **onde**
clicar e **quando** usar cada uma.

## Visão geral

| Fase | O que é | Quanto demora |
|---|---|---|
| 0 | Terminar o site e o servidor | 1 hora |
| 1 | Criar a conta de desenvolvedor e passar nas verificações | de 1 a 7 dias (espera do Google) |
| 2 | Criar o perfil de pagamentos (para vender "Remover anúncios") | 1 hora, mais a verificação |
| 3 | Criar a conta AdMob e os blocos de anúncio | 1 hora |
| 4 | Criar a chave de assinatura e gerar o arquivo do app (AAB) | 30 min |
| 5 | Criar o app no Play Console e preencher os formulários | de 2 a 3 horas |
| 6 | Teste interno: instalar no seu celular | 1 dia |
| 7 | **Teste fechado: 12 testadores por 14 dias seguidos** (obrigatório para conta pessoal nova) | 14 dias ou mais |
| 8 | Pedir acesso à produção | até cerca de 7 dias (revisão do Google) |
| 9 | Publicar em produção | de horas a alguns dias (revisão) |

**Conte com 3 a 5 semanas** do início até o app aparecer na loja. Quase todo esse tempo é espera.

**Custos:**
- **Play Console:** US$ 25, pagos uma vez só, no cartão.
- **AdMob:** gratuito.
- **"Remover anúncios" a R$ 1,99:** o Google fica com 15% de cada venda.

Receita do Google conta como renda. Pergunte a um contador como declarar.

**O que você precisa ter em mãos:**
- uma conta Google, de preferência uma criada só para o jogo (ex.: `velhainfinita.dev@gmail.com`);
- documento com foto (RG ou CNH) e CPF;
- cartão de crédito internacional;
- **um celular Android físico com Android 10 ou mais novo, sem root** (o Google exige para verificar a conta);
- este computador, com o Android Studio instalado (já está);
- um gerenciador de senhas (Bitwarden, 1Password ou o do Google) para guardar a chave do app;
- 12 ou mais pessoas com celular Android dispostas a testar o app por 2 semanas. **Comece a juntar essas pessoas já.**

---

## Fase 0. Terminar o site e o servidor

O merge de 29/12/2026 colocou no ar o servidor e o site novos: exclusão de dados, `/privacidade`, `/excluir-dados` e
`app-ads.txt`. Faltam três coisas.

### 0.1 Nome do responsável e e-mail de contato no site
Hoje `https://www.velhainfinita.com.br/privacidade` mostra **"[definir antes de publicar]"** no lugar do nome do
controlador e do e-mail. O Google recusa política de privacidade sem contato.

1. Decida **quem é o controlador dos dados**. Se você publica como pessoa física, é o seu nome completo. Esse ponto faz
   parte da revisão jurídica pendente (item 15 da seção 0 do `PUBLICACAO.md`).
2. Crie um **e-mail público de contato** do jogo. Ele vai aparecer na política e na ficha da loja.
3. Abra https://vercel.com → projeto **velha-infinita** → **Settings** → **Environment Variables**.
4. Adicione duas variáveis, marcando o ambiente **Production**:
   - `VITE_CONTROLLER_NAME` = nome do controlador;
   - `VITE_CONTACT_EMAIL` = e-mail de contato.
5. Vá em **Deployments**, abra o menu `⋯` do deploy mais recente e clique em **Redeploy**. As variáveis só entram no
   site num build novo.
6. Abra `https://www.velhainfinita.com.br/privacidade` e confira se o nome e o e-mail aparecem.

### 0.2 Apagar os nomes antigos do banco (uma vez só)
As partidas antigas no MongoDB ainda guardam os apelidos dos jogadores. A política diz que não guardam. Siga a seção
"Migração `migrate:remove-names`" do [`server/README.md`](../server/README.md). No PowerShell, os comandos ficam assim:

```powershell
# 1) backup (precisa das MongoDB Database Tools: https://www.mongodb.com/try/download/database-tools)
mongodump --uri="<MONGO_URI de produção>" --out=backup-2026-12-29
# 2) migração
cd server
$env:MONGO_URI = "<MONGO_URI de produção>"
npm run migrate:remove-names
Remove-Item Env:MONGO_URI
```

A `MONGO_URI` de produção está no Render, em **serviço velhainfinita → Environment**. Antes de seguir, confira se o banco
impresso na primeira linha é o de produção. A migração pode rodar de novo sem problema: na segunda vez, ela não muda nada.

### 0.3 Trocar as senhas que vazaram no histórico do git
O `server/.env` antigo continua no histórico do repositório. Troque a senha do usuário do MongoDB Atlas (e atualize a
`MONGO_URI` no Render) e a `ADMIN_PASSWORD` no Render. O Render faz um deploy novo sozinho quando você salva.

---

## Fase 1. Conta de desenvolvedor

1. Entre com a conta Google do jogo em https://play.google.com/console/signup.
2. Escolha o tipo de conta:
   - **"Para você" (pessoal):** é o caminho mais simples, e este guia segue por ele. Exige o teste fechado da fase 7.
   - **Organização:** só se você tiver CNPJ. Pede um número D-U-N-S, que é gratuito mas leva dias, e dispensa o teste
     de 12 pessoas. Se o jurídico decidir que o controlador é uma empresa, volte aqui antes de criar a conta.
3. Preencha:
   - **nome do desenvolvedor:** é o que aparece na loja embaixo do nome do app (ex.: "Velha Infinita" ou o seu nome);
   - **dados de contato:** o Google manda códigos para verificar o e-mail e o telefone;
   - **endereço e dados pessoais:** precisam ser iguais aos do documento.
4. Pague os **US$ 25**.
5. **Verificação de identidade:** envie a foto do RG ou da CNH quando o Console pedir. A análise leva de horas a alguns
   dias, e você recebe um e-mail.
6. **Verificação do celular:** instale o app **Google Play Console** no seu Android (Android 10 ou mais novo), entre com
   a mesma conta e siga o aviso que aparece no Console.
7. **Verificação de desenvolvedor Android:** desde 30/09/2026, é obrigatória para distribuir no Brasil. Na **página
   inicial** do Play Console, confira o status. Se aparecer um pedido para registrar o app (`com.velhainfinita.app`),
   siga as instruções.

> A ficha da loja mostra o nome do desenvolvedor e um e-mail de contato. Em alguns países, mostra também telefone e
> endereço. Leia o que o Console diz que vai ficar público antes de confirmar.

---

## Fase 2. Perfil de pagamentos (para vender "Remover anúncios")

Sem o perfil de pagamentos, não dá para criar o produto `remove_ads`.

1. No Play Console: **Configuração** → **Perfil de pagamentos** → **Criar perfil de pagamentos**.
2. Tipo **Individual**, com nome e endereço iguais aos do documento, e o CPF.
3. Moeda **BRL** e a conta bancária que vai receber.
4. O Google pode pedir documentos extras para pagar vendas no Brasil. Responda pelo **Google Payments Center** quando
   chegar o aviso.

---

## Fase 3. AdMob (anúncios)

1. Entre em https://admob.google.com com a **mesma conta Google**. Crie a conta e preencha endereço e dados fiscais em
   **Pagamentos**. O AdMob só paga acima de um valor mínimo.
2. **Apps → Adicionar app:** Android, "O app está publicado na Google Play?" → **Não** (você liga à loja depois, na fase
   9), nome "Velha Infinita".
3. Crie **dois blocos de anúncio** nesse app:
   - **Banner** (o app usa banner adaptativo; deixe a atualização automática em 30 s ou mais);
   - **Intersticial**.
4. Anote os 3 IDs. Eles têm este formato:
   - ID do app: `ca-app-pub-1234567890123456~1234567890` (com `~`);
   - ID do banner: `ca-app-pub-1234567890123456/1111111111` (com `/`);
   - ID do intersticial: `ca-app-pub-1234567890123456/2222222222`.
5. **Bloqueio de conteúdo:** classificação máxima **PG**.
6. **Não** ative anúncios personalizados. O app sempre pede anúncios não personalizados.
7. **Privacidade e mensagens → GDPR:** crie a mensagem de consentimento para UE, Reino Unido e Suíça (`PUBLICACAO.md`,
   item 11).
8. **Configurações → Dispositivos de teste:** adicione o seu celular. **Nunca clique em anúncio real do seu próprio app**:
   isso pode banir a conta AdMob.
9. **app-ads.txt:** o AdMob mostra uma linha parecida com `google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0`.
   Cole essa linha em `client/public/app-ads.txt`, faça commit e publique. Os passos estão em
   [`client/README.md`](../client/README.md), seção "app-ads.txt". A verificação no AdMob só acontece depois que o app
   estiver na loja.

> App novo no AdMob costuma mostrar poucos anúncios, ou nenhum, até ser aprovado e ligado à loja. No teste fechado, isso
> é normal.

---

## Fase 4. Chave de assinatura e arquivo do app (AAB)

O Google guarda a chave definitiva do app (**Play App Signing**). Você só cria uma **upload key**, que prova que o arquivo
enviado veio de você. Se perder essa chave, dá para pedir uma nova ao suporte do Play. Mesmo assim, guarde bem.

### 4.1 Criar a upload key (uma vez só)
No PowerShell, **fora da pasta do repositório**:

```powershell
New-Item -ItemType Directory -Force C:\chaves-velha
keytool -genkeypair -v -keystore C:\chaves-velha\upload-key.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

- O `keytool` pede uma **senha da keystore** (use uma senha longa) e seus dados (nome e cidade servem).
- Se ele pedir uma senha para a chave, use a mesma.
- Se o `keytool` não for encontrado, use o caminho completo:
  `& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" ...`.
- Guarde **o arquivo `upload-key.jks` e a senha** no gerenciador de senhas, e uma cópia do arquivo fora deste computador.
- **Nunca** coloque esse arquivo no git.

### 4.2 Configurar o projeto
Crie ou edite `mobile/local.properties`. Esse arquivo fica fora do git, e o `sdk.dir` que já estiver lá continua.
Adicione:

```properties
velha.keystore.file=C:\\chaves-velha\\upload-key.jks
velha.keystore.password=SUA_SENHA
velha.key.alias=upload
velha.key.password=SUA_SENHA
velha.admob.appId=ca-app-pub-...~...
velha.admob.bannerId=ca-app-pub-.../...
velha.admob.interstitialId=ca-app-pub-.../...
```

Nos caminhos, use `\\` (barra dupla). Os IDs são os 3 da fase 3.

### 4.3 Gerar o AAB
```powershell
cd mobile
.\gradlew.bat test bundleRelease
```

- O arquivo sai em `mobile\app\build\outputs\bundle\release\app-release.aab`.
- Se o build mostrar o aviso **"IDs de TESTE do Google AdMob"**, os IDs reais não entraram. Confira o `local.properties`.
- **Cada envio ao Play precisa de um `versionCode` maior.** A primeira versão é `versionCode = 1` e
  `versionName = "1.0.0"`, em `mobile/app/build.gradle.kts`. Se precisar corrigir algo e enviar de novo, suba para `2`,
  `"1.0.1"` e assim por diante.

---

## Fase 5. Criar o app e preencher os formulários

### 5.1 Criar o app
Play Console → **Criar app**:
- Nome: `Velha Infinita`;
- Idioma padrão: **Português (Brasil)**;
- **App ou jogo:** Jogo;
- **Gratuito ou pago:** Gratuito. **Depois não dá para mudar para pago**, mas a compra dentro do app continua valendo;
- Aceite as declarações.

O identificador `com.velhainfinita.app` fica fixo quando você envia o primeiro AAB e **nunca mais muda**.

### 5.2 "Configurar o app" (lista no Painel)
O **Painel** do app mostra uma lista de tarefas. Responda cada uma com o que está no `PUBLICACAO.md`:

| Tarefa no Console | O que responder | Onde está |
|---|---|---|
| Política de privacidade | `https://www.velhainfinita.com.br/privacidade` | seção 4 |
| Acesso ao app | "Todas as funções estão disponíveis sem acesso especial" | seção 4 |
| Anúncios | **Sim, o app contém anúncios** | seção 4 |
| Classificação do conteúdo | Questionário IARC: categoria Jogo; tudo "Não", exceto **interação entre usuários (Sim)** e **compras digitais (Sim)** | seção 5 |
| Público-alvo e conteúdo | Faixas **13–15, 16–17 e 18+**. **Não** marque menores de 13 | seção 4 |
| Segurança dos dados (Data Safety) | Tabela completa | seção 6 |
| ID de publicidade | **Sim**: Publicidade, Análise, Prevenção de fraude/segurança | seção 4 |
| Apps governamentais, recursos financeiros, saúde, notícias | Não | — |

- **Data Safety é o formulário que mais derruba apps.** Copie linha por linha da tabela 6.2.
- Marque "há como pedir a exclusão" e informe `https://www.velhainfinita.com.br/excluir-dados`. A rota já está no ar
  desde 29/12/2026.

### 5.3 Ficha da loja
**Crescer → Presença na loja → Ficha principal da loja:**
- **Nome, descrição curta e descrição completa:** copie da seção 3 do `PUBLICACAO.md`;
- **Ícone:** `mobile/store/icon-512.png`;
- **Gráfico de recursos:** `mobile/store/feature-graphic-1024x500.png`;
- **Capturas de tela do telefone:** os 5 arquivos de `mobile/store/screenshots/`.

**Configurações da loja:**
- **Categoria:** Jogos → Tabuleiro;
- **E-mail de contato:** o mesmo da fase 0.1;
- **Site:** `https://www.velhainfinita.com.br`. É por ele que o AdMob acha o `app-ads.txt`, então **nunca** use o
  `vercel.app`.

### 5.4 Países
Em **Produção → Países/regiões** (e em cada faixa de teste), comece só com **Brasil**. O app é só em português, e a
análise jurídica é da lei brasileira. Outros países podem entrar depois.

---

## Fase 6. Teste interno (seu celular)

É a faixa mais rápida. Não conta para os 14 dias, mas serve para conferir o app instalado pela loja.

1. **Testar e lançar → Teste interno → Criar nova versão.**
2. Envie o `app-release.aab`. Na primeira vez, o Console confirma que o app usa o **Play App Signing**: aceite.
3. Em **Notas da versão**, escreva algo como `Primeira versão de teste.` e clique em **Salvar → Revisar → Lançar**.
4. Na aba **Testadores**, crie uma lista com o seu e-mail e copie o **link de participação**.
5. No celular, abra o link, aceite e instale pela Play Store. Jogue uma partida local, uma contra a CPU, uma online e uma
   ranqueada, e confira o Ranking e o Perfil.

### 6.1 Criar o produto "Remover anúncios"
Esta tela só libera **depois** que um AAB com a biblioteca de compras foi enviado, como o do passo acima.

1. **Monetizar → Produtos → Produtos no app → Criar produto.**
2. **ID do produto:** `remove_ads`, exatamente assim. O código procura esse ID, e ele não pode ser mudado depois.
3. Nome "Remover anúncios", uma descrição curta e preço **R$ 1,99**. Clique em **Salvar → Ativar**.
4. **Configuração → Teste de licença:** adicione o seu e-mail e o de quem for testar a compra. Para esses e-mails, a
   compra não é cobrada.

---

## Fase 7. Teste fechado (12 pessoas, 14 dias)

O Google só libera a produção para conta pessoal nova depois de um teste fechado com **12 ou mais testadores participando
sem interrupção por 14 dias**. Se o número cair abaixo de 12, a contagem recomeça.

1. **Testar e lançar → Teste fechado → Criar faixa** (ou use a faixa "Alpha" que já existe).
2. **Testadores:** a forma mais fácil é criar um **Grupo do Google** (https://groups.google.com), chamar as pessoas para
   ele e informar o e-mail do grupo no Console. Uma lista de e-mails também funciona.
3. **Criar nova versão:** envie o AAB (o mesmo do teste interno serve, ou um com `versionCode` maior se você corrigiu
   algo), escreva as notas da versão e mande para **revisão**. A primeira revisão leva de horas a alguns dias.
4. Quando a versão for aprovada, mande para os testadores o **link de participação** (aba Testadores). Cada pessoa
   precisa **abrir o link, aceitar e instalar pela Play Store**.
5. Durante os 14 dias, peça que cada um use o app de verdade, em dias diferentes. O roteiro de teste está na seção 8 do
   `PUBLICACAO.md`. O Google confere se houve uso real.
6. Guarde o que os testadores disserem: problemas encontrados e o que você mudou por causa disso. Você vai precisar
   disso na fase 8.
7. Faça o **teste de compra** (item 9 do `PUBLICACAO.md`) com uma conta de teste de licença: compra pendente, compra
   concluída (os anúncios somem) e reembolso pelo Console (os anúncios voltam).

Se aparecer um bug, corrija, suba o `versionCode`, gere outro AAB e envie uma nova versão na mesma faixa. Os testadores
recebem a atualização e a contagem **não** zera.

---

## Fase 8. Pedir acesso à produção

1. Depois dos 14 dias, o **Painel** mostra **"Solicitar acesso à produção"**.
2. Responda o questionário com honestidade: como você recrutou os testadores, o que eles testaram, o que você mudou com
   o retorno deles e por que o app está pronto.
3. O Google responde em até cerca de 7 dias. Se recusar, ele diz o motivo. Em geral, pede mais tempo de teste ou mais
   engajamento dos testadores.

---

## Fase 9. Publicar

1. **Testar e lançar → Produção → Criar nova versão.** Você pode **promover** a versão do teste fechado, sem gerar outro
   AAB.
2. **Lançamento gradual:** comece com 20% dos usuários. Se não aparecer crash nos primeiros dias, aumente para 100%.
3. **Revisar → Enviar para revisão.** A primeira revisão de produção pode levar alguns dias.
4. Quando o app estiver na loja:
   - **AdMob → o app → Configurações do app → Vincular a uma loja de apps:** procure "Velha Infinita" e vincule;
   - **AdMob → app-ads.txt → Verificar atualizações** (pode levar até 24 h);
   - confira o checklist final da seção 10 do `PUBLICACAO.md`.

---

## Depois de publicar

- **Qualidade → Android vitals:** taxa de crash e de ANR (app travado). Fique abaixo de 1,09% de crash e de 0,47% de ANR,
  ou o Google reduz a visibilidade do app.
- **Avaliações:** responda pelo Console.
- **Atualizações:** a cada versão nova, suba o `versionCode`, gere o AAB e envie em Produção (ou passe antes pelo teste
  fechado). O app já avisa os jogadores sobre a atualização.
- **SDK do AdMob:** a cada atualização dele, confira a seção 6 do `PUBLICACAO.md` contra a página de divulgação de dados do
  Google e atualize o Data Safety se algo mudar.
- **Exigências anuais do Google:** em geral, o Google pede todo ano que o app mire uma versão mais nova do Android. Hoje o
  app mira o Android 16 (`targetSdk 36`). O Console avisa com meses de antecedência.

## Fontes
- Requisitos de teste para contas pessoais novas: https://support.google.com/googleplay/android-developer/answer/14151465
- Verificação de dispositivo e informações da conta: https://support.google.com/googleplay/android-developer/answer/13628312
- Verificação de desenvolvedor Android: https://developer.android.com/developer-verification/guides
- Perfil de pagamentos: https://support.google.com/googleplay/android-developer/answer/7161426
