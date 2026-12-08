package com.mehdi.bazidoostane

import android.content.Context
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.database.MutableData
import com.google.firebase.database.Transaction
import com.google.firebase.database.ValueEventListener
import org.json.JSONArray

class GameRepository(context: Context) {
    private val appContext = context.applicationContext
    private val auth = FirebaseAuth.getInstance()
    private val database = FirebaseDatabase.getInstance()
    private val codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    fun signIn(callback: (Result<String>) -> Unit) {
        val currentUid = auth.currentUser?.uid
        if (currentUid != null) {
            callback(Result.success(currentUid))
            return
        }
        auth.signInAnonymously()
            .addOnSuccessListener { result ->
                val uid = result.user?.uid
                if (uid == null) callback(Result.failure(IllegalStateException("Sign-in returned no user")))
                else callback(Result.success(uid))
            }
            .addOnFailureListener { callback(Result.failure(it)) }
    }

    fun loadQuestions(packId: String): List<GameQuestion> {
        val candidates = listOf(
            "question_packs/$packId.json",
            "questions/$packId.json",
            "packs/$packId.json",
            "$packId.json"
        )
        val content = candidates.firstNotNullOfOrNull { path ->
            try {
                appContext.assets.open(path).bufferedReader().use { it.readText() }
            } catch (_: Exception) {
                null
            }
        } ?: return emptyList()

        return try {
            val array = JSONArray(content)
            buildList {
                for (index in 0 until array.length()) {
                    val item = array.optJSONObject(index) ?: continue
                    val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
                    val title = item.optString("title")
                    val prompt = item.optString("prompt")
                    add(GameQuestion(id = id, title = title, prompt = prompt))
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun createRoom(
        nickname: String,
        packId: String,
        questionCount: Int,
        durationSeconds: Int,
        callback: (Result<String>) -> Unit
    ) {
        signIn { signInResult ->
            signInResult.fold(
                onSuccess = { uid ->
                    val questions = loadQuestions(packId).shuffled().take(questionCount.coerceAtLeast(0))
                    if (questions.isEmpty()) {
                        callback(Result.failure(IllegalStateException("No questions available for this pack")))
                        return@fold
                    }
                    reserveRoom(uid, nickname, packId, questions, durationSeconds, 0, callback)
                },
                onFailure = { callback(Result.failure(it)) }
            )
        }
    }

    private fun reserveRoom(
        uid: String,
        nickname: String,
        packId: String,
        questions: List<GameQuestion>,
        durationSeconds: Int,
        attempt: Int,
        callback: (Result<String>) -> Unit
    ) {
        if (attempt >= 64) {
            callback(Result.failure(IllegalStateException("Could not allocate a room code")))
            return
        }
        val code = buildString(5) { repeat(5) { append(codeAlphabet.random()) } }
        val now = System.currentTimeMillis()
        val room = Room(
            code = code,
            hostUid = uid,
            packId = packId,
            questionIds = questions.map { it.id },
            status = "lobby",
            questionIndex = 0,
            roundKey = "r0",
            durationSeconds = durationSeconds.toLong(),
            deadlineAt = 0L,
            createdAt = now,
            expiresAt = now + 24L * 60L * 60L * 1000L
        )

        database.reference.child("rooms").child(code).runTransaction(object : Transaction.Handler {
            override fun doTransaction(currentData: MutableData): Transaction.Result {
                if (currentData.value != null) return Transaction.abort()
                currentData.value = room
                return Transaction.success(currentData)
            }

            override fun onComplete(error: DatabaseError?, committed: Boolean, currentData: DataSnapshot?) {
                if (error != null) {
                    callback(Result.failure(error.toException()))
                } else if (!committed) {
                    reserveRoom(uid, nickname, packId, questions, durationSeconds, attempt + 1, callback)
                } else {
                    createHostPlayer(code, uid, nickname, now, callback)
                }
            }
        })
    }

    private fun createHostPlayer(
        code: String,
        uid: String,
        nickname: String,
        joinedAt: Long,
        callback: (Result<String>) -> Unit
    ) {
        val playersRef = database.reference.child("players").child(code)
        playersRef.runTransaction(object : Transaction.Handler {
            override fun doTransaction(currentData: MutableData): Transaction.Result {
                if (currentData.value != null) return Transaction.abort()
                currentData.child("0").value = Player(uid, nickname, true, joinedAt)
                return Transaction.success(currentData)
            }

            override fun onComplete(error: DatabaseError?, committed: Boolean, currentData: DataSnapshot?) {
                if (error != null) {
                    callback(Result.failure(error.toException()))
                } else if (!committed) {
                    callback(Result.failure(IllegalStateException("Room player list was not empty")))
                } else {
                    database.reference.child("members").child(code).child(uid).setValue(true)
                        .addOnSuccessListener { callback(Result.success(code)) }
                        .addOnFailureListener { callback(Result.failure(it)) }
                }
            }
        })
    }

    fun observeRoom(code: String, callback: (Room?) -> Unit): () -> Unit {
        val ref = database.reference.child("rooms").child(code)
        val listener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                callback(snapshot.getValue(Room::class.java))
            }

            override fun onCancelled(error: DatabaseError) = Unit
        }
        ref.addValueEventListener(listener)
        return { ref.removeEventListener(listener) }
    }

    fun observePlayers(code: String, callback: (List<Pair<String, Player>>) -> Unit): () -> Unit {
        val ref = database.reference.child("players").child(code)
        val listener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                val players = snapshot.children.mapNotNull { child ->
                    val slot = child.key?.toIntOrNull() ?: return@mapNotNull null
                    if (slot !in 0..14) return@mapNotNull null
                    val player = child.getValue(Player::class.java) ?: return@mapNotNull null
                    player.uid to player
                }.sortedBy { it.second.joinedAt }
                callback(players)
            }

            override fun onCancelled(error: DatabaseError) = Unit
        }
        ref.addValueEventListener(listener)
        return { ref.removeEventListener(listener) }
    }

    fun observeVoteProgress(code: String, roundKey: String, callback: (Int) -> Unit): () -> Unit {
        val ref = database.reference.child("voteProgress").child(code).child(roundKey)
        val listener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                callback(snapshot.childrenCount.toInt())
            }

            override fun onCancelled(error: DatabaseError) = Unit
        }
        ref.addValueEventListener(listener)
        return { ref.removeEventListener(listener) }
    }

    fun observeResults(code: String, callback: (List<TitleResult>) -> Unit): () -> Unit {
        val ref = database.reference.child("results").child(code)
        val listener = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                callback(snapshot.children.mapNotNull { it.getValue(TitleResult::class.java) })
            }

            override fun onCancelled(error: DatabaseError) = Unit
        }
        ref.addValueEventListener(listener)
        return { ref.removeEventListener(listener) }
    }

    fun startGame(code: String, callback: (Result<Unit>) -> Unit) {
        val roomRef = database.reference.child("rooms").child(code)
        roomRef.get().addOnSuccessListener { roomSnapshot ->
            val room = roomSnapshot.getValue(Room::class.java)
            if (room == null) {
                callback(Result.failure(IllegalStateException("Room not found")))
                return@addOnSuccessListener
            }
            if (room.status != "lobby") {
                callback(Result.failure(IllegalStateException("Room is not in the lobby")))
                return@addOnSuccessListener
            }
            database.reference.child("players").child(code).get()
                .addOnSuccessListener { playersSnapshot ->
                    val playerCount = playersSnapshot.children.count {
                        val slot = it.key?.toIntOrNull()
                        slot != null && slot in 0..14 && it.getValue(Player::class.java) != null
                    }
                    if (playerCount < 3) {
                        callback(Result.failure(IllegalStateException("At least three players are required")))
                        return@addOnSuccessListener
                    }
                    val updates = mapOf<String, Any>(
                        "status" to "voting",
                        "questionIndex" to 0,
                        "roundKey" to "r0",
                        "deadlineAt" to (System.currentTimeMillis() + room.durationSeconds * 1000L)
                    )
                    roomRef.updateChildren(updates)
                        .addOnSuccessListener { callback(Result.success(Unit)) }
                        .addOnFailureListener { callback(Result.failure(it)) }
                }
                .addOnFailureListener { callback(Result.failure(it)) }
        }.addOnFailureListener { callback(Result.failure(it)) }
    }

    fun submitVote(
        code: String,
        roundKey: String,
        targetUid: String,
        callback: (Result<Unit>) -> Unit
    ) {
        val uid = auth.currentUser?.uid
        if (uid == null) {
            callback(Result.failure(IllegalStateException("Sign-in is required")))
            return
        }
        if (uid == targetUid) {
            callback(Result.failure(IllegalArgumentException("You cannot vote for yourself")))
            return
        }
        val updates = mapOf<String, Any>(
            "votes/$code/$roundKey/$uid" to mapOf("targetUid" to targetUid),
            "voteProgress/$code/$roundKey/$uid" to true
        )
        database.reference.updateChildren(updates)
            .addOnSuccessListener { callback(Result.success(Unit)) }
            .addOnFailureListener { callback(Result.failure(it)) }
    }

    fun advanceIfDue(code: String, callback: (Result<Unit>) -> Unit = {}) {
        val roomRef = database.reference.child("rooms").child(code)
        roomRef.get().addOnSuccessListener { snapshot ->
            val room = snapshot.getValue(Room::class.java)
            if (room == null) {
                callback(Result.failure(IllegalStateException("Room not found")))
                return@addOnSuccessListener
            }
            if (room.status != "voting" || room.deadlineAt > System.currentTimeMillis()) {
                callback(Result.success(Unit))
                return@addOnSuccessListener
            }

            val nextIndex = room.questionIndex + 1
            if (nextIndex < room.questionIds.size) {
                val updates = mapOf<String, Any>(
                    "questionIndex" to nextIndex,
                    "roundKey" to "r$nextIndex",
                    "deadlineAt" to (System.currentTimeMillis() + room.durationSeconds * 1000L)
                )
                roomRef.updateChildren(updates)
                    .addOnSuccessListener { callback(Result.success(Unit)) }
                    .addOnFailureListener { callback(Result.failure(it)) }
            } else {
                roomRef.child("status").setValue("results")
                    .addOnSuccessListener {
                        loadFinalResults(code, room) { result -> callback(result.map { Unit }) }
                    }
                    .addOnFailureListener { callback(Result.failure(it)) }
            }
        }.addOnFailureListener { callback(Result.failure(it)) }
    }

    private fun loadFinalResults(code: String, room: Room, callback: (Result<List<TitleResult>>) -> Unit) {
        val playersRef = database.reference.child("players").child(code)
        playersRef.get().addOnSuccessListener { playersSnapshot ->
            val players = playersSnapshot.children.mapNotNull { child ->
                val slot = child.key?.toIntOrNull() ?: return@mapNotNull null
                if (slot !in 0..14) return@mapNotNull null
                val player = child.getValue(Player::class.java) ?: return@mapNotNull null
                player.uid to player
            }.sortedBy { it.second.joinedAt }

            val votesByQuestion = linkedMapOf<String, Map<String, String>>()
            lateinit var fetchRound: (Int) -> Unit
            fetchRound = fetch@{ index ->
                if (index >= room.questionIds.size) {
                    try {
                        val selectedQuestions = loadQuestions(room.packId)
                            .associateBy { it.id }
                            .let { byId -> room.questionIds.mapNotNull { byId[it] } }
                        val results = TitleEngine.assign(players, selectedQuestions, votesByQuestion)
                        database.reference.child("results").child(code).setValue(results)
                            .addOnSuccessListener { callback(Result.success(results)) }
                            .addOnFailureListener { callback(Result.failure(it)) }
                    } catch (error: Exception) {
                        callback(Result.failure(error))
                    }
                    return@fetch
                }
                val questionId = room.questionIds[index]
                database.reference.child("votes").child(code).child("r$index").get()
                    .addOnSuccessListener { voteSnapshot ->
                        val ballots = linkedMapOf<String, String>()
                        voteSnapshot.children.forEach { child ->
                            val voterUid = child.key ?: return@forEach
                            val vote = child.getValue(VoteRecord::class.java) ?: return@forEach
                            ballots[voterUid] = vote.targetUid
                        }
                        votesByQuestion[questionId] = ballots
                        fetchRound(index + 1)
                    }
                    .addOnFailureListener { callback(Result.failure(it)) }
            }
            fetchRound(0)
        }.addOnFailureListener { callback(Result.failure(it)) }
    }
}
