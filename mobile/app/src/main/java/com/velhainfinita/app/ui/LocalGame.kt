package com.velhainfinita.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.velhainfinita.app.R
import com.velhainfinita.app.game.GameState
import com.velhainfinita.app.game.applyMove
import com.velhainfinita.app.game.createInitialState
import com.velhainfinita.app.security.NameCheck
import com.velhainfinita.app.security.NameError
import com.velhainfinita.app.security.validateName
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

private const val KEY_NAMES = "names"
internal const val KEY_MOVES = "moves"

/** Partidas offline guardam só as jogadas; o estado é refeito com applyMove (sobrevive à morte do processo). */
internal fun replay(moves: IntArray?): GameState = moves?.fold(createInitialState(), ::applyMove) ?: createInitialState()

class LocalGameViewModel(
    private val handle: SavedStateHandle,
    /** Conta partidas terminadas para a frequência do intersticial. */
    private val onGameFinished: () -> Unit = {},
) : ViewModel() {
    data class Ui(val names: List<String>?, val game: GameState)

    private val moves = handle.get<IntArray>(KEY_MOVES)?.toMutableList() ?: mutableListOf()
    private val _ui = MutableStateFlow(Ui(handle.get<ArrayList<String>>(KEY_NAMES), replay(moves.toIntArray())))
    val ui: StateFlow<Ui> = _ui.asStateFlow()

    /** Valida os dois nomes (M7.1); só começa se ambos forem válidos. */
    fun start(player1: String, player2: String): Pair<NameError?, NameError?> {
        val c1 = validateName(player1)
        val c2 = validateName(player2)
        if (c1 is NameCheck.Valid && c2 is NameCheck.Valid) {
            val names = arrayListOf(c1.name, c2.name)
            handle[KEY_NAMES] = names
            _ui.update { it.copy(names = names) }
            reset()
            return null to null
        }
        return (c1 as? NameCheck.Invalid)?.reason to (c2 as? NameCheck.Invalid)?.reason
    }

    fun move(index: Int) {
        val game = _ui.value.game
        val next = applyMove(game, index)
        if (next === game) return
        moves += index
        handle[KEY_MOVES] = moves.toIntArray()
        _ui.update { it.copy(game = next) }
        if (next.winner != null) onGameFinished()
    }

    fun reset() {
        moves.clear()
        handle[KEY_MOVES] = IntArray(0)
        _ui.update { it.copy(game = createInitialState()) }
    }

    fun changePlayers() {
        handle[KEY_NAMES] = null
        _ui.update { it.copy(names = null) }
        reset()
    }
}

@Composable
fun LocalGameScreen(vm: LocalGameViewModel, nickname: String, onBack: () -> Unit) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val names = ui.names
    if (names == null) {
        LocalSetup(vm, nickname, onBack)
        return
    }
    BackHandler { vm.changePlayers() }
    val afterResult = rememberAfterResult(ui.game.winner != null)

    Screen(stringResource(R.string.local_versus, names[0], names[1])) {
        VelhaCard {
            GameStatusView(
                ui.game,
                labelX = stringResource(R.string.label_with_symbol, names[0], "X"),
                labelO = stringResource(R.string.label_with_symbol, names[1], "O"),
            )
            BoardView(ui.game, enabled = true, onMove = vm::move)
            if (ui.game.winner != null) PrimaryButton(stringResource(R.string.play_again), { afterResult(); vm.reset() })
            else GhostButton(stringResource(R.string.restart), vm::reset)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GhostButton(stringResource(R.string.local_change_players), vm::changePlayers, Modifier.weight(1f))
                GhostButton(stringResource(R.string.menu), { afterResult(); onBack() }, Modifier.weight(1f))
            }
        }
        MutedText(stringResource(R.string.local_hint))
    }
}

@Composable
private fun LocalSetup(vm: LocalGameViewModel, nickname: String, onBack: () -> Unit) {
    val defaultP2 = stringResource(R.string.local_player2_default)
    var p1 by rememberSaveable { mutableStateOf(nickname) }
    var p2 by rememberSaveable { mutableStateOf(defaultP2) }
    var e1 by rememberSaveable { mutableStateOf<NameError?>(null) }
    var e2 by rememberSaveable { mutableStateOf<NameError?>(null) }
    val submit = { vm.start(p1, p2).let { (a, b) -> e1 = a; e2 = b } }

    Screen(stringResource(R.string.local_title)) {
        VelhaCard {
            NameField(p1, { p1 = it; e1 = null }, stringResource(R.string.local_player1_label), e1, imeAction = ImeAction.Next)
            NameField(p2, { p2 = it; e2 = null }, stringResource(R.string.local_player2_label), e2, onImeAction = submit)
            PrimaryButton(stringResource(R.string.local_play), submit)
            GhostButton(stringResource(R.string.back), onBack)
        }
    }
}
