plugins {
    id("com.android.application") version "8.13.2"
    id("org.jetbrains.kotlin.android") version "2.2.20"
    id("org.jetbrains.kotlin.plugin.serialization") version "2.2.20"
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.20"
}

android {
    namespace = "football.blindside.android"
    compileSdk { version = release(36) { minorApiLevel = 1 } }
    buildToolsVersion = "36.1.0"

    defaultConfig {
        applicationId = "football.blindside.android"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    flavorDimensions += "environment"
    productFlavors {
        listOf("development", "verification", "pilot", "reviewer").forEach { stage ->
            create(stage) {
                dimension = "environment"
                applicationIdSuffix = "." + stage
                resValue("string", "app_name", "Blindside · " + stage)
                val localPort = mapOf("development" to 4310, "verification" to 4311)[stage]
                val address = providers.gradleProperty("blindside." + stage + ".origin").orNull
                    ?: localPort?.let { "http://127.0.0.1:" + it }.orEmpty()
                require(address.isEmpty() || address.startsWith("https://") || address == "http://127.0.0.1:" + localPort)
                buildConfigField("String", "SERVICE_URL", "\"" + address + "\"")
            }
        }
    }
    sourceSets["main"].java.srcDir("../contracts")
    buildFeatures { compose = true; buildConfig = true }
    val keystore = providers.environmentVariable("BLINDSIDE_ANDROID_KEYSTORE").orNull
    if (keystore != null) {
        signingConfigs.create("distribution") {
            storeFile = file(keystore)
            storePassword = providers.environmentVariable("BLINDSIDE_ANDROID_STORE_PASSWORD").get()
            keyAlias = providers.environmentVariable("BLINDSIDE_ANDROID_KEY_ALIAS").get()
            keyPassword = providers.environmentVariable("BLINDSIDE_ANDROID_KEY_PASSWORD").get()
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("distribution")
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}
dependencies {
    implementation("com.google.firebase:firebase-messaging:24.1.2")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3:1.3.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7")
}
