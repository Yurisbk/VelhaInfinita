# Velha Infinita: app Android

Kotlin + Jetpack Compose. minSdk 26, compile/targetSdk 36. Use o wrapper (`.\gradlew.bat` no Windows).

```
.\gradlew.bat test            # testes JVM (regras, IA, online, segurança, compra, anúncios, exclusão)
.\gradlew.bat assembleDebug   # servidor http://10.0.2.2:3001, IDs de TESTE do AdMob, simulador de compra
.\gradlew.bat lintDebug
.\gradlew.bat bundleRelease   # AAB para o Play (https://velhainfinita.onrender.com, R8), exige upload key + IDs do AdMob
.\gradlew.bat assembleRelease # APK release, mesmas exigências
```

`test`, `assembleDebug` e `lintDebug` não precisam de nenhum segredo. O debug usa **sempre** os IDs de teste oficiais do
Google: nunca coloque IDs reais no debug (clicar no próprio anúncio real pode banir a conta AdMob).

## Upload key (assinatura do release)

O Play usa **Play App Signing**: o Google guarda a chave do app e você assina o AAB com a **upload key**. A keystore e as
senhas ficam **fora do repositório** (num gerenciador de senhas). Defina em `mobile/local.properties` (ignorado pelo git):

```
velha.keystore.file=C:\\caminho\\fora\\do\\repo\\upload-key.jks
velha.keystore.password=...
velha.key.alias=...
velha.key.password=...
```

ou as variáveis de ambiente `VELHA_KEYSTORE_FILE`, `VELHA_KEYSTORE_PASSWORD`, `VELHA_KEY_ALIAS`, `VELHA_KEY_PASSWORD`.

## IDs do AdMob (só release)

```
velha.admob.appId=ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY
velha.admob.bannerId=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
velha.admob.interstitialId=ca-app-pub-XXXXXXXXXXXXXXXX/WWWWWWWWWW
```

ou `VELHA_ADMOB_APPID`, `VELHA_ADMOB_BANNERID`, `VELHA_ADMOB_INTERSTITIALID`.

Sem a upload key ou sem os IDs, `bundleRelease`/`assembleRelease` falham com uma mensagem dizendo o que falta. Com os IDs
de teste do Google o build passa, mas imprime um aviso (release sem receita). O roteiro completo de publicação está em
[`PUBLICACAO.md`](PUBLICACAO.md).
