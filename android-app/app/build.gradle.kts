import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Auto-detect AdMob configuration directly from Config.kt (no separate ENABLE_ADMOB flag needed).
fun readConfigConst(name: String): String {
    val configFile = file("src/main/java/com/nikhadfood/App/Config.kt")
    if (!configFile.exists()) return ""
    val pattern = Regex("""const\s+val\s+$name\s*=\s*"([^"]*)"""")
    return pattern.find(configFile.readText())?.groupValues?.getOrNull(1)?.trim().orEmpty()
}

val admobAppId = readConfigConst("ADMOB_APP_ID")
val admobEnabled = admobAppId.isNotEmpty()

// Load optional external signing credentials safely (never hardcoded).
val keystoreProps = Properties()
val keystorePropsFile = rootProject.file("keystore.properties")
if (keystorePropsFile.exists()) {
    keystorePropsFile.inputStream().use { keystoreProps.load(it) }
}

fun signingValue(propKey: String, envKey: String): String? {
    return (keystoreProps.getProperty(propKey)
        ?: System.getenv(envKey)
        ?: (project.findProperty(envKey) as String?))
        ?.trim()
        ?.takeIf { it.isNotEmpty() }
}

val releaseStoreFilePath = signingValue("storeFile", "RELEASE_STORE_FILE")
val releaseStorePassword = signingValue("storePassword", "RELEASE_STORE_PASSWORD")
val releaseKeyAlias = signingValue("keyAlias", "RELEASE_KEY_ALIAS")
val releaseKeyPassword = signingValue("keyPassword", "RELEASE_KEY_PASSWORD")
val hasReleaseSigning =
    releaseStoreFilePath != null &&
        file(releaseStoreFilePath).exists() &&
        releaseStorePassword != null &&
        releaseKeyAlias != null &&
        releaseKeyPassword != null

val mergedAdmobManifestFile = layout.buildDirectory.file("generated/admob/AndroidManifest.xml")
if (admobEnabled) {
    val baseManifest = file("src/main/AndroidManifest.xml").readText()
    val safeAppId = admobAppId
        .replace("&", "&amp;")
        .replace("\"", "&quot;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    val metaTag = """        <meta-data
            android:name="com.google.android.gms.ads.APPLICATION_ID"
            android:value="$safeAppId" />
    </application>"""
    val outFile = mergedAdmobManifestFile.get().asFile
    outFile.parentFile.mkdirs()
    outFile.writeText(baseManifest.replace("</application>", metaTag))
}

android {
    namespace = "com.nikhadfood.App"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.nikhadfood.App"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        manifestPlaceholders["admobAppId"] = admobAppId
    }

    sourceSets {
        getByName("main") {
            if (admobEnabled) {
                java.srcDir("src/withAds/java")
                manifest.srcFile(mergedAdmobManifestFile.get().asFile)
            } else {
                java.srcDir("src/noAds/java")
                manifest.srcFile("src/main/AndroidManifest.xml")
            }
        }
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseStoreFilePath!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        debug {
            isMinifyEnabled = false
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
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.constraintlayout:constraintlayout:2.2.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("com.google.android.material:material:1.12.0")

    // Include Google Mobile Ads SDK ONLY when ADMOB_APP_ID is configured in Config.kt
    if (admobEnabled) {
        implementation("com.google.android.gms:play-services-ads:23.6.0")
    }
}
