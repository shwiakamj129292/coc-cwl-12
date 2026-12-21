import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 签名密钥与口令不入库（见 android-collector/HANDOVER.md）：
// 优先读本地的 android-collector/keystore.properties，其次读环境变量 GAL_KEYSTORE_*，
// 都没有时退化为「无签名构建」（不会把密钥写死在仓库里）。密钥本体放 android-collector/release.keystore。
val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) keystorePropsFile.inputStream().use { load(it) }
}
fun signingValue(key: String, env: String): String? =
    (keystoreProps.getProperty(key) ?: System.getenv(env))?.takeIf { it.isNotBlank() }

val releaseStoreFile = rootProject.file("release.keystore")
val releaseSigningAvailable =
    releaseStoreFile.exists() && signingValue("storePassword", "GAL_KEYSTORE_STORE_PASSWORD") != null

android {
    namespace = "com.galreport.collector"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.galreport.collector"
        minSdk = 26
        targetSdk = 34
        versionCode = 7
        versionName = "1.6"
    }

    // 只有始终用同一密钥签名，老用户才能「覆盖安装」升级，而不用先卸载。
    // 密钥/口令不再入库：本地用 keystore.properties + release.keystore，CI 用环境变量。
    signingConfigs {
        if (releaseSigningAvailable) {
            create("release") {
                storeFile = releaseStoreFile
                storePassword = signingValue("storePassword", "GAL_KEYSTORE_STORE_PASSWORD")
                keyAlias = signingValue("keyAlias", "GAL_KEYSTORE_KEY_ALIAS") ?: "galcollector"
                keyPassword = signingValue("keyPassword", "GAL_KEYSTORE_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (releaseSigningAvailable) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
