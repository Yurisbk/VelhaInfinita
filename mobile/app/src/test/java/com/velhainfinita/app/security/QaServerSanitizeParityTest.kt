package com.velhainfinita.app.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * QA rodada 3 (tarefa 1): tabela diferencial app x servidor.
 * Cada linha traz a entrada e a saída real de sanitizeName(entrada, "Jogador") do server/src/utils/sanitizeName.ts
 * de 2026-11-15 05:21, rodado pelo QA com tsx no Node 24.12 (Unicode 16). Nenhum valor esperado veio do código do app.
 * accept = true: o servidor só tira invisíveis, controles e espaços extras, então o apelido tem de ser aceito igual.
 * accept = false: o app pode recusar (caractere visível proibido, mais de 20 unidades UTF-16 ou nada visível).
 */
class QaServerSanitizeParityTest {
    private data class Case(val input: String, val server: String, val accept: Boolean)

    private val cases = listOf(
        Case("a  b", "a b", accept = true),
        Case("a   b   c", "a b c", accept = true),
        Case("  a  ", "a", accept = true),
        Case("a \u3164 b", "a b", accept = true),
        Case("a\u3164\u3164b", "ab", accept = true),
        Case("\u3164 a \u3164", "a", accept = true),
        Case("a \u115F\u1160 b", "a b", accept = true),
        Case("a \uFFA0 b", "a b", accept = true),
        Case("a\u200B b", "a b", accept = true),
        Case("a \u200D\u200D b", "a b", accept = true),
        Case("a\u2060  b", "a b", accept = true),
        Case("a \uFEFF b", "a b", accept = true),
        Case("a\u00AD \u00AD b", "a b", accept = true),
        Case("a\u0009\u0009b", "ab", accept = true),
        Case("a \u0009 b", "a b", accept = true),
        Case("a\u000A b", "a b", accept = true),
        Case("a \u2028 b", "a b", accept = true),
        Case("a\u2029b", "ab", accept = true),
        Case("a\u0600b", "ab", accept = true),
        Case("a \u0600 b", "a b", accept = true),
        Case("a\u00A0\u00A0b", "ab", accept = false),
        Case("a \u00A0 b", "a b", accept = false),
        Case("a\u3000b", "ab", accept = false),
        Case("a \u2003 b", "a b", accept = false),
        Case("\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164Ana", "Ana", accept = true),
        Case("Ana\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164\u3164", "Ana", accept = true),
        Case("AAAAAAAAAAAAAAAAAAA \u3164 B", "AAAAAAAAAAAAAAAAAAA", accept = false),
        Case("AAAAAAAAAAAAAAAAAAA  B", "AAAAAAAAAAAAAAAAAAA", accept = false),
        Case("e\u034F\u0301", "\u00E9", accept = true),
        Case("e\u200B\u0301", "\u00E9", accept = true),
        Case("A\uFE0F\u0308", "\u00C4", accept = true),
        Case("a\uD81B\uDFE4b", "ab", accept = true),
        Case("a \uD81B\uDFE4 b", "a b", accept = true),
        Case("a\uD82F\uDCA0b", "ab", accept = true),
        Case("a\uD834\uDD73b", "ab", accept = true),
        Case("a\uDB40\uDC01b", "ab", accept = true),
        Case("a\uDB43\uDFFFb", "ab", accept = true),
        Case("a\uDB44\uDC00b", "ab", accept = false),
        Case("a\u17B4\u17B5b", "ab", accept = true),
        Case("a\u180Bb", "ab", accept = true),
        Case("a\u180Eb", "ab", accept = true),
        Case("a\u180Fb", "ab", accept = true),
        Case("a\u061Cb", "ab", accept = true),
        Case("a\u202Eb", "ab", accept = true),
        Case("a\u2066b", "ab", accept = true),
        Case("a\u2064b", "ab", accept = true),
        Case("a\u206Fb", "ab", accept = true),
        Case("a\uFFF0b", "ab", accept = true),
        Case("a\uFFF8b", "ab", accept = true),
        Case("a\uFFF9b", "ab", accept = true),
        Case("a\u1160\u0301", "\u00E1", accept = true),
        Case("\u0301", "Jogador", accept = false),
        Case(" \u0301 ", "Jogador", accept = false),
        Case("\u0301 a", "\u0301 a", accept = true),
        Case("Jos\u00E9  \u1EA0\u0308", "Jos\u00E9 \u1EA0\u0308", accept = true),
        Case("\u0930\u0935\u093F  \u0930\u0935\u093F", "\u0930\u0935\u093F \u0930\u0935\u093F", accept = true),
        Case("_ - .", "_ - .", accept = true),
        Case("a_ _b", "a_ _b", accept = true),
        Case("..", "..", accept = true),
        Case("x<y>z", "xyz", accept = false),
        Case("a < > b", "a b", accept = false),
        Case("a\u0000b", "ab", accept = true),
        Case("a\u007Fb", "ab", accept = true),
        Case("a\u0085b", "ab", accept = true),
        Case("\u03A9\u0308", "\u03A9\u0308", accept = true),
        Case("A\u030A", "\u00C5", accept = true),
        Case("\uFB01", "\uFB01", accept = true),
        Case("\uFF71", "\uFF71", accept = true),
        Case("\u2460", "Jogador", accept = false),
        Case("\u0663", "\u0663", accept = true),
        Case("a\u0661b", "a\u0661b", accept = true),
        Case("\uD83D\uDE00", "Jogador", accept = false),
        Case("a \uD83D\uDE00 b", "a b", accept = false),
        Case("\uD83D\uDC68\u200D\uD83D\uDC69", "Jogador", accept = false),
        Case("Ab\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301", "Ab\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301\u0301", accept = false),
        Case("xxxxxxxxxxxxxxxxxxxx", "xxxxxxxxxxxxxxxxxxxx", accept = true),
        Case("xxxxxxxxxxxxxxxxxxxxx", "xxxxxxxxxxxxxxxxxxxx", accept = false),
        Case("\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37", "\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37\uD801\uDC37", accept = false),
        Case("\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9", "\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9", accept = true),
        Case("e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301e\u0301", "\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9\u00E9", accept = true),
        Case("    ", "Jogador", accept = false),
        Case("", "Jogador", accept = false),
        Case("\u3164", "Jogador", accept = false),
        Case("\u115F\u3164 \uFFA0", "Jogador", accept = false),
        Case("Ana\u3164\u3164", "Ana", accept = true),
        Case("A \u034F B", "A B", accept = true),
        Case("A\u034F \u034FB", "A B", accept = true),
        Case("Jogador", "Jogador", accept = false),
        Case("a  \u0301b", "a \u0301b", accept = true),
        Case("a \u0301 b", "a \u0301 b", accept = true),
        Case("\u3164\u3164\u3164  b", "b", accept = true),
        Case("a\u0301 \u034F \u0301b", "\u00E1 \u0301b", accept = true),
        Case("\u0301\u0301 a", "\u0301\u0301 a", accept = true),
        Case("a \u2029\u2028 b", "a b", accept = true),
        Case("\u1100\u1161\u11A8", "\uAC01", accept = true),
        Case("\u1100\u3164\u1161", "\uAC00", accept = true),
        Case("A\u115FB", "AB", accept = true),
        Case("a\u180B\u0301", "\u00E1", accept = true),
    )

    @Test fun `displayName devolve exatamente o que o servidor guarda`() {
        for (c in cases) assertEquals("displayName(${codes(c.input)})", c.server, displayName(c.input))
    }

    @Test fun `validateName aceita o que o servidor guarda só sem invisíveis e espaços extras`() {
        for (c in cases.filter { it.accept }) {
            assertEquals("validateName(${codes(c.input)})", NameCheck.Valid(c.server), validateName(c.input))
        }
    }

    @Test fun `validateName nunca aceita um apelido diferente do que o servidor guardaria`() {
        for (c in cases) {
            val check = validateName(c.input)
            if (check is NameCheck.Valid) assertEquals("validateName(${codes(c.input)})", c.server, check.name)
            if (c.server == FALLBACK_NAME && c.input != FALLBACK_NAME) {
                assertTrue("servidor troca ${codes(c.input)} por Jogador; o app tem de recusar", check is NameCheck.Invalid)
            }
        }
    }

    private fun codes(s: String) = s.codePoints().toArray().joinToString(" ") { "U+%04X".format(it) }
}
