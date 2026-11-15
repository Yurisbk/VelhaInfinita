package com.velhainfinita.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RankingParsersTest {

    @Test fun `lê o top 10 com nomes limpos`() {
        val body = """[{"name":"Ana","elo":1032,"rankedWins":3,"rankedLosses":1},{"name":"Bo\u202Eb","elo":990,"rankedWins":0,"rankedLosses":2}]"""
        assertEquals(
            listOf(RankedPlayer("Ana", 1032, 3, 1), RankedPlayer("Bob", 990, 0, 2)),
            parseLeaderboard(body),
        )
    }

    @Test fun `lista vazia é válida`() = assertEquals(emptyList<RankedPlayer>(), parseLeaderboard("[]"))

    @Test fun `JSON quebrado ou que não é lista vira erro`() {
        assertNull(parseLeaderboard("[{"))
        assertNull(parseLeaderboard("""{"message":"Erro ao buscar ranking."}"""))
        assertNull(parseLeaderboard("<html>502</html>"))
        assertNull(parseLeaderboard(""))
    }

    @Test fun `entradas malformadas são descartadas e as boas ficam`() {
        val body = """[
            {"name":"Ok","elo":1000,"rankedWins":1,"rankedLosses":0},
            {"name":"SemElo","rankedWins":1,"rankedLosses":0},
            {"name":"EloTexto","elo":"1000","rankedWins":1,"rankedLosses":0},
            {"name":"EloGigante","elo":1e12,"rankedWins":1,"rankedLosses":0},
            {"name":"Negativo","elo":1000,"rankedWins":-1,"rankedLosses":0},
            {"name":"Fração","elo":1000.5,"rankedWins":1,"rankedLosses":0},
            {"name":5,"elo":1000,"rankedWins":1,"rankedLosses":0},
            "texto", null, 7
        ]"""
        assertEquals(listOf(RankedPlayer("Ok", 1000, 1, 0)), parseLeaderboard(body))
    }

    @Test fun `nunca passa de 10`() {
        val body = (1..15).joinToString(",", "[", "]") { """{"name":"P$it","elo":${2000 - it},"rankedWins":1,"rankedLosses":0}""" }
        assertEquals(10, parseLeaderboard(body)!!.size)
    }

    @Test fun `lê minha posição sem expor o playerId`() {
        val body = """{"playerId":"123e4567-e89b-42d3-a456-426614174000","name":"Ana\u200B","elo":1016,"rankedWins":1,"rankedLosses":0,"rank":3}"""
        assertEquals(MyStats("Ana", 1016, 1, 0, 3), parseMyStats(body))
    }

    @Test fun `minha posição malformada vira erro`() {
        assertNull(parseMyStats("""{"name":"Ana","elo":1016,"rankedWins":1,"rankedLosses":0}"""))
        assertNull(parseMyStats("""{"name":"Ana","elo":1016,"rankedWins":1,"rankedLosses":0,"rank":0}"""))
        assertNull(parseMyStats("""{"name":"Ana","elo":null,"rankedWins":1,"rankedLosses":0,"rank":1}"""))
        assertNull(parseMyStats("[]"))
        assertNull(parseMyStats("{"))
    }
}
