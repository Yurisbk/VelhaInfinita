package com.velhainfinita.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.velhainfinita.app.R
import com.velhainfinita.app.data.MyStats
import com.velhainfinita.app.data.RankedPlayer
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.security.NameError
import kotlinx.coroutines.delay

private val CardShape = RoundedCornerShape(16.dp)
private val ButtonShape = RoundedCornerShape(12.dp)

/**
 * Tela rolável com o título, respeitando as barras do sistema (edge-to-edge) e o teclado.
 * [footer] fica fixo no rodapé, fora da rolagem (banner de anúncio nas telas permitidas).
 */
@Composable
fun Screen(title: String, footer: (@Composable () -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .background(VelhaColors.Background)
            .safeDrawingPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            Modifier
                .weight(1f)
                .widthIn(max = 480.dp)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                title,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Black,
                textAlign = TextAlign.Center,
                modifier = Modifier.semantics { heading() },
            )
            content()
        }
        footer?.invoke()
    }
}

@Composable
fun VelhaCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(CardShape)
            .background(VelhaColors.Card)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        content = content,
    )
}

@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, color: Color = VelhaColors.Primary) {
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = ButtonShape,
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = Color.White),
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
    ) {
        Text(text, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
    }
}

@Composable
fun GhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    OutlinedButton(
        onClick = onClick,
        shape = ButtonShape,
        border = BorderStroke(1.dp, VelhaColors.Line),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
        modifier = modifier.fillMaxWidth().heightIn(min = 48.dp),
    ) {
        Text(text, textAlign = TextAlign.Center)
    }
}

@Composable
fun MutedText(text: String, modifier: Modifier = Modifier, color: Color = VelhaColors.Faint) {
    Text(text, color = color, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center, modifier = modifier)
}

/** Mensagem de erro anunciada pelo leitor de tela. */
@Composable
fun ErrorBanner(message: String?) {
    if (message == null) return
    Text(
        message,
        color = Color(0xFFFCA5A5),
        textAlign = TextAlign.Center,
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier
            .fillMaxWidth()
            .clip(ButtonShape)
            .background(Color(0x33EF4444))
            .border(1.dp, Color(0x80EF4444), ButtonShape)
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
fun NameError.message(): String = stringResource(
    when (this) {
        NameError.EMPTY -> R.string.name_error_empty
        NameError.TOO_LONG -> R.string.name_error_too_long
        NameError.INVALID_CHAR -> R.string.name_error_invalid_char
    },
)

// Corta colagens enormes já na digitação; a regra de verdade é validateName (M7.1).
private const val INPUT_MAX = 40

@Composable
fun NameField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    error: NameError?,
    placeholder: String? = null,
    imeAction: ImeAction = ImeAction.Done,
    onImeAction: () -> Unit = {},
) {
    OutlinedTextField(
        value = value,
        onValueChange = { if (it.length <= INPUT_MAX) onValueChange(it) },
        label = { Text(label) },
        placeholder = placeholder?.let { { Text(it) } },
        singleLine = true,
        isError = error != null,
        supportingText = { Text(error?.message() ?: stringResource(R.string.name_hint_rules)) },
        keyboardOptions = KeyboardOptions(imeAction = imeAction),
        keyboardActions = KeyboardActions(onDone = { onImeAction() }),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** Escolha de X ou O, com semântica de grupo de rádio. */
@Composable
fun SymbolPicker(selected: Player, onSelect: (Player) -> Unit, hint: String) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(stringResource(R.string.play_as), color = VelhaColors.Muted, style = MaterialTheme.typography.bodyMedium)
        Row(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            for (symbol in Player.entries) {
                val isSelected = symbol == selected
                val description = stringResource(R.string.symbol_option_cd, symbol.name)
                Box(
                    Modifier
                        .weight(1f)
                        .heightIn(min = 56.dp)
                        .clip(ButtonShape)
                        .background(if (isSelected) symbol.color().copy(alpha = 0.2f) else VelhaColors.Subtle)
                        .border(2.dp, if (isSelected) symbol.color() else VelhaColors.Line, ButtonShape)
                        .selectable(selected = isSelected, role = Role.RadioButton, onClick = { onSelect(symbol) })
                        .semantics { contentDescription = description },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        symbol.name,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = if (isSelected) symbol.color() else VelhaColors.Faint,
                    )
                }
            }
        }
        MutedText(hint)
    }
}

/** Indicador com aviso de cold start depois de 5 s (decisão 10). */
@Composable
fun LoadingText(text: String) {
    var slow by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay(5_000)
        slow = true
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CircularProgressIndicator(Modifier.size(32.dp), color = VelhaColors.Elo)
        MutedText(text)
        if (slow) MutedText(stringResource(R.string.server_waking), color = VelhaColors.Muted)
    }
}

@Composable
fun StatsRow(stats: MyStats?) {
    val none = stringResource(R.string.stat_none)
    val elo = stats?.elo?.toString() ?: none
    val placement = stats?.placement
    val rank = stats?.rank?.let { stringResource(R.string.stat_rank_value, it) } ?: none
    val description = if (placement != null) {
        stringResource(R.string.stats_placement_cd, elo, placement.played, placement.total, stats.wins, stats.losses)
    } else {
        stringResource(R.string.stats_cd, elo, rank, stats?.wins ?: 0, stats?.losses ?: 0)
    }
    Row(
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = description },
        horizontalArrangement = Arrangement.SpaceAround,
    ) {
        Stat(elo, stringResource(R.string.stat_elo), VelhaColors.Elo)
        if (placement != null) {
            Stat(stringResource(R.string.stat_placement_value, placement.played, placement.total), stringResource(R.string.stat_placement), Color.White)
        } else {
            Stat(rank, stringResource(R.string.stat_position), Color.White)
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row {
                Text("${stats?.wins ?: 0}", color = VelhaColors.Win, fontSize = 22.sp, fontWeight = FontWeight.Black)
                Text(" / ", color = VelhaColors.Faint, fontSize = 22.sp)
                Text("${stats?.losses ?: 0}", color = VelhaColors.Loss, fontSize = 22.sp, fontWeight = FontWeight.Black)
            }
            Text(stringResource(R.string.stat_wins_losses), color = VelhaColors.Faint, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun Stat(value: String, label: String, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, color = color, fontSize = 22.sp, fontWeight = FontWeight.Black)
        Text(label, color = VelhaColors.Faint, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun LeaderboardList(players: List<RankedPlayer>, highlightName: String?) {
    val medals = listOf(stringResource(R.string.medal_1), stringResource(R.string.medal_2), stringResource(R.string.medal_3))
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        players.forEachIndexed { i, p ->
            val description = stringResource(R.string.ranking_row_cd, i + 1, p.name, p.elo, p.wins, p.losses)
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (p.name == highlightName) Color(0x26EAB308) else VelhaColors.Subtle)
                    .heightIn(min = 48.dp)
                    .padding(horizontal = 12.dp, vertical = 8.dp)
                    .clearAndSetSemantics { contentDescription = description },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(medals.getOrElse(i) { "${i + 1}" }, modifier = Modifier.widthIn(min = 24.dp), textAlign = TextAlign.Center)
                Text(p.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(stringResource(R.string.ranking_wins_losses, p.wins, p.losses), color = VelhaColors.Faint, style = MaterialTheme.typography.bodySmall)
                Text("${p.elo}", color = VelhaColors.Elo, fontWeight = FontWeight.Black, textAlign = TextAlign.End, modifier = Modifier.widthIn(min = 44.dp))
            }
        }
    }
}

@Composable
fun ConfirmLeaveDialog(ranked: Boolean, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.leave_dialog_title)) },
        text = { Text(stringResource(if (ranked) R.string.leave_dialog_ranked else R.string.leave_dialog_casual)) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(stringResource(R.string.leave_confirm), color = VelhaColors.Loss) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.leave_stay)) } },
        containerColor = VelhaColors.Card,
    )
}
