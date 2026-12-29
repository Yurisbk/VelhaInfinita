package com.velhainfinita.baselineprofile

import androidx.benchmark.macro.BaselineProfileMode
import androidx.benchmark.macro.CompilationMode
import androidx.benchmark.macro.FrameTimingMetric
import androidx.benchmark.macro.StartupMode
import androidx.benchmark.macro.junit4.MacrobenchmarkRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** P5: fluidez (FrameTimingMetric) na partida Local completa + navegação Menu → Ranking → Perfil. */
@RunWith(AndroidJUnit4::class)
class GameFrameBenchmark {
    @get:Rule
    val rule = MacrobenchmarkRule()

    @Test
    fun localGameAndNavigation() = rule.measureRepeated(
        packageName = PACKAGE,
        metrics = listOf(FrameTimingMetric()),
        compilationMode = CompilationMode.Partial(BaselineProfileMode.Require),
        startupMode = StartupMode.WARM,
        iterations = 5,
        setupBlock = {
            pressHome()
            startActivityAndWait()
            passOnboardingIfNeeded()
        },
    ) {
        playLocalGame()
        openRanking()
        openProfile()
    }
}
