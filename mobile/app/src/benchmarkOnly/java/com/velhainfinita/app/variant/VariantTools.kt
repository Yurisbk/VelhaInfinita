package com.velhainfinita.app.variant

import android.app.Activity
import android.content.Context
import androidx.compose.runtime.Composable
import com.google.android.ump.ConsentRequestParameters
import com.velhainfinita.app.monetization.Entitlement
import com.velhainfinita.app.monetization.EntitlementGateway
import com.velhainfinita.app.monetization.PurchaseOutcome
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * M15: só nos build types de benchmark (benchmarkRelease/nonMinifiedRelease, ver app/build.gradle.kts).
 * Direito OWNED fixo: Mobile Ads e UMP nunca inicializam e o Billing nunca é consultado, então as medições não
 * dependem de anúncio nem de rede. Não existe no release.
 */
private object BenchmarkOwnedEntitlement : EntitlementGateway {
    override val state: StateFlow<Entitlement?> = MutableStateFlow(Entitlement.OWNED)
    override val price: StateFlow<String?> = MutableStateFlow(null)
    override suspend fun refresh() = Unit
    override suspend fun launchPurchase(activity: Activity) = PurchaseOutcome.UNAVAILABLE
    override suspend fun clearCache() = Unit
}

object VariantTools {
    fun entitlementGateway(context: Context, real: EntitlementGateway, scope: CoroutineScope): EntitlementGateway =
        BenchmarkOwnedEntitlement

    fun consentParams(context: Context): ConsentRequestParameters = ConsentRequestParameters.Builder().build()

    @Composable
    fun DebugPanel() = Unit
}
