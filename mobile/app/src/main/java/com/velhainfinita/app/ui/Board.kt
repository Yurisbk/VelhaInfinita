package com.velhainfinita.app.ui

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.velhainfinita.app.R
import com.velhainfinita.app.game.GameState
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.game.getWinningLine

private val CellShape = RoundedCornerShape(16.dp)
private val FadingDash = PathEffect.dashPathEffect(floatArrayOf(14f, 10f))

/** Tabuleiro 3x3 com destaque da peça que vai sumir (laranja, tracejada) e da linha vencedora (amarelo). */
@Composable
fun BoardView(game: GameState, enabled: Boolean, onMove: (Int) -> Unit) {
    val winning = game.winner?.let { getWinningLine(game.board, it) }.orEmpty()
    Column(
        Modifier.widthIn(max = 360.dp).fillMaxWidth().aspectRatio(1f),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (row in 0..2) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (col in 0..2) {
                    val i = row * 3 + col
                    CellView(
                        index = i,
                        value = game.board[i],
                        fading = game.fadingCell == i && game.board[i] != null,
                        winning = i in winning,
                        enabled = enabled && game.winner == null && game.board[i] == null,
                        onClick = { onMove(i) },
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                    )
                }
            }
        }
    }
}

@Composable
private fun CellView(index: Int, value: Player?, fading: Boolean, winning: Boolean, enabled: Boolean, onClick: () -> Unit, modifier: Modifier) {
    val pieceColor = value?.color() ?: Color.Transparent
    val borderColor = when {
        winning -> VelhaColors.Elo
        fading -> VelhaColors.Fading
        value != null -> pieceColor.copy(alpha = 0.45f)
        else -> VelhaColors.Line
    }
    val background = when {
        winning -> VelhaColors.Elo.copy(alpha = 0.12f)
        fading -> VelhaColors.Fading.copy(alpha = 0.10f)
        value != null -> pieceColor.copy(alpha = 0.07f)
        else -> Color.Transparent
    }
    val description = when {
        value == null -> stringResource(R.string.cell_empty_cd, index + 1)
        winning -> stringResource(R.string.cell_winning_cd, index + 1, value.name)
        fading -> stringResource(R.string.cell_fading_cd, index + 1, value.name)
        else -> stringResource(R.string.cell_piece_cd, index + 1, value.name)
    }
    Box(
        modifier
            .heightIn(min = 48.dp)
            .clip(CellShape)
            .background(background)
            .drawBehind {
                drawRoundRect(
                    color = borderColor,
                    cornerRadius = CornerRadius(16.dp.toPx()),
                    style = Stroke(
                        width = 2.dp.toPx(),
                        pathEffect = if (fading && !winning) FadingDash else null,
                    ),
                )
            }
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) {
        if (value != null) {
            if (fading) FadingPiece(value.name) else PieceText(value.name, pieceColor)
        }
        if (fading) {
            Text(
                stringResource(R.string.fading_badge),
                color = VelhaColors.Fading,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.BottomEnd).padding(end = 6.dp, bottom = 4.dp).clearAndSetSemantics {},
            )
        }
    }
}

@Composable
private fun PieceText(text: String, color: Color, modifier: Modifier = Modifier) {
    Text(text, color = color, fontSize = 40.sp, fontWeight = FontWeight.Black, modifier = modifier.clearAndSetSemantics {})
}

/**
 * P5: a animação só existe na casa que vai sumir (antes rodava nas 9, sempre) e o alpha muda na camada de desenho,
 * sem recompor a casa a cada frame.
 */
@Composable
private fun FadingPiece(text: String) {
    val pulse = rememberInfiniteTransition(label = "fading").animateFloat(
        initialValue = 1f,
        targetValue = 0.45f,
        animationSpec = infiniteRepeatable(tween(700), RepeatMode.Reverse),
        label = "fadingAlpha",
    )
    PieceText(text, VelhaColors.Fading, Modifier.graphicsLayer { alpha = pulse.value })
}

/** "Vez de …" / "… venceu!" e o aviso da peça que some (linha de altura fixa para o tabuleiro não pular). */
@Composable
fun GameStatusView(game: GameState, labelX: String, labelO: String) {
    val label = { p: Player -> if (p == Player.X) labelX else labelO }
    val message = game.winner?.let { stringResource(R.string.winner, label(it)) }
        ?: stringResource(R.string.turn_of, label(game.currentPlayer))
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            message,
            color = if (game.winner != null) VelhaColors.Elo else Color.White,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        Text(
            if (game.winner == null && game.fadingCell != null) stringResource(R.string.fading_warning) else "",
            color = VelhaColors.Fading,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.heightIn(min = 20.dp),
        )
    }
}
