plugins { id("com.android.application"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose") }
fun cfg(name: String): String = (providers.gradleProperty(name).orNull ?: System.getenv(name) ?: "").replace("\\", "\\\\").replace("\"", "\\\"")
android {
    namespace = "com.mehdi.bazidoostane"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.mehdi.bazidoostane"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "FIREBASE_API_KEY", "\"${cfg("FIREBASE_API_KEY")}\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"${cfg("FIREBASE_APP_ID")}\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${cfg("FIREBASE_PROJECT_ID")}\"")
        buildConfigField("String", "FIREBASE_DATABASE_URL", "\"${cfg("FIREBASE_DATABASE_URL")}\"")
        buildConfigField("String", "FIREBASE_SENDER_ID", "\"${cfg("FIREBASE_SENDER_ID")}\"")
        val projectId = cfg("FIREBASE_PROJECT_ID")
        val guestUrl = cfg("GUEST_WEB_URL").ifBlank { if (projectId.isNotBlank()) "https://$projectId.web.app/" else "https://YOUR_FIREBASE_PROJECT_ID.web.app/" }
        buildConfigField("String", "GUEST_WEB_URL", "\"$guestUrl\"")
    }
    buildTypes { getByName("release") { signingConfig = signingConfigs.getByName("debug"); isMinifyEnabled = false } }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.02.00"))
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("com.google.firebase:firebase-auth:23.2.0")
    implementation("com.google.firebase:firebase-database:21.0.0")
    implementation("com.google.zxing:core:3.5.3")
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
}
