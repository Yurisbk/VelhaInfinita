package com.velhainfinita.app.security

import java.text.Normalizer

// M7.1: validação de tudo que o usuário digita e limpeza de tudo que o servidor manda para a tela.

const val NAME_MAX_LENGTH = 20

/** Mesmo nome padrão que o servidor usa (cleanName) quando o nome some. */
const val FALLBACK_NAME = "Jogador"

private const val SERVER_MESSAGE_MAX_LENGTH = 200

private val ROOM_CODE = Regex("^[A-HJ-NP-Z2-9]{4}$")
private val PLAYER_ID = Regex("^[A-Za-z0-9-]{8,64}$")

enum class NameError { EMPTY, TOO_LONG, INVALID_CHAR }

sealed interface NameCheck {
    data class Valid(val name: String) : NameCheck
    data class Invalid(val reason: NameError) : NameCheck
}

/**
 * Mesma ordem do servidor (sanitizeName.ts): tira os invisíveis (Default_Ignorable_Code_Point e U+16FE4) em qualquer
 * posição antes do NFC, para um CGJ entre letra e acento não impedir a composição; depois tira controle (Cc),
 * formato (Cf) e separadores de linha/parágrafo.
 */
private fun stripInvisible(raw: String): String {
    val visible = buildString { raw.codePoints().forEach { if (!isIgnorable(it)) appendCodePoint(it) } }
    return buildString {
        Normalizer.normalize(visible, Normalizer.Form.NFC).codePoints().forEach { cp ->
            val type = Character.getType(cp)
            val drop = type == Character.CONTROL.toInt() ||
                type == Character.FORMAT.toInt() ||
                type == Character.LINE_SEPARATOR.toInt() ||
                type == Character.PARAGRAPH_SEPARATOR.toInt()
            if (!drop) appendCodePoint(cp)
        }
    }
}

// Default_Ignorable_Code_Point do Unicode 16 (iguais aos do Node 24 do servidor) + U+16FE4, preenchedor Khitan
// (marca, fora desse conjunto). Java não tem essa propriedade.
private val IGNORABLE = listOf(
    0x00AD..0x00AD, 0x034F..0x034F, 0x061C..0x061C, 0x115F..0x1160, 0x17B4..0x17B5, 0x180B..0x180F,
    0x200B..0x200F, 0x202A..0x202E, 0x2060..0x206F, 0x3164..0x3164, 0xFE00..0xFE0F, 0xFEFF..0xFEFF,
    0xFFA0..0xFFA0, 0xFFF0..0xFFF8, 0x16FE4..0x16FE4, 0x1BCA0..0x1BCA3, 0x1D173..0x1D17A, 0xE0000..0xE0FFF,
)

private fun isIgnorable(cp: Int): Boolean = IGNORABLE.any { cp in it }

private val REPEATED_SPACES = Regex(" {2,}")

private fun isMark(cp: Int): Boolean = when (Character.getType(cp)) {
    Character.NON_SPACING_MARK.toInt(), Character.COMBINING_SPACING_MARK.toInt(), Character.ENCLOSING_MARK.toInt() -> true
    else -> false
}

/** Mesma regra do servidor (sanitizeName.ts) e da web: \p{L}, \p{M}, \p{Nd}, espaço, _ - . */
private fun isAllowed(cp: Int): Boolean =
    Character.isLetter(cp) || Character.isDigit(cp) || isMark(cp) ||
        cp == ' '.code || cp == '_'.code || cp == '-'.code || cp == '.'.code

/** Igual a VISIBLE de sanitizeName.ts: o nome precisa de um caractere visível (os ignoráveis já saíram). */
private fun hasVisible(name: String): Boolean = name.codePoints().anyMatch { cp -> !isMark(cp) && cp != ' '.code }

/** Apelido e nomes do modo Local. Limite em unidades UTF-16, igual ao maxLength do campo na web. */
fun validateName(input: String): NameCheck {
    val cleaned = stripInvisible(input).replace(REPEATED_SPACES, " ").trim()
    return when {
        !hasVisible(cleaned) -> NameCheck.Invalid(NameError.EMPTY)
        cleaned.length > NAME_MAX_LENGTH -> NameCheck.Invalid(NameError.TOO_LONG)
        !cleaned.codePoints().allMatch(::isAllowed) -> NameCheck.Invalid(NameError.INVALID_CHAR)
        else -> NameCheck.Valid(cleaned)
    }
}

/**
 * Nome vindo do servidor (adversário, ranking): remove o que não é permitido; se nada sobrar, "Jogador".
 * Corta em 20 code points, como o servidor, para não truncar um nome que ele guardou inteiro.
 */
fun displayName(raw: Any?): String {
    val text = raw as? String ?: return FALLBACK_NAME
    val allowed = buildString { stripInvisible(text).codePoints().filter(::isAllowed).forEach { appendCodePoint(it) } }
    val cleaned = allowed.replace(REPEATED_SPACES, " ").trim()
    val kept = buildString { cleaned.codePoints().limit(NAME_MAX_LENGTH.toLong()).forEach { appendCodePoint(it) } }.trim()
    return if (hasVisible(kept)) kept else FALLBACK_NAME
}

/** Mensagem de erro do servidor: só texto, sem invisíveis, tamanho limitado. Null se não servir. */
fun serverMessage(raw: Any?): String? =
    (raw as? String)?.let { stripInvisible(it).trim().take(SERVER_MESSAGE_MAX_LENGTH) }?.ifEmpty { null }

/** Código de sala em maiúsculas, ou null se não casar com ^[A-HJ-NP-Z2-9]{4}$. */
fun normalizeRoomCode(input: String): String? = input.trim().uppercase().takeIf { ROOM_CODE.matches(it) }

fun isValidRoomCode(code: Any?): Boolean = code is String && ROOM_CODE.matches(code)

fun isValidPlayerId(id: String): Boolean = PLAYER_ID.matches(id)
