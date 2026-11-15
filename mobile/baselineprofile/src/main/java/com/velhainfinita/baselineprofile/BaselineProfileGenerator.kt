package com.velhainfinita.baselineprofile

import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Gera o Baseline Profile e o Startup Profile do app (M15).
 * - startup: só abertura → (onboarding) → Menu. É a única jornada no Startup Profile, que ordena o dex principal.
 * - generate: a jornada inteira (Menu → partida Local → Ranking → Perfil), só no Baseline Profile.
 * baseline-prof.txt = união das duas saídas; startup-prof.txt = só a de startup.
 * Rodar: .\gradlew.bat :app:generateBaselineProfile (no Windows, o contorno com am instrument do release note da rodada 2).
 * No contorno, instalar o app com `adb install` (sem .dm): o install do Gradle grava um base.dm com o perfil atual e as
 * bibliotecas, e a coleta o devolve inteiro (perfil inchado, que só cresce a cada geração).
 */
@RunWith(AndroidJUnit4::class)
class BaselineProfileGenerator {
    @get:Rule
    val rule = BaselineProfileRule()

    @Test
    fun startup() = rule.collect(packageName = PACKAGE, includeInStartupProfile = true) {
        pressHome()
        startActivityAndWait()
        passOnboardingIfNeeded()
    }

    @Test
    fun generate() = rule.collect(packageName = PACKAGE) {
        pressHome()
        startActivityAndWait()
        passOnboardingIfNeeded()
        playLocalGame()
        openRanking()
        openProfile()
    }
}
