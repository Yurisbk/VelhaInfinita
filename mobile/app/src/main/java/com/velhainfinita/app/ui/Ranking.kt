package com.velhainfinita.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.velhainfinita.app.R
import com.velhainfinita.app.data.MyPosition
import com.velhainfinita.app.data.PlayerStore
import com.velhainfinita.app.data.RankedPlayer
import com.velhainfinita.app.data.RankingApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data object Failed : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
}

/** Top 10 e "Minha posição" (M6). Usado pelo Ranking, pela Ranqueada e pelo Perfil. */
class RankingViewModel(private val store: PlayerStore, private val api: RankingApi) : ViewModel() {
    private val _top = MutableStateFlow<Load<List<RankedPlayer>>>(Load.Loading)
    val top: StateFlow<Load<List<RankedPlayer>>> = _top.asStateFlow()

    private val _mine = MutableStateFlow<Load<MyPosition>>(Load.Loading)
    val mine: StateFlow<Load<MyPosition>> = _mine.asStateFlow()

    private var topJob: Job? = null
    private var mineJob: Job? = null

    fun refresh() {
        refreshTop()
        refreshMine()
    }

    // Recarregar mantém o dado anterior na tela; o "carregando" só aparece sem dado.
    fun refreshTop() {
        topJob?.cancel()
        if (_top.value !is Load.Ready) _top.value = Load.Loading
        topJob = viewModelScope.launch {
            _top.value = api.leaderboard().fold({ Load.Ready(it) }, { Load.Failed })
        }
    }

    fun refreshMine() {
        mineJob?.cancel()
        if (_mine.value !is Load.Ready) _mine.value = Load.Loading
        mineJob = viewModelScope.launch {
            _mine.value = api.myPosition(store.playerId()).fold({ Load.Ready(it) }, { Load.Failed })
        }
    }
}

@Composable
fun SectionTitle(text: String) {
    Text(text, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall, modifier = Modifier.semantics { heading() })
}

@Composable
fun MyPositionContent(state: Load<MyPosition>, onRetry: () -> Unit) {
    SectionTitle(stringResource(R.string.my_position))
    when (state) {
        Load.Loading -> LoadingText(stringResource(R.string.ranking_loading))
        Load.Failed -> {
            ErrorBanner(stringResource(R.string.my_position_error))
            GhostButton(stringResource(R.string.try_again), onRetry)
        }
        is Load.Ready -> state.value.stats?.let { StatsRow(it) } ?: MutedText(stringResource(R.string.not_ranked), color = VelhaColors.Muted)
    }
}

@Composable
fun TopTenContent(state: Load<List<RankedPlayer>>, highlightName: String?, onRetry: () -> Unit) {
    SectionTitle(stringResource(R.string.top10))
    when (state) {
        Load.Loading -> LoadingText(stringResource(R.string.ranking_loading))
        Load.Failed -> {
            ErrorBanner(stringResource(R.string.ranking_error))
            GhostButton(stringResource(R.string.try_again), onRetry)
        }
        is Load.Ready ->
            if (state.value.isEmpty()) MutedText(stringResource(R.string.ranking_empty), color = VelhaColors.Muted)
            else LeaderboardList(state.value, highlightName)
    }
}

/** Nome a destacar no Top 10: o do servidor se eu estiver ranqueado, senão o apelido (nomes não são únicos). */
fun highlightName(mine: Load<MyPosition>, nickname: String): String =
    (mine as? Load.Ready)?.value?.stats?.name ?: nickname

@Composable
fun RankingScreen(vm: RankingViewModel, nickname: String, onBack: () -> Unit) {
    val top by vm.top.collectAsStateWithLifecycle()
    val mine by vm.mine.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.refresh() }

    Screen(stringResource(R.string.ranking_title), footer = { AdFooter() }) {
        VelhaCard { MyPositionContent(mine, vm::refreshMine) }
        VelhaCard { TopTenContent(top, highlightName(mine, nickname), vm::refreshTop) }
        GhostButton(stringResource(R.string.back), onBack)
    }
}
