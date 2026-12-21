plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.galreport.collector"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.galreport.collector"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "1.2"
    }

    // 固定签名密钥（故意纳入版本库，见 android-collector/HANDOVER.md）：
    // 只有始终用同一个密钥签名，老用户才能「覆盖安装」升级，而不用先卸载。
    // 密钥丢失 = 以后所有版本都无法覆盖升级，所以务必不要删。
    signingConfigs {
        create("release") {
            storeFile = rootProject.file("release.keystore")
            storePassword = "galcollector2026"
            keyAlias = "galcollector"
            keyPassword = "galcollector2026"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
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
