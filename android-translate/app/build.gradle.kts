import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 签名密钥与口令不入库（见 android-collector/HANDOVER.md）：
// 优先读本地的 keystore.properties，其次读环境变量 GAL_KEYSTORE_*，
// 都没有时退化为「无签名构建」（不会把密钥写死在仓库里）。密钥本体放 android-translate/release.keystore。
// 本例与采集 App 共用同一把密钥，保证两个 App 都能覆盖升级、网站可统一托管。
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
    namespace = "com.galreport.translate"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.galreport.translate"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "1.2"

        // ML Kit 的 OCR / 翻译原生库会为 4 种 CPU 架构各打包一份，全部保留会让 APK 体积翻好几倍。
        // 手机基本都是 ARM，这里只保留两种 ARM 架构（x86 仅用于 PC 模拟器，不需要）。
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }
    }

    // 只有始终用同一密钥签名，老用户才能「覆盖安装」升级，而不用先卸载。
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
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    // 端侧 OCR：日文文字识别（模型随 APK 一起打包，识别时不联网）。
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    // 端侧翻译：日 → 中（首次使用时下载约 30MB 语言模型，下载完成后即可离线翻译）。
    implementation("com.google.mlkit:translate:17.0.3")
}
