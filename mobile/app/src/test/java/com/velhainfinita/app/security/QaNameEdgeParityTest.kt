package com.velhainfinita.app.security

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * QA rodada 2, ciclo 2 (tarefa 1): bordas da paridade app × servidor além dos casos do ciclo 1.
 * Valores esperados = saída real de server/src/utils/sanitizeName.ts (sanitizeName(x, "Jogador")), rodada pelo QA
 * com tsx em 2026-11-15. Nenhum valor esperado foi derivado do código do app.
 */
class QaNameEdgeParityTest {
    @Test fun `ignoráveis e invisíveis do servidor somem ou viram Jogador também no app`() {
        assertEquals("A", displayName("\u3164".repeat(20) + "A")) // rodada 3: os preenchedores saem antes do corte
        assertEquals("Jogador", displayName("\u3164\u115F\u1160\uFFA0"))
        assertEquals("Jogador", displayName("\u17B4")) // Khmer vogal inerente (Mn, ignorável)
        assertEquals("Jogador", displayName("\u180B")) // seletor de variação mongol
        assertEquals("Jogador", displayName("\uDB40\uDD00")) // U+E0100, seletor de variação 17
        assertEquals("a", displayName("a\uDB40\uDC41")) // U+E0041, caractere de tag (Cf)
        assertEquals("ab", displayName("a\u00A0b")) // NBSP não é o espaço permitido
        assertEquals("ab", displayName("a\tb"))
        assertEquals("ab", displayName("a\u00ADb")) // soft hyphen
        assertEquals("\u0301a", displayName(" \u0301a")) // marca solta no início continua, como no servidor
        assertEquals("_Ana-.1", displayName("  _Ana-.1  "))
        assertEquals("रविरविरविरविरविरविरव", displayName("रवि".repeat(7))) // corte em 20 code points
    }

    // Bug 1 do QA (rodada 2, ciclo 2, baixa): o servidor junta espaços repetidos (sanitizeName.ts: / {2,}/g -> ' ').
    @Test fun `apelido com espaços repetidos é guardado como o servidor guarda`() =
        assertEquals(NameCheck.Valid("a b"), validateName("a  b"))

    // Rodada 3: o servidor remove ignoráveis e preenchedores em qualquer posição e depois junta os espaços.
    @Test fun `ignorável no meio some e os espaços em volta são juntados`() {
        assertEquals(NameCheck.Valid("a b"), validateName("a \u3164 b"))
        assertEquals(NameCheck.Valid("ab"), validateName("a\u034Fb"))
        assertEquals(NameCheck.Valid("Ana"), validateName("\u3164Ana\uFE0F"))
        assertEquals("a b", displayName("a \u115F b"))
        assertEquals("a b", displayName("a < b")) // o não permitido some antes de juntar
    }

    // Rodada 3: valores tirados do sanitizeName.ts novo (tsx, Node 24.12 / Unicode 16, 2026-11-15).
    @Test fun `ignoráveis saem antes do NFC e o preenchedor Khitan também some`() {
        assertEquals("é", displayName("e͏́")) // sem o CGJ, e + acento compõe "é"
        assertEquals(NameCheck.Valid("é"), validateName("e͏́"))
        assertEquals("a", displayName("a𖿤")) // U+16FE4
        assertEquals("Jogador", displayName("𖿤"))
    }
}
