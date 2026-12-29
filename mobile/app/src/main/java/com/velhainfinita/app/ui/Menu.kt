package com.velhainfinita.app.ui

import androidx.activity.compose.ReportDrawn
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.velhainfinita.app.R

private data class MenuEntry(
    val route: String,
    @param:StringRes val emoji: Int,
    @param:StringRes val title: Int,
    @param:StringRes val desc: Int,
    val color: Color,
)

private val ENTRIES = listOf(
    MenuEntry(Routes.LOCAL, R.string.mode_local_emoji, R.string.mode_local_title, R.string.mode_local_desc, VelhaColors.ModeLocal),
    MenuEntry(Routes.QUICK, R.string.mode_quick_emoji, R.string.mode_quick_title, R.string.mode_quick_desc, VelhaColors.ModeQuick),
    MenuEntry(Routes.RANKED, R.string.mode_ranked_emoji, R.string.mode_ranked_title, R.string.mode_ranked_desc, VelhaColors.ModeRanked),
    MenuEntry(Routes.FRIEND, R.string.mode_online_emoji, R.string.mode_online_title, R.string.mode_online_desc, VelhaColors.ModeOnline),
    MenuEntry(Routes.CPU, R.string.mode_cpu_emoji, R.string.mode_cpu_title, R.string.mode_cpu_desc, VelhaColors.ModeCpu),
    MenuEntry(Routes.RANKING, R.string.menu_ranking_emoji, R.string.menu_ranking_title, R.string.menu_ranking_desc, VelhaColors.Card),
    MenuEntry(Routes.PROFILE, R.string.menu_profile_emoji, R.string.menu_profile_title, R.string.menu_profile_desc, VelhaColors.Card),
)

@Composable
fun MenuScreen(nickname: String, updateReady: Boolean, onUpdate: () -> Unit, onNavigate: (String) -> Unit) {
    // M15/P2: Menu desenhado com os dados reais (o NavHost só compõe depois de ler o DataStore) = TTFD.
    ReportDrawn()
    Screen(stringResource(R.string.app_name), footer = { AdFooter() }) {
        if (updateReady) {
            VelhaCard {
                Text(stringResource(R.string.update_ready), color = VelhaColors.Muted)
                PrimaryButton(stringResource(R.string.update_restart), onUpdate)
            }
        }
        if (nickname.isNotEmpty()) {
            Text(stringResource(R.string.menu_welcome, nickname), color = VelhaColors.Primary, fontWeight = FontWeight.SemiBold)
        }
        Text(stringResource(R.string.menu_rules), color = VelhaColors.Muted, textAlign = TextAlign.Center)
        for (entry in ENTRIES) MenuCard(entry) { onNavigate(entry.route) }
    }
}

@Composable
private fun MenuCard(entry: MenuEntry, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 72.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(entry.color)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Text(stringResource(entry.emoji), fontSize = 32.sp, modifier = Modifier.clearAndSetSemantics {})
        Column {
            Text(stringResource(entry.title), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            Text(stringResource(entry.desc), color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall)
        }
    }
}
