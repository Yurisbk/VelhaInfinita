package com.velhainfinita.app.ui

import androidx.activity.compose.LocalActivity
import androidx.activity.compose.ReportDrawn
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.velhainfinita.app.R
import com.velhainfinita.app.data.DataDeletion
import com.velhainfinita.app.data.DeleteState
import com.velhainfinita.app.data.PlayerStore
import com.velhainfinita.app.monetization.Entitlement
import com.velhainfinita.app.security.NameCheck
import com.velhainfinita.app.security.NameError
import com.velhainfinita.app.security.validateName
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Apelido (onboarding e Perfil) e "Excluir meus dados". Apelido inválido devolve o motivo e não é salvo (M3/M7.1). */
class ProfileViewModel(
    private val store: PlayerStore,
    private val deletion: DataDeletion,
) : ViewModel() {
    private val _saved = MutableStateFlow(false)
    val saved: StateFlow<Boolean> = _saved.asStateFlow()

    val delete: StateFlow<DeleteState> = deletion.state

    init {
        deletion.dismissError() // abriu o Perfil: erro de uma tentativa anterior não aparece
    }

    override fun onCleared() {
        deletion.dismissError() // saiu do Perfil
    }

    fun accept(input: String): NameError? = withValidName(input) { store.acceptConsent(it) }

    fun save(input: String): NameError? = withValidName(input) {
        store.setName(it)
        _saved.value = true
        delay(2_000)
        _saved.value = false
    }

    /** M11: roda no escopo do app (DataDeletion); só o 204 apaga, e o app volta ao onboarding. */
    fun deleteMyData() = deletion.start()

    private fun withValidName(input: String, action: suspend (String) -> Unit): NameError? =
        when (val check = validateName(input)) {
            is NameCheck.Invalid -> check.reason
            is NameCheck.Valid -> {
                viewModelScope.launch { action(check.name) }
                null
            }
        }
}

/** Aviso de privacidade da decisão 8 (onboarding e Perfil). */
@Composable
fun PrivacyNotice() {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionTitle(stringResource(R.string.privacy_title))
        for (
            id in listOf(
                R.string.privacy_intro,
                R.string.privacy_device,
                R.string.privacy_server,
                R.string.privacy_ads,
                R.string.privacy_purchase,
            )
        ) {
            Text(stringResource(id), color = VelhaColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
        Text(stringResource(R.string.privacy_legal), color = VelhaColors.Faint, style = MaterialTheme.typography.bodySmall)
        PrivacyPolicyLink()
    }
}

/** Primeira abertura: sem aceitar, não chega ao menu (o voltar fecha o app). Sem anúncio aqui. */
@Composable
fun OnboardingScreen(vm: ProfileViewModel, consented: Boolean, onDone: () -> Unit) {
    ReportDrawn() // M15/P2: primeiro uso, TTFD no onboarding
    LaunchedEffect(consented) { if (consented) onDone() }
    var name by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<NameError?>(null) }
    val submit = { error = vm.accept(name) }

    Screen(stringResource(R.string.onboarding_title)) {
        Text(stringResource(R.string.onboarding_emoji), fontSize = 40.sp)
        Text(stringResource(R.string.onboarding_subtitle), color = VelhaColors.Muted, textAlign = TextAlign.Center)
        VelhaCard {
            NameField(
                value = name,
                onValueChange = { name = it; error = null },
                label = stringResource(R.string.nickname_label),
                error = error,
                placeholder = stringResource(R.string.nickname_placeholder),
                onImeAction = submit,
            )
            PrivacyNotice()
            PrimaryButton(stringResource(R.string.accept_and_play), submit, enabled = name.isNotBlank())
        }
    }
}

@Composable
fun ProfileScreen(vm: ProfileViewModel, rankingVm: RankingViewModel, nickname: String, onBack: () -> Unit) {
    val saved by vm.saved.collectAsStateWithLifecycle()
    val deleteState by vm.delete.collectAsStateWithLifecycle()
    val mine by rankingVm.mine.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { rankingVm.refreshMine() }
    var name by rememberSaveable(nickname) { mutableStateOf(nickname) }
    var error by rememberSaveable { mutableStateOf<NameError?>(null) }
    var confirmDelete by rememberSaveable { mutableStateOf(false) }
    val submit = { error = vm.save(name) }

    Screen(stringResource(R.string.profile_title), footer = { AdFooter() }) {
        VelhaCard {
            NameField(
                value = name,
                onValueChange = { name = it; error = null },
                label = stringResource(R.string.nickname_label),
                error = error,
                onImeAction = submit,
            )
            if (saved) {
                Text(
                    stringResource(R.string.saved),
                    color = VelhaColors.Win,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
            PrimaryButton(stringResource(R.string.save), submit, enabled = name.isNotBlank() && name.trim() != nickname)
        }
        VelhaCard { MyPositionContent(mine, rankingVm::refreshMine) }
        RemoveAdsCard()
        VelhaCard {
            PrivacyNotice()
            AdPrivacyOptions()
            SectionTitle(stringResource(R.string.profile_data_title))
            Text(stringResource(R.string.profile_data_body), color = VelhaColors.Muted, style = MaterialTheme.typography.bodySmall)
            if (deleteState == DeleteState.FAILED) ErrorBanner(stringResource(R.string.delete_error))
            if (deleteState == DeleteState.DELETING) {
                LoadingText(stringResource(R.string.deleting))
            } else {
                GhostButton(stringResource(R.string.delete_data), { confirmDelete = true })
            }
        }
        GhostButton(stringResource(R.string.back), onBack)
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_dialog_title)) },
            text = { Text(stringResource(R.string.delete_dialog_body)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = false
                    vm.deleteMyData()
                }) { Text(stringResource(R.string.delete_confirm), color = VelhaColors.Loss) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
            containerColor = VelhaColors.Card,
        )
    }
}

/** Card "Remover anúncios" do Perfil: status e caminho para a tela de compra. */
@Composable
private fun RemoveAdsCard() {
    val m = LocalMonetization.current ?: return
    val entitlement by m.entitlement.state.collectAsStateWithLifecycle()
    VelhaCard {
        SectionTitle(stringResource(R.string.remove_ads))
        Text(
            entitlementStatus(entitlement),
            color = if (entitlement == Entitlement.OWNED) VelhaColors.Win else VelhaColors.Muted,
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyMedium,
        )
        GhostButton(stringResource(R.string.remove_ads_see), m.openRemoveAds)
    }
}

/** Entrada exigida pelo UMP onde a lei pede (UE/Reino Unido/Suíça). Quem comprou não usa o UMP. */
@Composable
private fun AdPrivacyOptions() {
    val m = LocalMonetization.current ?: return
    val activity = LocalActivity.current
    val required by m.coordinator.privacyOptionsRequired.collectAsStateWithLifecycle()
    val entitlement by m.entitlement.state.collectAsStateWithLifecycle()
    if (!required || entitlement == Entitlement.OWNED || activity == null) return
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        GhostButton(stringResource(R.string.ad_privacy_options), { m.ads.showPrivacyOptions(activity) })
    }
}
