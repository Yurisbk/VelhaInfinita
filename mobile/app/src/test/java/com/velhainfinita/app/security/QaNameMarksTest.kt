package com.velhainfinita.app.security

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * QA E2E (Bug 3): o servidor (server/src/utils/sanitizeName.ts) e a web aceitam marcas combinantes (\p{M}), como manda a
 * decisão 3 da Entrega S ("mesma regra do app"). O app precisa mostrar e aceitar os mesmos nomes.
 * Valores esperados vêm do que o servidor guarda (GET /api/player/leaderboard no E2E de 2026-11-15).
 */
class QaNameMarksTest {
    @Test fun `nome do servidor com marca combinante que não compõe mantém a marca`() {
        // Web enviou "José Ạ̈ 𐐷x"; o servidor guardou "José Ạ̈ 𐐷x" (Ạ = U+1EA0 + U+0308).
        assertEquals("José Ạ̈ 𐐷x", displayName("José Ạ̈ 𐐷x"))
    }

    @Test fun `nome do servidor em devanágari mantém os sinais vocálicos`() =
        assertEquals("रवि", displayName("रवि"))

    @Test fun `apelido em devanágari é aceito no app como na web`() =
        assertEquals(NameCheck.Valid("रवि"), validateName("रवि"))
}
