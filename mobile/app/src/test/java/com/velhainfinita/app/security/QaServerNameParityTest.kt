package com.velhainfinita.app.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/**
 * QA rodada 2 (tarefa 1): o app precisa guardar e mostrar o mesmo nome que o servidor.
 * Valores esperados = saída de server/src/utils/sanitizeName.ts (sanitizeName(x, "Jogador")), rodada pelo QA em 2026-11-15.
 */
class QaServerNameParityTest {
    // Casos em que o servidor guarda o nome: o app tem de mostrar exatamente o mesmo.
    @Test fun `nomes que o servidor guarda aparecem iguais no app`() {
        assertEquals("José Ạ̈ 𐐷x", displayName("José Ạ̈ 𐐷x"))
        assertEquals("रवि", displayName("रवि"))
        assertEquals("का", displayName("का")) // marca combinante com espaço (Mc)
        assertEquals("a⃝", displayName("a⃝")) // marca envolvente (Me)
        assertEquals("José", displayName("José")) // NFC
        assertEquals("ab", displayName("a‮b")) // bidi
        assertEquals("ab", displayName("a‍b")) // ZWJ
        assertEquals("𐐷".repeat(20), displayName("𐐷".repeat(21)))
    }

    // O servidor troca por "Jogador" o nome sem nenhum caractere visível (regex VISIBLE de sanitizeName.ts).
    // Com \p{M} aceito no app, marcas invisíveis sozinhas passaram a valer como nome.
    @Test fun `nome do servidor só com marcas invisíveis ou acento solto vira Jogador`() {
        assertEquals("Jogador", displayName("͏")) // CGJ
        assertEquals("Jogador", displayName("️")) // seletor de variação 16
        assertEquals("Jogador", displayName("́")) // acento agudo solto
        assertEquals("Jogador", displayName("́́"))
    }

    @Test fun `apelido só com marcas invisíveis ou acento solto não é aceito`() {
        listOf("͏", "️", "́", "́́").forEach { raw ->
            assertFalse("aceitou um apelido invisível: U+%04X".format(raw.codePointAt(0)), validateName(raw) is NameCheck.Valid)
        }
    }
}
