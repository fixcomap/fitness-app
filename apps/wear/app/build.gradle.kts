plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Firma: la Wearable Data Layer solo conecta apps con el mismo applicationId y la misma firma que la del celu.
// Con estas variables (la keystore de EAS: `eas credentials -p android`), debug y release se firman con ella;
// sin ellas, debug usa la de debug (no se conecta con un build de EAS) y release queda sin firmar.
val keystore = System.getenv("RELOJ_KEYSTORE")?.takeIf { it.isNotBlank() }

android {
    namespace = "com.fixcomap.unamas.wear"
    compileSdk = 35

    defaultConfig {
        // El mismo que la app del celu (apps/mobile/app.json): es una sola ficha en Play.
        applicationId = "com.fixcomap.unamas"
        minSdk = 30
        targetSdk = 35
        // Rango propio, lejos de los del celu (EAS los numera desde 1): -PversionCode=1000002, etc.
        versionCode = (project.findProperty("versionCode") as String?)?.toInt() ?: 1_000_001
        versionName = "1.0.0"
    }

    signingConfigs {
        if (keystore != null) {
            create("unamas") {
                storeFile = file(keystore)
                storePassword = System.getenv("RELOJ_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("RELOJ_KEY_ALIAS")
                keyPassword = System.getenv("RELOJ_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            if (keystore != null) signingConfig = signingConfigs.getByName("unamas")
        }
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (keystore != null) signingConfig = signingConfigs.getByName("unamas")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.wear.compose:compose-material:1.4.1")
    implementation("androidx.wear.compose:compose-foundation:1.4.1")
    implementation("com.google.android.gms:play-services-wearable:19.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    testImplementation("junit:junit:4.13.2")
    // org.json de Android no funciona en los tests locales (es un stub): la real.
    testImplementation("org.json:json:20240303")
}
