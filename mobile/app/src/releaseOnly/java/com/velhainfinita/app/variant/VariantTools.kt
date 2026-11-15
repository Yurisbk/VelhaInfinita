package com.velhainfinita.app.variant

import android.content.Context
import androidx.compose.runtime.Composable
import com.google.android.ump.ConsentRequestParameters
import com.velhainfinita.app.monetization.EntitlementGateway
import kotlinx.coroutines.CoroutineScope

/** Release: Play Billing de verdade, UMP sem configuração de depuração e nenhum simulador. */
object VariantTools {
    fun entitlementGateway(context: Context, real: EntitlementGateway, scope: CoroutineScope): EntitlementGateway = real

    fun consentParams(context: Context): ConsentRequestParameters = ConsentRequestParameters.Builder().build()

    @Composable
    fun DebugPanel() = Unit
}
