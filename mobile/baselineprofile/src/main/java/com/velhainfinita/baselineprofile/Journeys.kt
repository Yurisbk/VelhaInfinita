package com.velhainfinita.baselineprofile

import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.Until

const val PACKAGE = "com.velhainfinita.app"
private const val TIMEOUT_MS = 5_000L

/** Primeiro uso: aceita o aviso com um apelido válido. Nas aberturas seguintes já cai no Menu. */
fun MacrobenchmarkScope.passOnboardingIfNeeded() {
    device.wait(Until.hasObject(By.textStartsWith("Bem-vindo")), TIMEOUT_MS)
    // Onboarding e Menu começam com "Bem-vindo"; só o onboarding tem o campo do apelido.
    val field = device.findObject(By.clazz("android.widget.EditText")) ?: return
    field.text = "Ana"
    // Celular: o aviso é longo e o botão fica abaixo da dobra, dentro da rolagem.
    // Tela grande (tablet): tudo cabe, não existe nó rolável e findObject(scrollable) devolveria null.
    val acceptButton = By.text("Aceitar e jogar").enabled(true)
    val accept = device.wait(Until.findObject(acceptButton), 1_000L)
        ?: device.findObject(By.scrollable(true))?.scrollUntil(Direction.DOWN, Until.findObject(acceptButton))
        ?: error("botão \"Aceitar e jogar\" não apareceu")
    accept.click()
    waitForMenu()
}

fun MacrobenchmarkScope.waitForMenu() {
    check(device.wait(Until.hasObject(By.text("Local 2 Jogadores")), TIMEOUT_MS)) { "Menu não apareceu" }
}

private fun MacrobenchmarkScope.tapText(text: String) {
    val node = device.wait(Until.findObject(By.text(text)), TIMEOUT_MS) ?: error("Não achei \"$text\"")
    node.click()
    device.waitForIdle()
}

/** Casa i (0..8) do tabuleiro, pela descrição de acessibilidade "Casa N, …". */
private fun MacrobenchmarkScope.tapCell(index: Int) {
    val cell = device.wait(Until.findObject(By.descStartsWith("Casa ${index + 1}, vazia")), TIMEOUT_MS)
        ?: error("Casa ${index + 1} não está vazia")
    cell.click()
    device.waitForIdle()
}

/**
 * Partida Local completa: 10 jogadas, 4 peças somem (regra da 4ª peça) e O vence na última jogada.
 * Sequência conferida contra as regras do jogo; termina voltando ao Menu.
 */
fun MacrobenchmarkScope.playLocalGame() {
    tapText("Local 2 Jogadores")
    tapText("Jogar")
    for (i in intArrayOf(3, 6, 4, 0, 8, 5, 1, 3, 6, 4)) tapCell(i)
    check(device.wait(Until.hasObject(By.textContains("venceu")), TIMEOUT_MS)) { "a partida não terminou" }
    tapText("Menu")
    waitForMenu()
}

/** Ranking (sem servidor alcançável, o estado de erro serve) e volta ao Menu. */
fun MacrobenchmarkScope.openRanking() {
    tapText("Ranking")
    device.wait(Until.hasObject(By.text("Top 10")), TIMEOUT_MS)
    device.pressBack()
    waitForMenu()
}

/** Perfil (rola até o fim, onde ficam o aviso e a exclusão) e volta ao Menu. */
fun MacrobenchmarkScope.openProfile() {
    tapText("Perfil")
    device.wait(Until.hasObject(By.textContains("Meu Perfil")), TIMEOUT_MS)
    device.swipe(device.displayWidth / 2, device.displayHeight * 3 / 4, device.displayWidth / 2, device.displayHeight / 4, 20)
    device.waitForIdle()
    device.pressBack()
    waitForMenu()
}
