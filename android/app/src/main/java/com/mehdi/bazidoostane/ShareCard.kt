package com.mehdi.bazidoostane

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.util.Locale

fun shareTitleCard(context: Context, result: TitleResult, roomCode: String) {
    val width = 1080
    val height = 1350
    val espresso = Color.rgb(23, 18, 15) // #17120F
    val panelColor = Color.rgb(44, 34, 27) // #2C221B
    val gold = Color.rgb(224, 177, 91) // #E0B15B
    val cream = Color.rgb(247, 235, 221) // #F7EBDD

    val typeface = try {
        Typeface.createFromAsset(context.assets, "Vazirmatn-Regular.ttf")
    } catch (_: Exception) {
        Typeface.DEFAULT
    }

    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(espresso)

    val panelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = panelColor }
    canvas.drawRoundRect(RectF(56f, 56f, 1024f, 1294f), 38f, 38f, panelPaint)

    val accentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = gold }
    canvas.drawRoundRect(RectF(100f, 112f, 980f, 120f), 4f, 4f, accentPaint)

    fun value(vararg names: String): String? {
        val target = result as Any
        for (name in names) {
            val getterName = "get" + name.replaceFirstChar {
                if (it.isLowerCase()) it.titlecase(Locale.ROOT) else it.toString()
            }
            val methodValue = try {
                target.javaClass.methods.firstOrNull {
                    it.parameterTypes.isEmpty() &&
                        (it.name.equals(getterName, ignoreCase = true) || it.name.equals(name, ignoreCase = true))
                }?.invoke(target)
            } catch (_: Exception) {
                null
            }
            if (methodValue != null && methodValue.toString().isNotBlank()) {
                return methodValue.toString()
            }

            var current: Class<*>? = target.javaClass
            while (current != null) {
                val fieldValue = try {
                    current.getDeclaredField(name).apply { isAccessible = true }.get(target)
                } catch (_: Exception) {
                    null
                }
                if (fieldValue != null && fieldValue.toString().isNotBlank()) {
                    return fieldValue.toString()
                }
                current = current.superclass
            }
        }
        return null
    }

    fun drawRtlText(
        text: String,
        x: Float,
        y: Float,
        maxWidth: Int,
        textSize: Float,
        color: Int,
        bold: Boolean = false,
        maxLines: Int = 4
    ): Int {
        val textPaint = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
            this.color = color
            this.textSize = textSize
            this.typeface = if (bold) Typeface.create(typeface, Typeface.BOLD) else typeface
        }
        val layout = StaticLayout.Builder.obtain(text, 0, text.length, textPaint, maxWidth)
            .setAlignment(Layout.Alignment.ALIGN_OPPOSITE)
            .setTextDirection(TextDirectionHeuristics.RTL)
            .setIncludePad(false)
            .setMaxLines(maxLines)
            .build()
        canvas.save()
        canvas.translate(x, y)
        layout.draw(canvas)
        canvas.restore()
        return layout.height
    }

    val nickname = value("nickname", "playerNickname", "winnerNickname", "playerName", "name") ?: "—"
    val title = value("title", "titleText", "awardTitle", "resultTitle") ?: "—"
    val votes = value("votes", "voteCount", "votesCount", "voteTotal") ?: "—"
    val ballots = value("ballots", "ballotCount", "totalBallots", "totalVotes") ?: "—"
    val prompt = value("prompt", "question", "topic", "promptText") ?: "—"

    drawRtlText("لقب‌گذار", 100f, 150f, 880, 50f, gold, bold = true, maxLines = 1)
    drawRtlText("برندهٔ این دور", 100f, 250f, 880, 32f, cream, maxLines = 1)

    val nicknameHeight = drawRtlText(nickname, 100f, 310f, 880, 68f, cream, bold = true, maxLines = 2)
    val titleTop = 310f + nicknameHeight + 38f
    drawRtlText("عنوان", 100f, titleTop, 880, 27f, gold, bold = true, maxLines = 1)
    drawRtlText(title, 100f, titleTop + 48f, 880, 48f, cream, bold = true, maxLines = 3)

    val statsTop = 760f
    canvas.drawRoundRect(RectF(100f, statsTop, 980f, statsTop + 150f), 24f, 24f, accentPaint.apply { alpha = 35 })
    accentPaint.alpha = 255
    drawRtlText("رأی‌ها: $votes     برگه‌ها: $ballots", 130f, statsTop + 42f, 820, 34f, cream, bold = true, maxLines = 2)

    drawRtlText("موضوع", 100f, 970f, 880, 27f, gold, bold = true, maxLines = 1)
    drawRtlText(prompt, 100f, 1015f, 880, 34f, cream, maxLines = 4)

    canvas.drawRoundRect(RectF(100f, 1176f, 980f, 1180f), 2f, 2f, accentPaint)
    drawRtlText("کد اتاق: $roomCode", 100f, 1200f, 880, 29f, gold, bold = true, maxLines = 1)

    val sharedDir = File(context.cacheDir, "shared")
    if (!sharedDir.exists() && !sharedDir.mkdirs()) {
        bitmap.recycle()
        return
    }
    val imageFile = File(sharedDir, "title-card-${System.currentTimeMillis()}.png")
    try {
        FileOutputStream(imageFile).use { output ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
            output.flush()
        }
    } catch (_: Exception) {
        bitmap.recycle()
        return
    } finally {
        if (!bitmap.isRecycled) bitmap.recycle()
    }

    try {
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            imageFile
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(shareIntent, "اشتراک‌گذاری کارت عنوان")
        if (context !is android.app.Activity) chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(chooser)
    } catch (_: Exception) {
        // Sharing may be unavailable if FileProvider is not configured by the host app.
    }
}
