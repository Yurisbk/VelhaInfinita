package com.velhainfinita.app.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class InputValidationTest {

    private fun ok(input: String, expected: String = input) =
        assertEquals(NameCheck.Valid(expected), validateName(input))

    private fun err(input: String, reason: NameError) =
        assertEquals(NameCheck.Invalid(reason), validateName(input))

    // Nomes válidos
    @Test fun `aceita letras acentuadas, dígitos, espaço e _ - ponto`() {
        ok("João da Silva")
        ok("Ção_ñ-1.2")
        ok("Zoë 99")
    }

    @Test fun `aceita 1 e 20 caracteres`() {
        ok("A")
        ok("a".repeat(20))
    }

    @Test fun `faz trim`() = ok("  Ana  ", "Ana")

    @Test fun `normaliza acento decomposto para a forma composta`() = ok("José", "José")

    // Nomes inválidos
    @Test fun `vazio e só espaços`() {
        err("", NameError.EMPTY)
        err("     ", NameError.EMPTY)
    }

    @Test fun `21 caracteres ou mais`() = err("a".repeat(21), NameError.TOO_LONG)

    @Test fun `emoji`() = err("Ana 😀", NameError.INVALID_CHAR)

    @Test fun `tags html`() = err("<script>", NameError.INVALID_CHAR)

    @Test fun `outros símbolos`() {
        err("Ana!", NameError.INVALID_CHAR)
        err("a@b", NameError.INVALID_CHAR)
    }

    @Test fun `só invisíveis, bidi, quebra de linha ou controle viram vazio`() {
        err("​", NameError.EMPTY)
        err("‮", NameError.EMPTY)
        err("\n", NameError.EMPTY)
        err("\u0007\u0000", NameError.EMPTY)
        err("ㅤㅤ",NameError.EMPTY) // preenchedor Hangul (Lo, ignorável): igual ao VISIBLE do servidor
    }

    @Test fun `invisíveis, bidi e quebras de linha são removidos e nunca salvos`() {
        ok("Ana​", "Ana")
        ok("Ana‮los", "Analos")
        ok("An\na", "Ana")
        ok("‏Bob\u0007", "Bob")
    }

    @Test fun `limite conta depois da limpeza`() = ok("a".repeat(20) + "​​", "a".repeat(20))

    // Nomes vindos do servidor (exibição)
    @Test fun `nome do servidor remove não permitidos`() {
        assertEquals("Maria", displayName("Ma‮ria"))
        assertEquals("scriptalert1script", displayName("<script>alert(1)</script>"))
        assertEquals("Ana", displayName("  Ana 😀 "))
    }

    @Test fun `nome do servidor vazio ou inválido vira Jogador`() {
        assertEquals("Jogador", displayName(""))
        assertEquals("Jogador", displayName("​‮"))
        assertEquals("Jogador", displayName("😀😀"))
        assertEquals("Jogador", displayName(null))
        assertEquals("Jogador", displayName(42))
    }

    @Test fun `nome do servidor é cortado em 20`() = assertEquals("b".repeat(20), displayName("b".repeat(50)))

    @Test fun `nome do servidor com letras astrais é cortado em 20 code points, como no servidor`() =
        assertEquals("𐐷".repeat(20), displayName("𐐷".repeat(21)))

    // Código de sala
    @Test fun `código válido`() {
        assertEquals("AB23", normalizeRoomCode("AB23"))
        assertEquals("ZZZZ", normalizeRoomCode("ZZZZ"))
    }

    @Test fun `minúsculas e espaços nas pontas são convertidos`() = assertEquals("HJK9", normalizeRoomCode(" hjk9 "))

    @Test fun `rejeita I, O, 0 e 1`() {
        assertNull(normalizeRoomCode("ABCI"))
        assertNull(normalizeRoomCode("ABCO"))
        assertNull(normalizeRoomCode("ABC0"))
        assertNull(normalizeRoomCode("ABC1"))
    }

    @Test fun `rejeita 3 e 5 caracteres`() {
        assertNull(normalizeRoomCode("ABC"))
        assertNull(normalizeRoomCode("ABCDE"))
    }

    @Test fun `rejeita símbolos`() {
        assertNull(normalizeRoomCode("AB-2"))
        assertNull(normalizeRoomCode("AB 2"))
        assertNull(normalizeRoomCode("ÁBC2"))
    }
}
