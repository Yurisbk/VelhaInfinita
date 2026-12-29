package com.velhainfinita.app.variant

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.edit
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.android.ump.ConsentDebugSettings
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import com.velhainfinita.app.R
import com.velhainfinita.app.monetization.Entitlement
import com.velhainfinita.app.monetization.EntitlementGateway
import com.velhainfinita.app.monetization.PurchaseOutcome
import com.velhainfinita.app.ui.GhostButton
import com.velhainfinita.app.ui.MutedText
import com.velhainfinita.app.ui.SectionTitle
import com.velhainfinita.app.ui.VelhaCard
import com.velhainfinita.app.ui.VelhaColors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

private const val PREFS = "debug_tools"
private const val KEY_SIM = "simulated_entitlement"
private const val KEY_UMP_EEA = "ump_debug_eea"
private const val SIM_PRICE = "R$ 1,99 (simulado)"

/**
 * Simulador de compra (M8): só existe no debug. Com um estado simulado escolhido, ele substitui o Play;
 * em "Play real" tudo passa pelo Billing de verdade. Persistido para testar "reabrir com OWNED".
 * M15/P4: as preferências são lidas e gravadas em Dispatchers.IO; até carregar, o direito fica desconhecido (null),
 * então os anúncios não iniciam antes de saber se o simulado é OWNED.
 */
class PurchaseSimulator(
    context: Context,
    private val real: EntitlementGateway,
    private val scope: CoroutineScope,
) : EntitlementGateway {
    private val appContext = context.applicationContext
    private val prefs by lazy { appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE) } // só em Dispatchers.IO
    private val loaded = MutableStateFlow(false)
    private val sim = MutableStateFlow<Entitlement?>(null)
    val simulated: StateFlow<Entitlement?> = sim.asStateFlow()

    private val _umpEea = MutableStateFlow(false)
    val umpEea: StateFlow<Boolean> = _umpEea.asStateFlow()

    init {
        scope.launch(Dispatchers.IO) {
            sim.value = prefs.getString(KEY_SIM, null)?.let { runCatching { Entitlement.valueOf(it) }.getOrNull() }
            _umpEea.value = prefs.getBoolean(KEY_UMP_EEA, false)
            loaded.value = true
        }
    }

    override val state: StateFlow<Entitlement?> = combine(loaded, sim, real.state) { l, s, r -> if (!l) null else s ?: r }
        .stateIn(scope, SharingStarted.Eagerly, null)

    override val price: StateFlow<String?> = combine(sim, real.price) { s, p -> if (s != null) SIM_PRICE else p }
        .stateIn(scope, SharingStarted.Eagerly, real.price.value)

    fun set(value: Entitlement?) {
        sim.value = value
        scope.launch(Dispatchers.IO) { prefs.edit { if (value == null) remove(KEY_SIM) else putString(KEY_SIM, value.name) } }
    }

    fun setUmpEea(value: Boolean) {
        _umpEea.value = value
        scope.launch(Dispatchers.IO) { prefs.edit { putBoolean(KEY_UMP_EEA, value) } }
    }

    override suspend fun refresh() = real.refresh()

    // Simulado: "comprar" vira pagamento pendente; os botões do painel concluem ou cancelam.
    override suspend fun launchPurchase(activity: android.app.Activity): PurchaseOutcome =
        if (sim.value != null) PurchaseOutcome.STARTED.also { set(Entitlement.PENDING) } else real.launchPurchase(activity)

    override suspend fun clearCache() = real.clearCache()
}

object VariantTools {
    private var simulator: PurchaseSimulator? = null

    fun entitlementGateway(context: Context, real: EntitlementGateway, scope: CoroutineScope): EntitlementGateway =
        PurchaseSimulator(context, real, scope).also { simulator = it }

    /** Só no debug: geografia UE de teste do UMP. Emuladores já contam como aparelho de teste. */
    fun consentParams(context: Context): ConsentRequestParameters {
        // Já carregado em IO pelo simulador: o UMP só inicia depois que o direito ficou conhecido.
        val eea = simulator?.umpEea?.value == true
        return ConsentRequestParameters.Builder().apply {
            if (eea) {
                setConsentDebugSettings(
                    ConsentDebugSettings.Builder(context)
                        .setDebugGeography(ConsentDebugSettings.DebugGeography.DEBUG_GEOGRAPHY_EEA)
                        .build(),
                )
            }
        }.build()
    }

    @Composable
    fun DebugPanel() {
        val sim = simulator ?: return
        val context = LocalContext.current
        val simulated by sim.simulated.collectAsStateWithLifecycle()
        val eea by sim.umpEea.collectAsStateWithLifecycle()

        VelhaCard {
            SectionTitle(stringResource(R.string.debug_sim_title))
            MutedText(stringResource(R.string.debug_sim_current, simulated?.name ?: stringResource(R.string.debug_sim_real)), color = VelhaColors.Muted)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(stringResource(R.string.debug_sim_real), { sim.set(null) }, Modifier.weight(1f))
                GhostButton(Entitlement.NONE.name, { sim.set(Entitlement.NONE) }, Modifier.weight(1f))
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(Entitlement.PENDING.name, { sim.set(Entitlement.PENDING) }, Modifier.weight(1f))
                GhostButton(Entitlement.OWNED.name, { sim.set(Entitlement.OWNED) }, Modifier.weight(1f))
            }
            GhostButton(stringResource(R.string.debug_sim_refund), { sim.set(Entitlement.NONE) })

            SectionTitle(stringResource(R.string.debug_ump_title))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.debug_ump_eea), modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                Switch(checked = eea, onCheckedChange = sim::setUmpEea)
            }
            GhostButton(stringResource(R.string.debug_ump_reset), { UserMessagingPlatform.getConsentInformation(context).reset() })
            MutedText(stringResource(R.string.debug_restart_hint))
        }
    }
}
