package com.velhainfinita.app

import android.app.Application
import android.content.Context
import android.os.StrictMode
import android.os.SystemClock
import com.velhainfinita.app.data.DataDeletion
import com.velhainfinita.app.data.PlayerStore
import com.velhainfinita.app.data.RankingApi
import com.velhainfinita.app.monetization.AdMobAdsGateway
import com.velhainfinita.app.monetization.AdsCoordinator
import com.velhainfinita.app.monetization.AdsGateway
import com.velhainfinita.app.monetization.EntitlementGateway
import com.velhainfinita.app.monetization.EntitlementStore
import com.velhainfinita.app.monetization.InterstitialPolicy
import com.velhainfinita.app.monetization.PlayBillingPort
import com.velhainfinita.app.monetization.PlayEntitlementGateway
import com.velhainfinita.app.online.MatchTransport
import com.velhainfinita.app.online.SocketIoTransport
import com.velhainfinita.app.variant.VariantTools
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

/** Dependências do app, montadas à mão (sem framework de DI). */
class AppContainer(context: Context) {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val playerStore = PlayerStore(context)

    // Cold start do Render leva ~30 s: tempo de leitura folgado para o ranking esperar o servidor acordar.
    private val http = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .callTimeout(75, TimeUnit.SECONDS)
        .build()

    val rankingApi = RankingApi(BuildConfig.SERVER_URL, http)

    // Criar o BillingClient e o gateway do AdMob não conecta nem inicializa nada: isso só acontece sob demanda.
    val entitlement: EntitlementGateway = VariantTools.entitlementGateway(
        context,
        PlayEntitlementGateway(PlayBillingPort(context), EntitlementStore(context), appScope),
        appScope,
    )
    val ads: AdsGateway = AdMobAdsGateway(context, VariantTools::consentParams)
    val adsCoordinator = AdsCoordinator(ads, entitlement.state, InterstitialPolicy { SystemClock.elapsedRealtime() })

    // Escopo do app: fechar o Perfil durante o "Excluindo…" não interrompe a exclusão (bug 2 do QA).
    val dataDeletion = DataDeletion(
        deleteRemote = rankingApi::deletePlayer,
        playerId = playerStore::playerId,
        clearLocal = { playerStore.clearPlayer() }, // o consentimento some e a navegação volta ao onboarding
        scope = appScope,
        afterClear = entitlement::clearCache, // o Play pode levar segundos: nunca segura a limpeza local
    )

    fun newMatchTransport(): MatchTransport = SocketIoTransport(BuildConfig.SERVER_URL)
}

class VelhaApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        // M15/P4: só no debug, para achar disco/rede na thread principal (o log aponta a origem).
        if (BuildConfig.DEBUG) {
            StrictMode.setThreadPolicy(
                StrictMode.ThreadPolicy.Builder().detectDiskReads().detectDiskWrites().detectNetwork().penaltyLog().build(),
            )
        }
        container = AppContainer(this)
        container.rankingApi.warmUp()
    }
}
