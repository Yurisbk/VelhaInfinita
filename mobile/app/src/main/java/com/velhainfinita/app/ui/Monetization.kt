package com.velhainfinita.app.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.velhainfinita.app.BuildConfig
import com.velhainfinita.app.R
import com.velhainfinita.app.monetization.AdsCoordinator
import com.velhainfinita.app.monetization.AdsGateway
import com.velhainfinita.app.monetization.Entitlement
import com.velhainfinita.app.monetization.EntitlementGateway
import com.velhainfinita.app.monetization.PurchaseOutcome
import com.velhainfinita.app.variant.VariantTools
import kotlinx.coroutines.launch

/** Peças de monetização que as telas usam, sem passar por todos os parâmetros. */
class Monetization(
    val ads: AdsGateway,
    val coordinator: AdsCoordinator,
    val entitlement: EntitlementGateway,
    val openRemoveAds: () -> Unit,
)

val LocalMonetization = staticCompositionLocalOf<Monetization?> { null }

/**
 * Banner adaptativo + link "Remover anúncios" no rodapé (decisão 3). Só em Menu, Ranking, Perfil e lobbies
 * online; nunca no tabuleiro, em partida, no onboarding ou na tela de compra. Some na hora com OWNED.
 */
@Composable
fun AdFooter() {
    val m = LocalMonetization.current ?: return
    val show by m.coordinator.showAds.collectAsStateWithLifecycle(initialValue = false)
    if (!show) return
    // Bug 3 do QA: banner e link só aparecem juntos, depois do banner carregar. Até lá o banner fica composto com
    // altura zero, para poder carregar (e recarregar quando a rede voltar).
    val loaded by m.ads.bannerLoaded.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
        if (loaded) {
            TextButton(onClick = m.openRemoveAds, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.remove_ads), color = VelhaColors.Muted)
            }
        }
        Box(if (loaded) Modifier.fillMaxWidth() else Modifier.fillMaxWidth().height(0.dp)) {
            m.ads.Banner(Modifier.fillMaxWidth())
        }
    }
}

/** Política de privacidade no navegador externo (nada de WebView própria). */
fun openPrivacyPolicy(context: Context) {
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, BuildConfig.PRIVACY_URL.toUri()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(context, R.string.privacy_policy_unavailable, Toast.LENGTH_SHORT).show()
    }
}

@Composable
fun PrivacyPolicyLink() {
    val context = LocalContext.current
    TextButton(onClick = { openPrivacyPolicy(context) }, modifier = Modifier.heightIn(min = 48.dp)) {
        Text(stringResource(R.string.privacy_policy_link), color = VelhaColors.X)
    }
}

/** Status curto do direito, usado no card do Perfil. */
@Composable
fun entitlementStatus(entitlement: Entitlement?): String = stringResource(
    when (entitlement) {
        Entitlement.OWNED -> R.string.remove_ads_owned
        Entitlement.PENDING -> R.string.remove_ads_pending
        else -> R.string.remove_ads_status_none
    },
)

/** Tela de compra: sem banner (decisão 3). */
@Composable
fun RemoveAdsScreen(onBack: () -> Unit) {
    val m = LocalMonetization.current ?: return
    val activity = LocalActivity.current
    val scope = rememberCoroutineScope()
    val entitlement by m.entitlement.state.collectAsStateWithLifecycle()
    val price by m.entitlement.price.collectAsStateWithLifecycle()
    var outcome by rememberSaveable { mutableStateOf<PurchaseOutcome?>(null) }

    Screen(stringResource(R.string.remove_ads_title)) {
        VelhaCard {
            Text(stringResource(R.string.remove_ads_body), color = VelhaColors.Muted, textAlign = TextAlign.Center)
            when (entitlement) {
                Entitlement.OWNED -> Text(stringResource(R.string.remove_ads_owned), color = VelhaColors.Win, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                Entitlement.PENDING -> Text(stringResource(R.string.remove_ads_pending), color = VelhaColors.Elo, textAlign = TextAlign.Center)
                else -> {
                    val current = price
                    if (current == null || outcome == PurchaseOutcome.UNAVAILABLE) {
                        ErrorBanner(stringResource(R.string.remove_ads_unavailable))
                        GhostButton(stringResource(R.string.try_again), {
                            outcome = null
                            scope.launch { m.entitlement.refresh() }
                        })
                    } else {
                        if (outcome == PurchaseOutcome.ERROR) ErrorBanner(stringResource(R.string.remove_ads_error))
                        PrimaryButton(stringResource(R.string.remove_ads_buy, current), {
                            if (activity != null) scope.launch { outcome = m.entitlement.launchPurchase(activity) }
                        }, color = VelhaColors.ModeRanked)
                    }
                }
            }
        }
        VariantTools.DebugPanel()
        GhostButton(stringResource(R.string.back), onBack)
    }
}

/** Transição "Jogar de novo"/"Voltar" depois do resultado em Local/CPU: talvez um intersticial (decisão 3). */
@Composable
fun rememberAfterResult(hasResult: Boolean): () -> Unit {
    val m = LocalMonetization.current
    val activity = LocalActivity.current
    return { if (hasResult && m != null && activity != null) m.coordinator.onResultTransition(activity, online = false) }
}
