package com.velhainfinita.app.monetization

import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** AdMob + UMP falsos: contam o que o app pediu ao SDK. */
private class FakeAds : AdsGateway {
    override val ready = MutableStateFlow(false)
    override val privacyOptionsRequired: StateFlow<Boolean> = MutableStateFlow(false)
    override var interstitialReady = true
    var starts = 0
    var shown = 0
    var attempts = 0

    override fun start(activity: Activity) { starts++ }
    override fun showPrivacyOptions(activity: Activity) = Unit
    override fun showInterstitial(activity: Activity): Boolean {
        attempts++
        if (!interstitialReady) return false
        shown++
        return true
    }

    @Composable override fun Banner(modifier: Modifier) = Unit
}

class AdsCoordinatorTest {
    private var clock = 0L
    private val ads = FakeAds()
    private val entitlement = MutableStateFlow<Entitlement?>(Entitlement.NONE)
    private val coordinator = AdsCoordinator(ads, entitlement, InterstitialPolicy { clock })
    private val activity = Activity()

    private fun finishGames(n: Int) = repeat(n) { coordinator.onGameFinished() }

    // "Comprou não inicializa"
    @Test fun `OWNED não inicializa Ads nem UMP`() {
        entitlement.value = Entitlement.OWNED
        coordinator.onAppReady(activity, consented = true)
        assertEquals(0, ads.starts)
    }

    @Test fun `direito ainda desconhecido não inicializa`() {
        entitlement.value = null
        coordinator.onAppReady(activity, consented = true)
        assertEquals(0, ads.starts)
    }

    @Test fun `sem o aceite do aviso LGPD não inicializa`() {
        coordinator.onAppReady(activity, consented = false)
        assertEquals(0, ads.starts)
    }

    @Test fun `NONE e PENDING inicializam`() {
        coordinator.onAppReady(activity, consented = true)
        entitlement.value = Entitlement.PENDING
        coordinator.onAppReady(activity, consented = true)
        assertEquals(2, ads.starts) // o gateway real é idempotente
    }

    @Test fun `banner some na hora em que a compra vira OWNED`() = runTest {
        ads.ready.value = true
        assertTrue(coordinator.showAds.first())
        entitlement.value = Entitlement.PENDING
        assertTrue(coordinator.showAds.first()) // pagamento pendente mantém os anúncios
        entitlement.value = Entitlement.OWNED
        assertFalse(coordinator.showAds.first())
    }

    @Test fun `sem SDK pronto não há banner`() = runTest {
        assertFalse(coordinator.showAds.first())
    }

    // Frequência do intersticial (relógio injetável)
    @Test fun `só depois de 3 partidas terminadas`() {
        ads.ready.value = true
        finishGames(2)
        assertFalse(coordinator.onResultTransition(activity, online = false))
        finishGames(1)
        assertTrue(coordinator.onResultTransition(activity, online = false))
        assertEquals(1, ads.shown)
    }

    @Test fun `no mínimo 3 minutos entre intersticiais`() {
        ads.ready.value = true
        finishGames(3)
        assertTrue(coordinator.onResultTransition(activity, online = false))
        finishGames(3)
        clock += 2 * 60_000
        assertFalse(coordinator.onResultTransition(activity, online = false))
        clock += 60_000
        assertTrue(coordinator.onResultTransition(activity, online = false))
        assertEquals(2, ads.shown)
    }

    @Test fun `um a cada 3 partidas, não a cada transição`() {
        ads.ready.value = true
        finishGames(3)
        assertTrue(coordinator.onResultTransition(activity, online = false))
        clock += 10 * 60_000
        finishGames(2)
        assertFalse(coordinator.onResultTransition(activity, online = false))
    }

    @Test fun `nunca online`() {
        ads.ready.value = true
        finishGames(10)
        clock += 60 * 60_000
        assertFalse(coordinator.onResultTransition(activity, online = true))
        assertEquals(0, ads.shown)
    }

    @Test fun `sem intersticial carregado o jogo segue e a vez não se perde`() {
        ads.ready.value = true
        ads.interstitialReady = false
        finishGames(3)
        assertFalse(coordinator.onResultTransition(activity, online = false))
        ads.interstitialReady = true
        assertTrue(coordinator.onResultTransition(activity, online = false))
    }

    // Bug 1 do QA: a tentativa sem anúncio chega ao gateway, que aproveita para pedir outra carga.
    @Test fun `transição elegível sem anúncio pede ao gateway mesmo assim`() {
        ads.ready.value = true
        ads.interstitialReady = false
        finishGames(3)
        assertFalse(coordinator.onResultTransition(activity, online = false))
        assertEquals(1, ads.attempts)
        assertEquals(0, ads.shown)
    }

    @Test fun `OWNED nunca mostra intersticial`() {
        ads.ready.value = true
        entitlement.value = Entitlement.OWNED
        finishGames(3)
        assertFalse(coordinator.onResultTransition(activity, online = false))
        assertEquals(0, ads.shown)
    }
}
