package com.mehdi.bazidoostane

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.delay

private val Espresso = Color(0xFF17120F)
private val Panel = Color(0xFF241C17)
private val Gold = Color(0xFFE0B15B)
private val Cream = Color(0xFFF7EBDD)

@Composable
fun HostApp(repo: GameRepository) {
    var uid by remember { mutableStateOf("") }
    var roomCode by remember { mutableStateOf("") }
    var room by remember { mutableStateOf<Room?>(null) }
    var players by remember { mutableStateOf<List<Pair<String, Player>>>(emptyList()) }
    var results by remember { mutableStateOf<List<TitleResult>>(emptyList()) }
    var voteCount by remember { mutableStateOf(0) }
    var hasVoted by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var nickname by remember { mutableStateOf("") }
    var packId by remember { mutableStateOf("friends") }
    var questionCount by remember { mutableStateOf(10) }
    var duration by remember { mutableStateOf(30) }
    var secondsLeft by remember { mutableStateOf(0L) }
    val colors = darkColorScheme(
        primary = Gold,
        onPrimary = Espresso,
        secondary = Gold,
        background = Espresso,
        surface = Panel,
        onBackground = Cream,
        onSurface = Cream,
        error = Color(0xFFFF8A80)
    )

    LaunchedEffect(Unit) {
        busy = true
        repo.signIn { signInResult ->
            signInResult.onSuccess { uid = it }.onFailure { error = it.message ?: "ورود انجام نشد. دوباره تلاش کنید." }
            busy = false
        }
    }

    DisposableEffect(roomCode) {
        if (roomCode.isBlank()) {
            onDispose { }
        } else {
            val stopRoom = repo.observeRoom(roomCode) { updatedRoom -> room = updatedRoom }
            val stopPlayers = repo.observePlayers(roomCode) { updatedPlayers -> players = updatedPlayers }
            val stopResults = repo.observeResults(roomCode) { updatedResults -> results = updatedResults }
            onDispose {
                stopRoom()
                stopPlayers()
                stopResults()
            }
        }
    }

    DisposableEffect(roomCode, room?.roundKey, room?.status) {
        val currentCode = roomCode
        val currentRoundKey = room?.roundKey
        if (currentCode.isBlank() || room?.status != "voting" || currentRoundKey == null) {
            onDispose { }
        } else {
            val stopVotes = repo.observeVoteProgress(currentCode, currentRoundKey) { count ->
                voteCount = count
            }
            onDispose { stopVotes() }
        }
    }

    LaunchedEffect(room?.roundKey) {
        hasVoted = false
    }

    LaunchedEffect(room?.status, room?.deadlineAt, room?.roundKey, uid) {
        val activeRoom = room
        if (activeRoom?.status == "voting") {
            while (true) {
                val remaining = ((activeRoom.deadlineAt - System.currentTimeMillis()) / 1000L).coerceAtLeast(0L)
                secondsLeft = remaining
                if (remaining <= 0L) break
                delay(250L)
            }
            if (uid.isNotBlank() && uid == activeRoom.hostUid && room?.roundKey == activeRoom.roundKey) {
                repo.advanceIfDue(roomCode) { }
            }
        } else {
            secondsLeft = 0L
        }
    }

    MaterialTheme(colorScheme = colors) {
        Surface(modifier = Modifier.fillMaxSize(), color = Espresso, contentColor = Cream) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text("بازی‌دوستانه", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Gold)
                    Spacer(Modifier.weight(1f))
                    if (roomCode.isNotBlank()) {
                        Button(
                            onClick = {
                                roomCode = ""
                                room = null
                                players = emptyList()
                                results = emptyList()
                                error = null
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Panel, contentColor = Cream)
                        ) { Text("بازگشت") }
                    }
                }

                error?.let {
                    Card(colors = CardDefaults.cardColors(containerColor = Panel)) {
                        Text(it, modifier = Modifier.padding(14.dp), color = MaterialTheme.colorScheme.error)
                    }
                }

                val activeRoom = room
                when {
                    roomCode.isBlank() || activeRoom == null -> HomeScreen(
                        nickname = nickname,
                        onNicknameChange = { nickname = it },
                        packId = packId,
                        onPackChange = { packId = it },
                        questionCount = questionCount,
                        onQuestionCountChange = { questionCount = it },
                        duration = duration,
                        onDurationChange = { duration = it },
                        busy = busy,
                        onCreate = {
                            if (nickname.isBlank()) {
                                error = "نام خود را وارد کنید."
                            } else if (uid.isBlank()) {
                                error = "در حال اتصال؛ کمی صبر کنید."
                            } else {
                                busy = true
                                error = null
                                repo.createRoom(nickname.trim(), packId, questionCount, duration) { createResult ->
                                    busy = false
                                    createResult.onSuccess { roomCode = it }
                                        .onFailure { error = it.message ?: "ساخت اتاق انجام نشد. دوباره تلاش کنید." }
                                }
                            }
                        }
                    )
                    activeRoom?.status == "lobby" -> LobbyScreen(
                        code = roomCode,
                        players = players,
                        isHost = uid == activeRoom!!.hostUid,
                        busy = busy,
                        onStart = {
                            busy = true
                            error = null
                            repo.startGame(roomCode) {
                                busy = false
                            }
                        }
                    )
                    activeRoom?.status == "voting" -> VotingScreen(
                        repo = repo,
                        room = activeRoom!!,
                        roomCode = roomCode,
                        uid = uid,
                        players = players,
                        voteCount = voteCount,
                        hasVoted = hasVoted,
                        secondsLeft = secondsLeft,
                        busy = busy,
                        onVote = { targetUid ->
                            if (!hasVoted && !busy) {
                                busy = true
                                error = null
                                repo.submitVote(roomCode, activeRoom!!.roundKey, targetUid) { voteResult ->
                                    busy = false
                                    voteResult.onSuccess { hasVoted = true }
                                        .onFailure { error = it.message ?: "ثبت رأی انجام نشد. دوباره تلاش کنید." }
                                }
                            }
                        }
                    )
                    activeRoom?.status == "results" -> ResultsScreen(results = results, code = roomCode)
                    else -> Card(colors = CardDefaults.cardColors(containerColor = Panel)) {
                        Text("وضعیت اتاق در حال به‌روزرسانی است…", modifier = Modifier.padding(18.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeScreen(
    nickname: String,
    onNicknameChange: (String) -> Unit,
    packId: String,
    onPackChange: (String) -> Unit,
    questionCount: Int,
    onQuestionCountChange: (Int) -> Unit,
    duration: Int,
    onDurationChange: (Int) -> Unit,
    busy: Boolean,
    onCreate: () -> Unit
) {
    SectionTitle("ساخت اتاق بازی")
    OutlinedTextField(
        value = nickname,
        onValueChange = onNicknameChange,
        label = { Text("نام شما") },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true
    )
    SectionTitle("دسته‌بندی پرسش‌ها")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("friends" to "دوستان", "family" to "خانواده", "travel" to "سفر").forEach { (id, label) ->
            ChoiceChip(label = label, selected = packId == id, onClick = { onPackChange(id) })
        }
    }
    SectionTitle("تعداد پرسش‌ها")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(5, 10, 15, 20).forEach { count ->
            ChoiceChip("$count", questionCount == count) { onQuestionCountChange(count) }
        }
    }
    SectionTitle("زمان هر دور (ثانیه)")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(20, 30, 45, 60).forEach { value ->
            ChoiceChip("$value", duration == value) { onDurationChange(value) }
        }
    }
    Button(
        onClick = onCreate,
        enabled = !busy,
        modifier = Modifier.fillMaxWidth().height(54.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Espresso)
    ) { Text(if (busy) "لطفاً صبر کنید…" else "ساخت اتاق", fontWeight = FontWeight.Bold) }
}

@Composable
private fun LobbyScreen(
    code: String,
    players: List<Pair<String, Player>>,
    isHost: Boolean,
    busy: Boolean,
    onStart: () -> Unit
) {
    SectionTitle("اتاق انتظار")
    val qrBitmap = remember(code) { createQrBitmap("${BuildConfig.GUEST_WEB_URL}?room=$code") }
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Panel),
        shape = RoundedCornerShape(20.dp)
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            qrBitmap?.let {
                Image(bitmap = it.asImageBitmap(), contentDescription = "کد QR اتاق", modifier = Modifier.size(200.dp))
                Spacer(Modifier.height(12.dp))
            }
            Text("کد اتاق", color = Cream)
            Text(code, style = MaterialTheme.typography.headlineMedium, color = Gold, fontWeight = FontWeight.Bold)
        }
    }
    SectionTitle("بازیکنان (${players.size})")
    Card(colors = CardDefaults.cardColors(containerColor = Panel), modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (players.isEmpty()) Text("هنوز بازیکنی وارد نشده است.", color = Cream)
            players.forEach { PlayerRow(it) }
        }
    }
    if (isHost) {
        Button(
            onClick = onStart,
            enabled = players.size >= 3 && !busy,
            modifier = Modifier.fillMaxWidth().height(54.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Espresso)
        ) { Text(if (busy) "در حال شروع…" else "شروع بازی", fontWeight = FontWeight.Bold) }
        if (players.size < 3) Text("برای شروع، دست‌کم ۳ بازیکن لازم است.", color = Cream)
    } else {
        Text("منتظر شروع بازی توسط میزبان باشید.", color = Cream)
    }
}

@Composable
private fun VotingScreen(
    repo: GameRepository,
    room: Room,
    roomCode: String,
    uid: String,
    players: List<Pair<String, Player>>,
    voteCount: Int,
    hasVoted: Boolean,
    secondsLeft: Long,
    busy: Boolean,
    onVote: (String) -> Unit
) {
    val questionId = room.questionIds.getOrNull(room.questionIndex)
    val prompt = remember(room.packId, questionId) {
        val questions = repo.loadQuestions(room.packId)
        questions.firstOrNull { it.id == questionId }?.prompt ?: "پرسشی برای این دور پیدا نشد."
    }
    SectionTitle("رأی‌گیری")
    Card(colors = CardDefaults.cardColors(containerColor = Panel), modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(prompt, style = MaterialTheme.typography.titleLarge, color = Cream, fontWeight = FontWeight.SemiBold)
            Text("زمان باقی‌مانده: $secondsLeft ثانیه", color = Gold)
            Text("رأی ثبت‌شده: $voteCount", color = Cream)
        }
    }
    if (hasVoted) {
        Text("رأی شما ثبت شد.", color = Gold, fontWeight = FontWeight.Bold)
    } else {
        SectionTitle("به چه کسی می‌خورد؟")
        players.filter { it.first != uid }.forEach { player ->
            Button(
                onClick = { onVote(player.first) },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = Panel, contentColor = Cream)
            ) {
                Text(player.second.nickname)
            }
        }
    }
}

@Composable
private fun ResultsScreen(results: List<TitleResult>, code: String) {
    val context = LocalContext.current
    SectionTitle("نتایج بازی")
    if (results.isEmpty()) {
        Text("نتایج هنوز آماده نیست.", color = Cream)
    } else {
        results.forEach { result ->
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = Panel),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(result.nickname, color = Gold, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(result.title, color = Cream, style = MaterialTheme.typography.headlineSmall)
                    Text(result.prompt, color = Cream)
                    Text("${result.votes} از ${result.ballots} رأی", color = Gold)
                    Button(
                        onClick = { shareTitleCard(context, result, code) },
                        colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Espresso)
                    ) { Text("اشتراک‌گذاری کارت") }
                }
            }
        }
    }
}

@Composable
private fun ChoiceChip(label: String, selected: Boolean, onClick: () -> Unit) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = { Text(label) },
        colors = androidx.compose.material3.FilterChipDefaults.filterChipColors(
            selectedContainerColor = Gold,
            selectedLabelColor = Espresso,
            containerColor = Panel,
            labelColor = Cream
        )
    )
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleMedium, color = Gold, fontWeight = FontWeight.Bold)
}

@Composable
private fun PlayerRow(entry: Pair<String, Player>) {
    Row(
        modifier = Modifier.fillMaxWidth().background(Espresso, RoundedCornerShape(12.dp)).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(entry.second.nickname, color = Cream)
        Spacer(Modifier.weight(1f))
        Text("●", color = Gold)
    }
}

private fun createQrBitmap(content: String): Bitmap? = try {
    val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, 512, 512)
    val bitmap = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888)
    for (x in 0 until 512) {
        for (y in 0 until 512) {
            bitmap.setPixel(x, y, if (matrix[x, y]) AndroidColor.BLACK else AndroidColor.WHITE)
        }
    }
    bitmap
} catch (_: Exception) {
    null
}
