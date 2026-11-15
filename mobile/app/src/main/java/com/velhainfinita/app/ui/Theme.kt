package com.velhainfinita.app.ui

import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import com.velhainfinita.app.game.Player

/** Paleta da web (client/tailwind.config.js e Cell.tsx). */
object VelhaColors {
    val Background = Color(0xFF0F172A)
    val Card = Color(0xFF1E293B)
    val Primary = Color(0xFF6366F1)
    val Secondary = Color(0xFFEC4899)
    val X = Color(0xFF67E8F9)
    val O = Color(0xFFF9A8D4)
    val Elo = Color(0xFFFACC15)
    val Fading = Color(0xFFFB923C)
    val Win = Color(0xFF4ADE80)
    val Loss = Color(0xFFF87171)
    val Muted = Color(0xB3FFFFFF)
    val Faint = Color(0x80FFFFFF)
    val Line = Color(0x33FFFFFF)
    val Subtle = Color(0x0DFFFFFF)

    val ModeLocal = Color(0xFF4F46E5)
    val ModeQuick = Color(0xFF059669)
    val ModeRanked = Color(0xFFD97706)
    val ModeOnline = Color(0xFF0891B2)
    val ModeCpu = Color(0xFFDB2777)
}

fun Player.color(): Color = if (this == Player.X) VelhaColors.X else VelhaColors.O

/** Tema escuro fixo (decisão 12): ignora o tema do sistema. */
@Composable
fun VelhaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = VelhaColors.Primary,
            onPrimary = Color.White,
            secondary = VelhaColors.Secondary,
            onSecondary = Color.White,
            background = VelhaColors.Background,
            onBackground = Color.White,
            surface = VelhaColors.Card,
            onSurface = Color.White,
            surfaceVariant = VelhaColors.Card,
            onSurfaceVariant = VelhaColors.Muted,
            surfaceContainerHigh = VelhaColors.Card,
            error = VelhaColors.Loss,
            outline = VelhaColors.Line,
        ),
    ) {
        // Sem Surface na raiz, o texto herdaria preto: fixa o conteúdo claro do tema escuro.
        CompositionLocalProvider(LocalContentColor provides Color.White, content = content)
    }
}
