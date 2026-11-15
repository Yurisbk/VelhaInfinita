package com.velhainfinita.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.velhainfinita.app.AppContainer
import com.velhainfinita.app.update.InAppUpdates

object Routes {
    const val ONBOARDING = "onboarding"
    const val MENU = "menu"
    const val LOCAL = "local"
    const val CPU = "cpu"
    const val FRIEND = "online"
    const val QUICK = "quick"
    const val RANKED = "ranked"
    const val RANKING = "ranking"
    const val PROFILE = "profile"
    const val REMOVE_ADS = "remove_ads"
}

@Composable
fun VelhaNavHost(container: AppContainer, updates: InAppUpdates) {
    // O State (instância estável) é lido dentro de cada destino: o builder do NavHost não muda e o grafo não é recriado.
    val profile = container.playerStore.profile.collectAsStateWithLifecycle(initialValue = null)
    val loaded = profile.value
    if (loaded == null) {
        Box(Modifier.fillMaxSize().background(VelhaColors.Background))
        return
    }
    // Calculado uma vez: trocar o startDestination depois recriaria o grafo e a pilha.
    val start = remember { if (loaded.consented) Routes.MENU else Routes.ONBOARDING }
    val nav = rememberNavController()
    val nickname = { profile.value?.name.orEmpty() }
    val updateReady by updates.downloaded.collectAsStateWithLifecycle()

    // "Excluir meus dados" apaga o consentimento: volta ao onboarding, sem pilha para trás.
    val consented = loaded.consented
    LaunchedEffect(consented) {
        val current = nav.currentDestination?.route
        if (!consented && current != null && current != Routes.ONBOARDING) {
            nav.navigate(Routes.ONBOARDING) { popUpTo(0) { inclusive = true } }
        }
    }

    val factory = remember(container) {
        viewModelFactory {
            initializer { ProfileViewModel(container.playerStore, container.dataDeletion) }
            initializer { RankingViewModel(container.playerStore, container.rankingApi) }
            initializer { OnlineViewModel(container) }
            initializer { LocalGameViewModel(createSavedStateHandle(), container.adsCoordinator::onGameFinished) }
            initializer { CpuGameViewModel(createSavedStateHandle(), container.adsCoordinator::onGameFinished) }
        }
    }
    val monetization = remember(container) {
        Monetization(container.ads, container.adsCoordinator, container.entitlement) {
            nav.navigate(Routes.REMOVE_ADS) { launchSingleTop = true }
        }
    }

    CompositionLocalProvider(LocalMonetization provides monetization) {
        NavHost(nav, startDestination = start) {
            composable(Routes.ONBOARDING) {
                OnboardingScreen(viewModel(factory = factory), profile.value?.consented == true) {
                    nav.navigate(Routes.MENU) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
                }
            }
            composable(Routes.MENU) {
                MenuScreen(nickname(), updateReady, updates::complete) { nav.navigate(it) { launchSingleTop = true } }
            }
            composable(Routes.LOCAL) { LocalGameScreen(viewModel(factory = factory), nickname(), nav::back) }
            composable(Routes.CPU) { CpuGameScreen(viewModel(factory = factory), nickname(), nav::back) }
            composable(Routes.FRIEND) { OnlineScreen(OnlineMode.FRIEND, viewModel(factory = factory), null, nav::back) }
            composable(Routes.QUICK) { OnlineScreen(OnlineMode.QUICK, viewModel(factory = factory), null, nav::back) }
            composable(Routes.RANKED) {
                OnlineScreen(OnlineMode.RANKED, viewModel(factory = factory), viewModel(factory = factory), nav::back)
            }
            composable(Routes.RANKING) { RankingScreen(viewModel(factory = factory), nickname(), nav::back) }
            composable(Routes.PROFILE) {
                ProfileScreen(viewModel(factory = factory), viewModel(factory = factory), nickname(), nav::back)
            }
            composable(Routes.REMOVE_ADS) { RemoveAdsScreen(nav::back) }
        }
    }
}

/** Volta uma tela, sem nunca esvaziar a pilha (duplo toque em "Voltar"). */
private fun NavHostController.back() {
    if (previousBackStackEntry != null) popBackStack()
}
