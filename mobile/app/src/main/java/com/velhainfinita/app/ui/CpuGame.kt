package com.velhainfinita.app.ui

import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.velhainfinita.app.AppLog
import com.velhainfinita.app.R
import com.velhainfinita.app.game.Difficulty
import com.velhainfinita.app.game.GameState
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.game.applyMove
import com.velhainfinita.app.game.chooseMove
import com.velhainfinita.app.game.createInitialState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val KEY_SYMBOL = "symbol"
private const val KEY_DIFFICULTY = "difficulty"
private const val CPU_DELAY_MS = 400L

class CpuGameViewModel(
    private val handle: SavedStateHandle,
    /** Conta partidas terminadas para a frequência do intersticial. */
    private val onGameFinished: () -> Unit = {},
) : ViewModel() {
    /** [symbol] null = escolhendo símbolo; [difficulty] null = escolhendo dificuldade. */
    data class Ui(val symbol: Player?, val difficulty: Difficulty?, val game: GameState) {
        val cpuTurn: Boolean get() = symbol != null && difficulty != null && game.winner == null && game.currentPlayer != symbol
    }

    private val moves = handle.get<IntArray>(KEY_MOVES)?.toMutableList() ?: mutableListOf()
    private val _ui = MutableStateFlow(
        Ui(
            symbol = handle.get<String>(KEY_SYMBOL)?.let(Player::valueOf),
            difficulty = handle.get<String>(KEY_DIFFICULTY)?.let(Difficulty::valueOf),
            game = replay(moves.toIntArray()),
        ),
    )
    val ui: StateFlow<Ui> = _ui.asStateFlow()
    private var cpuJob: Job? = null

    init {
        playCpuIfNeeded()
    }

    fun chooseSymbol(symbol: Player?) {
        handle[KEY_SYMBOL] = symbol?.name
        _ui.update { it.copy(symbol = symbol) }
        chooseDifficulty(null)
    }

    fun chooseDifficulty(difficulty: Difficulty?) {
        handle[KEY_DIFFICULTY] = difficulty?.name
        _ui.update { it.copy(difficulty = difficulty) }
        reset()
    }

    fun reset() {
        cpuJob?.cancel()
        moves.clear()
        handle[KEY_MOVES] = IntArray(0)
        _ui.update { it.copy(game = createInitialState()) }
        playCpuIfNeeded()
    }

    fun move(index: Int) {
        if (_ui.value.cpuTurn || _ui.value.symbol == null) return
        apply(index)
        playCpuIfNeeded()
    }

    private fun apply(index: Int) {
        val game = _ui.value.game
        val next = applyMove(game, index)
        if (next === game) return
        moves += index
        handle[KEY_MOVES] = moves.toIntArray()
        _ui.update { it.copy(game = next) }
        if (next.winner != null) onGameFinished()
    }

    /** CPU joga com um pequeno atraso; o minimax roda fora da main thread. */
    private fun playCpuIfNeeded() {
        val ui = _ui.value
        if (!ui.cpuTurn) return
        val difficulty = ui.difficulty ?: return
        cpuJob?.cancel()
        cpuJob = viewModelScope.launch {
            delay(CPU_DELAY_MS)
            val started = SystemClock.elapsedRealtime()
            val choice = withContext(Dispatchers.Default) { chooseMove(ui.game, difficulty) }
            // M15/P6: tempo da IA (só debug: o R8 remove AppLog.d do release).
            AppLog.d("CPU ${difficulty.name}: ${SystemClock.elapsedRealtime() - started} ms")
            if (_ui.value.game == ui.game) apply(choice)
        }
    }
}

@Composable
fun CpuGameScreen(vm: CpuGameViewModel, nickname: String, onBack: () -> Unit) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val symbol = ui.symbol
    val difficulty = ui.difficulty
    when {
        symbol == null -> CpuSymbolStep(vm, onBack)
        difficulty == null -> CpuDifficultyStep(vm)
        else -> CpuGameStep(vm, ui, symbol, difficulty, nickname, onBack)
    }
}

@Composable
private fun CpuSymbolStep(vm: CpuGameViewModel, onBack: () -> Unit) {
    var symbol by rememberSaveable { mutableStateOf(Player.X) }
    Screen(stringResource(R.string.cpu_title)) {
        VelhaCard {
            SymbolPicker(symbol, { symbol = it }, stringResource(if (symbol == Player.X) R.string.cpu_hint_x else R.string.cpu_hint_o))
            PrimaryButton(stringResource(R.string.continue_label), { vm.chooseSymbol(symbol) })
            GhostButton(stringResource(R.string.back), onBack)
        }
    }
}

private val DIFFICULTIES = listOf(
    Triple(Difficulty.EASY, R.string.difficulty_easy, Color(0xFF16A34A)),
    Triple(Difficulty.MEDIUM, R.string.difficulty_medium, Color(0xFFCA8A04)),
    Triple(Difficulty.HARD, R.string.difficulty_hard, Color(0xFFDC2626)),
    Triple(Difficulty.INSANE, R.string.difficulty_insane, Color(0xFF6B21A8)),
)

private fun difficultyLabel(difficulty: Difficulty): Int = DIFFICULTIES.first { it.first == difficulty }.second

@Composable
private fun CpuDifficultyStep(vm: CpuGameViewModel) {
    BackHandler { vm.chooseSymbol(null) }
    Screen(stringResource(R.string.cpu_title)) {
        VelhaCard {
            Text(stringResource(R.string.choose_difficulty), color = VelhaColors.Muted)
            for ((difficulty, label, color) in DIFFICULTIES) {
                PrimaryButton(stringResource(label), { vm.chooseDifficulty(difficulty) }, color = color)
            }
            GhostButton(stringResource(R.string.back), { vm.chooseSymbol(null) })
        }
    }
}

@Composable
private fun CpuGameStep(vm: CpuGameViewModel, ui: CpuGameViewModel.Ui, human: Player, difficulty: Difficulty, nickname: String, onBack: () -> Unit) {
    BackHandler { vm.chooseDifficulty(null) }
    val afterResult = rememberAfterResult(ui.game.winner != null)
    val humanLabel = stringResource(R.string.label_with_symbol, nickname, human.name)
    val cpuLabel = stringResource(R.string.label_with_symbol, stringResource(R.string.cpu_name), human.other.name)

    Screen(stringResource(R.string.cpu_title)) {
        Text(
            stringResource(difficultyLabel(difficulty)),
            color = VelhaColors.Muted,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.clip(RoundedCornerShape(50)).background(VelhaColors.Line).padding(horizontal = 12.dp, vertical = 4.dp),
        )
        VelhaCard {
            GameStatusView(
                ui.game,
                labelX = if (human == Player.X) humanLabel else cpuLabel,
                labelO = if (human == Player.O) humanLabel else cpuLabel,
            )
            BoardView(ui.game, enabled = !ui.cpuTurn, onMove = vm::move)
            if (ui.game.winner != null) PrimaryButton(stringResource(R.string.play_again), { afterResult(); vm.reset() })
            else GhostButton(stringResource(R.string.restart), vm::reset)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GhostButton(stringResource(R.string.cpu_change_difficulty), { vm.chooseDifficulty(null) }, Modifier.weight(1f))
                GhostButton(stringResource(R.string.cpu_change_symbol), { vm.chooseSymbol(null) }, Modifier.weight(1f))
            }
            GhostButton(stringResource(R.string.menu), { afterResult(); onBack() })
        }
    }
}
