package com.velhainfinita.app.ui

import androidx.annotation.StringRes
import android.content.ClipData
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.velhainfinita.app.AppContainer
import com.velhainfinita.app.R
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.game.Difficulty
import com.velhainfinita.app.online.ConnectionStatus
import com.velhainfinita.app.online.MatchController
import com.velhainfinita.app.online.MatchError
import com.velhainfinita.app.online.MatchPhase
import com.velhainfinita.app.online.MatchState
import com.velhainfinita.app.online.OpponentLeft
import com.velhainfinita.app.online.QueueKind
import com.velhainfinita.app.online.RematchState
import com.velhainfinita.app.security.FALLBACK_NAME
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

enum class OnlineMode { FRIEND, QUICK, RANKED }

/**
 * Uma conexão de socket por tela online, no escopo do ViewModel: sobrevive a rotação e troca de tema;
 * sair da tela fecha o socket (no servidor, quem cai no meio da partida perde por abandono).
 */
class OnlineViewModel(container: AppContainer) : ViewModel() {
    private val store = container.playerStore
    val match = MatchController(container.newMatchTransport(), viewModelScope)
    val state: StateFlow<MatchState> = match.state

    /** Apelido já validado no onboarding/Perfil. */
    val nickname: StateFlow<String> = store.profile.map { it.name.ifEmpty { FALLBACK_NAME } }
        .stateIn(viewModelScope, SharingStarted.Eagerly, FALLBACK_NAME)

    init {
        match.start()
    }

    fun createRoom(symbol: Player) = match.createRoom(nickname.value, symbol)

    fun joinRoom(code: String): Boolean = match.joinRoom(code, nickname.value)

    fun search(mode: OnlineMode, symbol: Player) {
        if (mode == OnlineMode.RANKED) {
            viewModelScope.launch { match.search(QueueKind.RANKED, nickname.value, symbol, store.playerId()) }
        } else {
            match.search(QueueKind.QUICK, nickname.value, symbol)
        }
    }

    override fun onCleared() {
        match.dispose()
    }
}

@Composable
private fun MatchError.message(): String = when (this) {
    is MatchError.Server -> message
    MatchError.ConnectionLost -> stringResource(R.string.error_connection_lost)
    MatchError.QueueTimeout -> stringResource(R.string.error_queue_timeout)
}

@Composable
fun OnlineScreen(mode: OnlineMode, vm: OnlineViewModel, rankingVm: RankingViewModel?, onExit: () -> Unit) {
    val s by vm.state.collectAsStateWithLifecycle()
    val nickname by vm.nickname.collectAsStateWithLifecycle()
    var confirmLeave by rememberSaveable { mutableStateOf(false) }
    val ranked = mode == OnlineMode.RANKED

    // Decisão 11: segundo plano mantém o socket por até 60 s.
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { vm.match.onBackground() }
    LifecycleEventEffect(Lifecycle.Event.ON_START) { vm.match.onForeground() }

    BackHandler {
        when (s.phase) {
            MatchPhase.PLAYING -> confirmLeave = true
            MatchPhase.SEARCHING -> vm.match.cancelSearch()
            MatchPhase.WAITING, MatchPhase.ENDED -> vm.match.leave()
            MatchPhase.IDLE -> onExit()
        }
    }

    val title = stringResource(
        when (mode) {
            OnlineMode.FRIEND -> R.string.friend_title
            OnlineMode.QUICK -> R.string.quick_title
            OnlineMode.RANKED -> R.string.ranked_title
        },
    )
    // Sem perfil ou com classificação pendente: a busca avisa que a CPU entra depois de 15 s.
    val mine = rankingVm?.mine?.collectAsStateWithLifecycle()?.value
    val inPlacement = ranked && ((mine as? Load.Ready)?.value?.stats?.let { it.placement != null } ?: true)
    // Banner só no lobby antes da partida (decisão 3); nunca na busca, na sala ou no tabuleiro.
    val lobby = s.connection == ConnectionStatus.CONNECTED && s.phase == MatchPhase.IDLE
    Screen(title, footer = if (lobby) ({ AdFooter() }) else null) {
        ErrorBanner(s.error?.message())
        if (s.connection != ConnectionStatus.CONNECTED) {
            ConnectionCard(s.connection, vm.match::retry, onExit)
        } else {
            when (s.phase) {
                MatchPhase.IDLE ->
                    if (mode == OnlineMode.FRIEND) FriendLobby(vm, nickname, onExit)
                    else SearchLobby(mode, vm, nickname, rankingVm, onExit)
                MatchPhase.SEARCHING -> SearchingCard(ranked, s.queuePosition, vm.match::cancelSearch, botHint = inPlacement)
                MatchPhase.WAITING -> WaitingRoom(s.roomCode, vm.match::leave)
                MatchPhase.PLAYING, MatchPhase.ENDED -> MatchCard(s, nickname, ranked, vm, onGiveUp = { confirmLeave = true })
            }
        }
    }

    // A partida pode acabar com o diálogo aberto: ele some e não volta sozinho na revanche.
    LaunchedEffect(s.phase) { if (s.phase != MatchPhase.PLAYING) confirmLeave = false }
    if (confirmLeave && s.phase == MatchPhase.PLAYING) {
        ConfirmLeaveDialog(
            ranked = ranked,
            onConfirm = {
                confirmLeave = false
                vm.match.leave()
            },
            onDismiss = { confirmLeave = false },
        )
    }
}

/** Cold start: "Conectando…" e, depois de 5 s, o aviso do servidor acordando (decisão 10). */
@Composable
private fun ConnectionCard(status: ConnectionStatus, onRetry: () -> Unit, onBack: () -> Unit) {
    VelhaCard {
        CircularProgressIndicator(Modifier.size(40.dp), color = VelhaColors.Primary)
        Text(
            stringResource(if (status == ConnectionStatus.WAKING) R.string.server_waking else R.string.connecting),
            textAlign = TextAlign.Center,
            color = VelhaColors.Muted,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        PrimaryButton(stringResource(R.string.try_again), onRetry)
        GhostButton(stringResource(R.string.back), onBack)
    }
}

/** Rev. 3: no Android 15+ o sistema corta a rede do app em segundo plano, então sair do app vira abandono. */
@Composable
private fun LeaveAppWarning() {
    MutedText(stringResource(R.string.leave_app_warning), color = VelhaColors.Fading)
}

@Composable
private fun PlayingAs(nickname: String) {
    Text(stringResource(R.string.playing_as, nickname), color = VelhaColors.Muted, style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun FriendLobby(vm: OnlineViewModel, nickname: String, onBack: () -> Unit) {
    var symbol by rememberSaveable { mutableStateOf(Player.X) }
    var code by rememberSaveable { mutableStateOf("") }
    var codeInvalid by rememberSaveable { mutableStateOf(false) }
    val join = { codeInvalid = !vm.joinRoom(code) }

    VelhaCard {
        PlayingAs(nickname)
        SymbolPicker(symbol, { symbol = it }, stringResource(R.string.friend_symbol_hint))
        PrimaryButton(stringResource(R.string.create_room), { vm.createRoom(symbol) })
        MutedText(stringResource(R.string.or))
        OutlinedTextField(
            value = code,
            // Mesmo filtro da web; a validação real (sem I, O, 0, 1) acontece ao entrar.
            onValueChange = { input ->
                code = input.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }.take(4)
                codeInvalid = false
            },
            label = { Text(stringResource(R.string.room_code_label)) },
            placeholder = { Text(stringResource(R.string.room_code_placeholder)) },
            singleLine = true,
            isError = codeInvalid,
            supportingText = if (codeInvalid) {
                { Text(stringResource(R.string.room_code_invalid)) }
            } else {
                null
            },
            textStyle = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, letterSpacing = 6.sp),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { if (code.length == 4) join() }),
            modifier = Modifier.fillMaxWidth(),
        )
        PrimaryButton(stringResource(R.string.join_room), join, enabled = code.length == 4, color = VelhaColors.Secondary)
        LeaveAppWarning()
        GhostButton(stringResource(R.string.back), onBack)
    }
}

@Composable
private fun SearchLobby(mode: OnlineMode, vm: OnlineViewModel, nickname: String, rankingVm: RankingViewModel?, onBack: () -> Unit) {
    var symbol by rememberSaveable { mutableStateOf(Player.X) }
    val ranked = mode == OnlineMode.RANKED
    if (ranked && rankingVm != null) {
        val mine by rankingVm.mine.collectAsStateWithLifecycle()
        // Atualiza ELO e Top 10 sempre que volta ao início (por exemplo, depois de uma partida).
        LaunchedEffect(Unit) { rankingVm.refresh() }
        VelhaCard { MyPositionContent(mine, rankingVm::refreshMine) }
    }
    VelhaCard {
        PlayingAs(nickname)
        SymbolPicker(symbol, { symbol = it }, stringResource(R.string.symbol_preference_hint))
        PrimaryButton(
            stringResource(if (ranked) R.string.search_ranked else R.string.search_opponent),
            { vm.search(mode, symbol) },
            color = if (ranked) VelhaColors.ModeRanked else VelhaColors.Primary,
        )
        LeaveAppWarning()
        GhostButton(stringResource(R.string.back), onBack)
    }
    if (ranked && rankingVm != null) {
        val top by rankingVm.top.collectAsStateWithLifecycle()
        val mine by rankingVm.mine.collectAsStateWithLifecycle()
        VelhaCard {
            TopTenContent(top, highlightName(mine, nickname), rankingVm::refreshTop)
            MutedText(stringResource(R.string.ranked_hint))
        }
    } else {
        MutedText(stringResource(R.string.quick_hint))
    }
}

@Composable
private fun SearchingCard(ranked: Boolean, position: Int, onCancel: () -> Unit, botHint: Boolean = false) {
    VelhaCard {
        CircularProgressIndicator(Modifier.size(56.dp), color = if (ranked) VelhaColors.Elo else VelhaColors.Primary)
        Text(
            stringResource(if (ranked) R.string.searching_ranked else R.string.searching_opponent),
            fontWeight = FontWeight.Bold,
            style = MaterialTheme.typography.titleMedium,
            textAlign = TextAlign.Center,
        )
        MutedText(stringResource(R.string.queue_position, position), color = VelhaColors.Muted)
        MutedText(stringResource(if (botHint) R.string.queue_bot_hint else R.string.queue_expires))
        LeaveAppWarning()
        GhostButton(stringResource(R.string.cancel), onCancel)
    }
}

@Composable
private fun WaitingRoom(code: String, onCancel: () -> Unit) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    var copied by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(1_500)
            copied = false
        }
    }
    val label = stringResource(R.string.room_code_label)
    VelhaCard {
        Text(stringResource(R.string.waiting_opponent), color = VelhaColors.Muted)
        Box(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(VelhaColors.Primary.copy(alpha = 0.2f)).padding(vertical = 20.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(code, fontSize = 44.sp, fontWeight = FontWeight.Black, letterSpacing = 8.sp, color = Color(0xFFA5B4FC))
        }
        PrimaryButton(stringResource(if (copied) R.string.copied else R.string.copy_code), {
            scope.launch {
                clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(label, code)))
                copied = true
            }
        })
        MutedText(stringResource(R.string.share_code_hint))
        LeaveAppWarning()
        GhostButton(stringResource(R.string.cancel), onCancel)
    }
}

@Composable
private fun MatchCard(s: MatchState, nickname: String, ranked: Boolean, vm: OnlineViewModel, onGiveUp: () -> Unit) {
    val me = s.mySymbol ?: return
    val opponent = s.opponentBot?.let { stringResource(R.string.bot_name, stringResource(it.labelRes())) }
        ?: s.opponentName.ifEmpty { FALLBACK_NAME }
    val myLabel = stringResource(R.string.label_with_symbol, nickname, me.name)
    val opponentLabel = stringResource(R.string.label_with_symbol, opponent, me.other.name)
    val accent = if (ranked) VelhaColors.Elo else VelhaColors.Primary

    VelhaCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(
                stringResource(if (s.isMyTurn) R.string.you_are_your_turn else R.string.you_are, me.name),
                color = if (s.isMyTurn) accent else VelhaColors.Faint,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(if (s.isMyTurn) accent.copy(alpha = 0.2f) else VelhaColors.Subtle)
                    .padding(horizontal = 12.dp, vertical = 4.dp),
            )
            Text(
                stringResource(R.string.vs_opponent, opponent),
                color = VelhaColors.Muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
        s.placement?.let { p ->
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(VelhaColors.Elo.copy(alpha = 0.15f)).padding(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(R.string.placement_game, p.game, p.total), color = VelhaColors.Elo, fontWeight = FontWeight.SemiBold)
                if (s.opponentBot != null) MutedText(stringResource(R.string.vs_bot_notice), color = VelhaColors.Muted)
            }
        }
        GameStatusView(
            s.game,
            labelX = if (me == Player.X) myLabel else opponentLabel,
            labelO = if (me == Player.O) myLabel else opponentLabel,
        )
        BoardView(s.game, enabled = s.isMyTurn, onMove = vm.match::move)

        if (s.phase == MatchPhase.ENDED) EndedSection(s, vm)

        if (s.phase == MatchPhase.ENDED) GhostButton(stringResource(R.string.back), vm.match::leave)
        else GhostButton(stringResource(R.string.give_up), onGiveUp)
    }
}

@Composable
private fun EndedSection(s: MatchState, vm: OnlineViewModel) {
    when (s.opponentLeft) {
        OpponentLeft.ABANDONED -> Text(stringResource(R.string.opponent_abandoned), color = VelhaColors.Muted, textAlign = TextAlign.Center)
        OpponentLeft.LEFT -> Text(stringResource(R.string.opponent_left), color = VelhaColors.Muted, textAlign = TextAlign.Center)
        null -> Unit
    }
    s.eloChange?.let { elo ->
        Text(
            stringResource(R.string.elo_change, elo.newElo, if (elo.delta >= 0) "+${elo.delta}" else "${elo.delta}"),
            color = if (elo.delta >= 0) VelhaColors.Win else VelhaColors.Loss,
            fontWeight = FontWeight.Bold,
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        elo.placement?.let { p ->
            Text(
                if (p.played >= p.total) stringResource(R.string.placement_done)
                else stringResource(R.string.placement_progress, p.played, p.total),
                color = VelhaColors.Elo,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
            )
        }
    }
    // Sem revanche contra a CPU: a próxima partida de classificação volta para a fila, onde pode haver alguém.
    if (s.opponentLeft != null || s.opponentBot != null) return
    when (s.rematch) {
        RematchState.IDLE -> PrimaryButton(stringResource(R.string.rematch), vm.match::requestRematch)
        RematchState.WAITING -> MutedText(stringResource(R.string.rematch_waiting), Modifier.height(48.dp), VelhaColors.Muted)
        RematchState.OPPONENT_WANTS -> {
            Text(stringResource(R.string.rematch_opponent_wants), color = VelhaColors.Elo, fontWeight = FontWeight.SemiBold)
            PrimaryButton(stringResource(R.string.rematch_accept), vm.match::requestRematch)
        }
    }
    MutedText(stringResource(R.string.rematch_hint))
}

@StringRes
private fun Difficulty.labelRes(): Int = when (this) {
    Difficulty.EASY -> R.string.difficulty_easy
    Difficulty.MEDIUM -> R.string.difficulty_medium
    Difficulty.HARD -> R.string.difficulty_hard
    Difficulty.INSANE -> R.string.difficulty_insane
}
