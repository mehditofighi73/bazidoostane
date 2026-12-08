package com.mehdi.bazidoostane

data class GameQuestion(
    val id: String = "",
    val title: String = "",
    val prompt: String = ""
)

data class Room(
    val code: String = "",
    val hostUid: String = "",
    val packId: String = "",
    val questionIds: List<String> = emptyList(),
    val status: String = "",
    val questionIndex: Int = 0,
    val roundKey: String = "",
    val durationSeconds: Long = 0L,
    val deadlineAt: Long = 0L,
    val createdAt: Long = 0L,
    val expiresAt: Long = 0L
)

data class Player(
    val uid: String = "",
    val nickname: String = "",
    val host: Boolean = false,
    val joinedAt: Long = 0L
)

data class TitleResult(
    val playerId: String = "",
    val nickname: String = "",
    val title: String = "",
    val prompt: String = "",
    val votes: Int = 0,
    val ballots: Int = 0
)

data class VoteRecord(
    val targetUid: String = ""
)
