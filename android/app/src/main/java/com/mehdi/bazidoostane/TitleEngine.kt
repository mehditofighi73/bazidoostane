package com.mehdi.bazidoostane

object TitleEngine {
    private const val SILENT_TITLE = "نقش خاموش"
    private const val SILENT_PROMPT = "این دور رأیی سمت تو نیامد."

    fun assign(
        players: List<Player>,
        questions: List<GameQuestion>,
        votesByQuestion: Map<String, List<VoteRecord>>
    ): List<TitleResult> = players.map { player ->
        var bestQuestion: GameQuestion? = null
        var bestVotes = 0
        var bestBallots = 0

        for (question in questions) {
            val ballots = votesByQuestion[question.id].orEmpty()
            val receivedVotes = ballots.count { it.targetUid == player.uid }

            if (receivedVotes > bestVotes ||
                (receivedVotes > 0 && receivedVotes == bestVotes &&
                    receivedVotes.toLong() * bestBallots > bestVotes.toLong() * ballots.size)
            ) {
                bestQuestion = question
                bestVotes = receivedVotes
                bestBallots = ballots.size
            }
        }

        val question = bestQuestion
        if (question == null) {
            TitleResult(
                playerId = player.uid,
                nickname = player.nickname,
                title = SILENT_TITLE,
                prompt = SILENT_PROMPT
            )
        } else {
            TitleResult(
                playerId = player.uid,
                nickname = player.nickname,
                title = question.title,
                prompt = question.prompt,
                votes = bestVotes,
                ballots = bestBallots
            )
        }
    }
}
