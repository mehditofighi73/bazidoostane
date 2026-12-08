package com.mehdi.bazidoostane

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

object FirebaseSetup {
    fun isConfigured(): Boolean {
        val values = listOf(
            BuildConfig.FIREBASE_API_KEY,
            BuildConfig.FIREBASE_APP_ID,
            BuildConfig.FIREBASE_PROJECT_ID,
            BuildConfig.FIREBASE_DATABASE_URL,
            BuildConfig.FIREBASE_SENDER_ID
        )
        return values.all { it.isNotBlank() && !it.startsWith("YOUR_") }
    }

    fun initialize(context: Context): FirebaseApp? {
        if (!isConfigured()) return null

        val options = FirebaseOptions.Builder()
            .setApiKey(BuildConfig.FIREBASE_API_KEY)
            .setApplicationId(BuildConfig.FIREBASE_APP_ID)
            .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
            .setDatabaseUrl(BuildConfig.FIREBASE_DATABASE_URL)
            .setGcmSenderId(BuildConfig.FIREBASE_SENDER_ID)
            .build()

        return FirebaseApp.initializeApp(context, options)
    }
}
