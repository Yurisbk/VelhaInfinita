import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.baselineprofile)
}

// Assinatura do release: local.properties (fora do git) ou variáveis de ambiente. Nunca no repositório.
val localProps = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
fun secret(key: String): String? =
    (localProps.getProperty(key) ?: System.getenv(key.uppercase().replace('.', '_')))?.takeIf { it.isNotBlank() }

val signingStoreFile = secret("velha.keystore.file")
val signingStorePassword = secret("velha.keystore.password")
val signingKeyAlias = secret("velha.key.alias")
val signingKeyPassword = secret("velha.key.password")
val hasReleaseSigning = listOf(signingStoreFile, signingStorePassword, signingKeyAlias, signingKeyPassword).all { it != null }

// AdMob (decisão 1): debug usa SEMPRE os IDs de teste oficiais do Google (clicar no próprio anúncio real
// pode banir a conta). Release lê os IDs reais de local.properties/variáveis de ambiente.
val googleTestAppId = "ca-app-pub-3940256099942544~3347511713"
val googleTestBannerId = "ca-app-pub-3940256099942544/9214589741"
val googleTestInterstitialId = "ca-app-pub-3940256099942544/1033173712"
val releaseAdmobAppId = secret("velha.admob.appId")
val releaseAdmobBannerId = secret("velha.admob.bannerId")
val releaseAdmobInterstitialId = secret("velha.admob.interstitialId")
val missingReleaseAdmob = listOf(
    "velha.admob.appId" to releaseAdmobAppId,
    "velha.admob.bannerId" to releaseAdmobBannerId,
    "velha.admob.interstitialId" to releaseAdmobInterstitialId,
).filter { it.second == null }.map { it.first }
if (listOf(releaseAdmobAppId, releaseAdmobBannerId, releaseAdmobInterstitialId).any { it?.contains("3940256099942544") == true }) {
    logger.warn("AVISO: o release está com IDs de TESTE do Google AdMob (sem receita). Use os IDs reais antes de publicar.")
}

// Override só para QA rodar o release contra o servidor local (nunca produção) e ver o cleartext ser bloqueado.
val releaseServerUrlOverride = findProperty("velha.releaseServerUrl") as String?
val releaseServerUrl = releaseServerUrlOverride ?: "https://velhainfinita.onrender.com"
if (releaseServerUrlOverride != null) {
    logger.warn("AVISO: -Pvelha.releaseServerUrl=$releaseServerUrlOverride em uso. Este release NÃO aponta para a produção; só para QA, nunca distribua.")
}

android {
    namespace = "com.velhainfinita.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.velhainfinita.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "PRIVACY_URL", "\"https://velha-infinita.vercel.app/privacidade\"")
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(signingStoreFile!!)
                storePassword = signingStorePassword
                keyAlias = signingKeyAlias
                keyPassword = signingKeyPassword
            }
        }
    }

    buildTypes {
        debug {
            // 10.0.2.2 = máquina host vista do emulador; cleartext liberado só para ele (src/debug/res/xml).
            buildConfigField("String", "SERVER_URL", "\"http://10.0.2.2:3001\"")
            manifestPlaceholders["admobAppId"] = googleTestAppId
            buildConfigField("String", "ADMOB_BANNER_ID", "\"$googleTestBannerId\"")
            buildConfigField("String", "ADMOB_INTERSTITIAL_ID", "\"$googleTestInterstitialId\"")
        }
        release {
            buildConfigField("String", "SERVER_URL", "\"$releaseServerUrl\"")
            // Vazio quando falta: o empacotamento falha em checkReleaseConfig antes de gerar o APK/AAB.
            manifestPlaceholders["admobAppId"] = releaseAdmobAppId.orEmpty()
            buildConfigField("String", "ADMOB_BANNER_ID", "\"${releaseAdmobBannerId.orEmpty()}\"")
            buildConfigField("String", "ADMOB_INTERSTITIAL_ID", "\"${releaseAdmobInterstitialId.orEmpty()}\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions {
        // android.util.Log (AppLog) vira no-op nos testes JVM.
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

// M15: build types que o plugin de Baseline Profile cria a partir do release, só para medir no emulador.
// Assinados com a chave de debug (nunca a upload key), servidor local (o cleartext do release bloqueia: nada sai
// do aparelho), App ID de TESTE do AdMob e o direito OWNED fixo de src/benchmarkOnly (sem anúncio nem Billing).
// Nada disso entra no build type release.
val benchmarkBuildTypes = setOf("benchmarkRelease", "nonMinifiedRelease")
android.buildTypes.configureEach {
    if (name in benchmarkBuildTypes) signingConfig = android.signingConfigs.getByName("debug")
}
// Fontes por build type registradas pela Variant API: o plugin copia os source sets da DSL do release para os de
// benchmark, e assim o VariantTools do release (src/releaseOnly) nunca entra neles, nem o OWNED fixo no release.
androidComponents {
    onVariants { variant ->
        if (variant.buildType == "release") variant.sources.java?.addStaticSourceDirectory("src/releaseOnly/java")
        if (variant.buildType in benchmarkBuildTypes) {
            variant.sources.java?.addStaticSourceDirectory("src/benchmarkOnly/java")
            variant.manifestPlaceholders.put("admobAppId", googleTestAppId)
            variant.buildConfigFields?.put("SERVER_URL", com.android.build.api.variant.BuildConfigField("String", "\"http://10.0.2.2:3001\"", null))
            variant.buildConfigFields?.put("ADMOB_BANNER_ID", com.android.build.api.variant.BuildConfigField("String", "\"$googleTestBannerId\"", null))
            variant.buildConfigFields?.put("ADMOB_INTERSTITIAL_ID", com.android.build.api.variant.BuildConfigField("String", "\"$googleTestInterstitialId\"", null))
        }
    }
}

baselineProfile {
    // Usa o startup profile gerado para ordenar o dex (classes da abertura no dex principal).
    dexLayoutOptimization = true
}

// Checado só no empacotamento (APK e AAB): test, assembleDebug e lint rodam sem nenhum segredo.
val checkReleaseConfig by tasks.registering {
    val signingOk = hasReleaseSigning
    val missingAdmob = missingReleaseAdmob
    doLast {
        val problems = buildList {
            if (!signingOk) {
                add(
                    "Release sem assinatura (upload key) configurada. Defina velha.keystore.file, velha.keystore.password, " +
                        "velha.key.alias e velha.key.password em mobile/local.properties, ou as variáveis de ambiente " +
                        "VELHA_KEYSTORE_FILE, VELHA_KEYSTORE_PASSWORD, VELHA_KEY_ALIAS e VELHA_KEY_PASSWORD.",
                )
            }
            if (missingAdmob.isNotEmpty()) {
                add(
                    "Release sem IDs do AdMob: faltam ${missingAdmob.joinToString()} em mobile/local.properties " +
                        "(ou VELHA_ADMOB_APPID, VELHA_ADMOB_BANNERID, VELHA_ADMOB_INTERSTITIALID).",
                )
            }
        }
        if (problems.isNotEmpty()) throw GradleException(problems.joinToString(" ") + " Veja mobile/README.md.")
    }
}
tasks.configureEach { if (name == "packageRelease" || name == "packageReleaseBundle") dependsOn(checkReleaseConfig) }

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.okhttp)
    // O Android já traz org.json; a cópia antiga que a lib puxa conflitaria com a do sistema.
    implementation(libs.socketio.client) { exclude(group = "org.json", module = "json") }
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.play.services.ads)
    implementation(libs.ump)
    implementation(libs.billing.ktx)
    implementation(libs.app.update.ktx)
    implementation(libs.androidx.profileinstaller)
    "baselineProfile"(project(":baselineprofile"))

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.org.json)
    testImplementation(libs.okhttp.mockwebserver)
}
