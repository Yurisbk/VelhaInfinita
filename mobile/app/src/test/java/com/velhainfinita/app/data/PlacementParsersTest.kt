package com.velhainfinita.app.data

import com.velhainfinita.app.game.Difficulty
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlacementParsersTest {

    @Test fun `em classificação a posição vem sem rank e com o progresso`() {
        val body = """{"name":"Ana","elo":968,"rankedWins":0,"rankedLosses":1,"placement":{"played":1,"total":5}}"""
        assertEquals(MyStats("Ana", 968, 0, 1, null, PlacementProgress(1, 5)), parseMyStats(body))
    }

    @Test fun `sem rank e sem progresso continua sendo erro`() {
        assertNull(parseMyStats("""{"name":"Ana","elo":968,"rankedWins":0,"rankedLosses":1,"placement":{"played":9,"total":5}}"""))
        assertNull(parseMyStats("""{"name":"Ana","elo":968,"rankedWins":0,"rankedLosses":1,"placement":"1/5"}"""))
    }

    @Test fun `progresso e partida de classificação validam os limites`() {
        assertEquals(PlacementProgress(5, 5), parsePlacementProgress(JSONObject("""{"played":5,"total":5}""")))
        assertEquals(PlacementProgress(0, 5), parsePlacementProgress(JSONObject("""{"played":0,"total":5}""")))
        assertNull(parsePlacementProgress(JSONObject("""{"played":-1,"total":5}""")))
        assertNull(parsePlacementProgress(JSONObject("""{"played":1.5,"total":5}""")))
        assertEquals(PlacementGame(2, 5), parsePlacementGame(JSONObject("""{"game":2,"total":5}""")))
        assertNull(parsePlacementGame(JSONObject("""{"game":0,"total":5}""")))
        assertNull(parsePlacementGame(JSONObject("""{"game":6,"total":5}""")))
        assertNull(parsePlacementGame("""{"game":2,"total":5}"""))
    }

    @Test fun `só os quatro níveis da CPU são aceitos`() {
        assertEquals(Difficulty.EASY, difficultyOf("easy"))
        assertEquals(Difficulty.INSANE, difficultyOf("insane"))
        assertNull(difficultyOf("godlike"))
        assertNull(difficultyOf(null))
        assertNull(difficultyOf(2))
    }
}
