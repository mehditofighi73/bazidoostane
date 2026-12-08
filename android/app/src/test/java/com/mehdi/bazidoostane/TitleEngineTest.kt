package com.mehdi.bazidoostane

import org.junit.Assert.assertEquals
import org.junit.Test

class TitleEngineTest {
    private val questions = listOf(GameQuestion("q1", "سلطان دیر رسیدن", "کی دیر می‌رسد؟"), GameQuestion("q2", "صندوق اسرار", "کی رازدار است؟"))

    @Test fun assignsMostVotes() {
        val players = listOf(Player("a", "آوا"), Player("b", "بردیا"), Player("c", "کامیار"))
        val ballots = mapOf("q1" to mapOf("v1" to "a", "v2" to "a", "v3" to "b"), "q2" to mapOf("v4" to "c"))
        val results = TitleEngine.assign(players, questions, ballots).associateBy { it.playerId }
        assertEquals("سلطان دیر رسیدن", results.getValue("a").title)
        assertEquals(2, results.getValue("a").votes)
        assertEquals("صندوق اسرار", results.getValue("c").title)
    }

    @Test fun givesQuietTitleWithoutVotes() {
        val result = TitleEngine.assign(listOf(Player("a", "آوا")), questions, emptyMap()).single()
        assertEquals("نقش خاموش", result.title)
        assertEquals(0, result.votes)
    }

    @Test fun breaksEqualVoteCountsByHigherRatio() {
        val player = Player("a", "آوا")
        val ballots = mapOf("q1" to mapOf("v1" to "a", "v2" to "b", "v3" to "b"), "q2" to mapOf("v4" to "a", "v5" to "b"))
        assertEquals("صندوق اسرار", TitleEngine.assign(listOf(player), questions, ballots).single().title)
    }
}
