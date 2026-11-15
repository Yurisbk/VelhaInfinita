package com.velhainfinita.app.monetization

import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Bundle
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.getSystemService
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.google.ads.mediation.admob.AdMobAdapter
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import com.velhainfinita.app.AppLog
import com.velhainfinita.app.BuildConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Decisão 2: todo pedido é não personalizado (extra `npa` do AdMobAdapter, mecanismo documentado em
 * https://developers.google.com/admob/android/next-gen/migration/migrate-ad-requests). Nenhum user ID nem
 * parâmetro customizado: o playerId nunca chega ao AdMob.
 */
private fun npaRequest(): AdRequest =
    AdRequest.Builder().addNetworkExtrasBundle(AdMobAdapter::class.java, Bundle().apply { putInt("npa", 1) }).build()

class AdMobAdsGateway(
    context: Context,
    /** Debug: geografia de teste do UMP (src/debug); release: parâmetros padrão. */
    private val consentParams: (Context) -> ConsentRequestParameters,
) : AdsGateway {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val updatingConsent = AtomicBoolean(false)
    private val initStarted = AtomicBoolean(false)

    private val _ready = MutableStateFlow(false)
    override val ready: StateFlow<Boolean> = _ready.asStateFlow()

    private val _privacyOptionsRequired = MutableStateFlow(false)
    override val privacyOptionsRequired: StateFlow<Boolean> = _privacyOptionsRequired.asStateFlow()

    private val _bannerLoaded = MutableStateFlow(false)
    override val bannerLoaded: StateFlow<Boolean> = _bannerLoaded.asStateFlow()

    private val interstitial = InterstitialSlot<InterstitialAd> { done ->
        InterstitialAd.load(
            appContext,
            BuildConfig.ADMOB_INTERSTITIAL_ID,
            npaRequest(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) = done(ad)

                override fun onAdFailedToLoad(error: LoadAdError) {
                    AppLog.d("intersticial não carregou: ${error.code}")
                    done(null)
                }
            },
        )
    }

    override val interstitialReady: Boolean get() = interstitial.ready

    /**
     * Chamado a cada volta ao primeiro plano (só sem OWNED e com o aviso aceito). Se a atualização do consentimento
     * falhou antes (app aberto offline, primeira vez), tenta de novo; depois de inicializado não faz nada.
     */
    override fun start(activity: Activity) {
        if (initStarted.get() || !updatingConsent.compareAndSet(false, true)) return
        val info = UserMessagingPlatform.getConsentInformation(activity)
        info.requestConsentInfoUpdate(
            activity,
            consentParams(activity),
            // Formulário só onde a lei exige (UE/Reino Unido/Suíça).
            {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) {
                    updatingConsent.set(false)
                    onConsentResolved(info)
                }
            },
            { error ->
                AppLog.w("UMP falhou: ${error.errorCode}")
                updatingConsent.set(false)
                onConsentResolved(info) // offline: vale o consentimento da sessão anterior
            },
        )
        // Consentimento de uma sessão anterior já permite começar sem esperar a atualização.
        if (info.canRequestAds()) onConsentResolved(info)
    }

    private fun onConsentResolved(info: ConsentInformation) {
        _privacyOptionsRequired.value =
            info.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
        if (!info.canRequestAds() || !initStarted.compareAndSet(false, true)) return
        MobileAds.setRequestConfiguration(
            RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build(),
        )
        scope.launch(Dispatchers.Default) {
            MobileAds.initialize(appContext) {
                _ready.value = true
                scope.launch { interstitial.ensureLoaded() }
            }
        }
    }

    override fun showPrivacyOptions(activity: Activity) {
        UserMessagingPlatform.showPrivacyOptionsForm(activity) {
            onConsentResolved(UserMessagingPlatform.getConsentInformation(activity))
        }
    }

    override fun showInterstitial(activity: Activity): Boolean {
        val ad = interstitial.take() ?: return false // sem anúncio: take() já pediu outra carga
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() = interstitial.ensureLoaded()
            override fun onAdFailedToShowFullScreenContent(error: AdError) = interstitial.ensureLoaded()
        }
        ad.show(activity)
        return true
    }

    /**
     * Banner adaptativo, um pedido por entrada de tela. Fica com altura zero até carregar (bug 3 do QA: nada de link sobre
     * espaço vazio) e, só se a carga falhou, tenta de novo ao voltar ao primeiro plano ou quando a rede volta.
     */
    @Composable
    override fun Banner(modifier: Modifier) {
        val context = LocalContext.current
        val holder = remember { arrayOfNulls<AdView>(1) }
        val gate = remember { BannerReloadGate() }
        // Só depois de uma falha: ON_RESUME (imediato ao entrar) e onAvailable (imediato ao registrar) não duplicam o pedido.
        val reloadIfFailed = { holder[0]?.let { if (gate.tryReload()) it.loadAd(npaRequest()) } }

        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { reloadIfFailed() }
        DisposableEffect(Unit) {
            val connectivity = context.getSystemService<ConnectivityManager>()
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    scope.launch { reloadIfFailed() }
                }
            }
            runCatching { connectivity?.registerDefaultNetworkCallback(callback) }
            onDispose { runCatching { connectivity?.unregisterNetworkCallback(callback) } }
        }

        BoxWithConstraints(modifier.fillMaxWidth()) {
            val widthDp = maxWidth.value.toInt()
            AndroidView(
                modifier = Modifier.fillMaxWidth(),
                factory = { ctx ->
                    _bannerLoaded.value = false // um banner por tela: o estado é do que acabou de entrar
                    AdView(ctx).apply {
                        adUnitId = BuildConfig.ADMOB_BANNER_ID
                        setAdSize(AdSize.getLargeAnchoredAdaptiveBannerAdSize(ctx, widthDp))
                        adListener = object : AdListener() {
                            override fun onAdLoaded() {
                                _bannerLoaded.value = true
                            }

                            override fun onAdFailedToLoad(error: LoadAdError) {
                                _bannerLoaded.value = false
                                gate.onFailed()
                            }
                        }
                        holder[0] = this
                        loadAd(npaRequest())
                    }
                },
                onRelease = {
                    if (holder[0] === it) holder[0] = null
                    it.destroy()
                },
            )
        }
    }
}
