# Nikhad Food — Native Android Studio Project (Kotlin)

Production-ready native Android WebView application project for **Nikhad Food**, written in Kotlin with AndroidX, Gradle Kotlin DSL, modern SplashScreen API, pull-to-refresh, top progress bar, native offline/error screen, runtime permissions, file upload + camera capture, predictive back navigation, strict HTTPS security, and automatic zero-overhead optional AdMob support.

---

## Application Details

| Setting | Value |
| --- | --- |
| App Name | **Nikhad Food** |
| Application ID / Package | `com.nikhadfood.App` |
| Version Name | `1.0.0` |
| Version Code | `1` |
| Live Website URL | `https://nikhad-food.ai.studio/` |
| Alternative Shared URL | `https://ais-pre-ocgqc5xfin4hywll24joo5-1062344582070.asia-northeast1.run.app/` |
| Language & Stack | Kotlin 2.0.21, AndroidX, Gradle Kotlin DSL (AGP 8.7.3) |
| SDK Levels | `minSdk = 24`, `compileSdk = 35`, `targetSdk = 35` |
| Default AdMob Mode | **NO ADS** (completely disabled when `ADMOB_APP_ID = ""`) |

---

## Project Structure

```text
android-app/
├── settings.gradle.kts
├── build.gradle.kts
├── gradle.properties
├── gradlew / gradlew.bat
├── gradle/wrapper/gradle-wrapper.properties
├── keystore.properties.example
├── output/                                  # Ready for Release.APK & Release.AAB
├── README.md
└── app/
    ├── build.gradle.kts                     # Auto-detects AdMob from Config.kt + secure signing
    ├── proguard-rules.pro                   # R8/ProGuard rules
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml          # HTTPS-only, FileProvider, predictive back
        │   ├── java/com/nikhadfood/App/
        │   │   ├── Config.kt                # Centralized URL & optional AdMob config
        │   │   └── MainActivity.kt          # WebView, WebChromeClient, permissions, error UI
        │   └── res/
        │       ├── layout/activity_main.xml
        │       ├── drawable/                # splash_logo.png, progress bar, animated retry button
        │       ├── animator/                # retry_button_press.xml
        │       ├── mipmap-anydpi-v26/       # Adaptive launcher icons
        │       ├── mipmap-{mdpi..xxxhdpi}/  # Multi-density official Nikhad Food icons
        │       ├── values/, values-night/, values-v27/, values-v31/
        │       └── xml/                     # network_security_config, file_paths, data_extraction_rules
        ├── noAds/java/com/nikhadfood/App/Admob.kt      # No-op stub (default when no AdMob ID)
        └── withAds/
            ├── AndroidManifest.xml                     # Reference manifest overlay
            └── java/com/nikhadfood/App/Admob.kt        # Full adaptive banner + interstitial controller
```

---

## Android Studio & Gradle Setup

1. Open **Android Studio** (Ladybug / 2024.2+ recommended).
2. Choose **Open** and select the `android-app/` folder.
3. Let Android Studio sync Gradle (it automatically downloads Gradle `8.11.1` and generates `gradle/wrapper/gradle-wrapper.jar` if missing).
   - From CLI (once Gradle is installed): run `gradle wrapper --gradle-version 8.11.1` once inside `android-app/`.
4. Verify `Config.kt` contains the live HTTPS URL you want to load:
   ```kotlin
   const val WEBSITE_URL = "https://nikhad-food.ai.studio/"
   ```
   *(If deploying directly against the AI Studio shared preview URL, swap in `https://ais-pre-ocgqc5xfin4hywll24joo5-1062344582070.asia-northeast1.run.app/`.)*

> **Build Validation Note:** This web workspace container does not include `java`, `gradle`, or the Android SDK (`ANDROID_HOME`). Please run the initial Gradle sync and compilation inside Android Studio or a CI runner with Android SDK 35 installed.

---

## Debug Build

Inside Android Studio: click **Run ▶** on an emulator or physical Android device (Android 7.0 / API 24+).

From terminal:
```bash
./gradlew assembleDebug
```

---

## Optional AdMob Configuration

> **If AdMob information is provided, AdMob will be configured.**
> **If AdMob information is not provided, AdMob will remain disabled and the application will work normally.**

There is **no separate `ENABLE_ADMOB` switch**. `app/build.gradle.kts` automatically reads `app/src/main/java/com/nikhadfood/App/Config.kt`:

| Mode | `ADMOB_APP_ID` | `ADMOB_BANNER_AD_UNIT_ID` | `ADMOB_INTERSTITIAL_AD_UNIT_ID` |
| --- | --- | --- | --- |
| **NO ADS (default)** | `""` | `""` | `""` |
| **BANNER ONLY** | supplied | supplied | `""` |
| **INTERSTITIAL ONLY** | supplied | `""` | supplied |
| **BANNER + INTERSTITIAL** | supplied | supplied | supplied |

When `ADMOB_APP_ID` is empty:
- `play-services-ads` is **not** added as a dependency.
- `com.google.android.gms.ads.APPLICATION_ID` metadata is **not** added to `AndroidManifest.xml`.
- No Mobile Ads initialization runs, no ad requests happen, and the banner container stays `GONE` (`0dp` height).

When `ADMOB_APP_ID` is non-empty:
- `play-services-ads:23.6.0` is automatically included on the next Gradle sync.
- `com.google.android.gms.ads.APPLICATION_ID` is automatically merged into the generated manifest.
- `src/withAds/java/com/nikhadfood/App/Admob.kt` initializes AdMob, loads the bottom adaptive banner (if configured), and preloads/throttles interstitials every `INTERSTITIAL_INTERVAL_SECONDS` (default `600L` seconds).

### Official Google Test IDs (Testing Only!)

Do **not** ship test IDs in production monetization builds. Replace them with your own AdMob production IDs and set `ADMOB_TEST_MODE = false` before releasing:

- **Test App ID:** `ca-app-pub-3940256099942544~3347511713`
- **Test Banner Ad Unit ID:** `ca-app-pub-3940256099942544/9214589741`
- **Test Interstitial Ad Unit ID:** `ca-app-pub-3940256099942544/1033173712`

No edits to `MainActivity.kt` or `Admob.kt` are ever required.

---

## Secure Release Signing (External Keystore)

Private signing credentials are **never** stored inside Kotlin source, Gradle scripts, `AndroidManifest.xml`, resources, `README.md`, or the project ZIP.

Keep your release keystore **outside** the project directory. Recommended location:

```text
~/.petgift-signing/pet-release.keystore
Alias: pet-release
```

Create a keystore once (if you do not already have one):
```bash
mkdir -p ~/.petgift-signing
keytool -genkeypair -v \
  -keystore ~/.petgift-signing/pet-release.keystore \
  -alias pet-release \
  -keyalg RSA -keysize 2048 -validity 10000
```

Provide signing credentials via either:
1. A git-ignored `android-app/keystore.properties` copied from `keystore.properties.example`, **or**
2. Environment variables:
   ```bash
   export RELEASE_STORE_FILE="$HOME/.petgift-signing/pet-release.keystore"
   export RELEASE_STORE_PASSWORD="YOUR_STORE_PASSWORD"
   export RELEASE_KEY_ALIAS="pet-release"
   export RELEASE_KEY_PASSWORD="YOUR_KEY_PASSWORD"
   ```

The same external keystore works for both **APK** and **AAB** builds.

---

## Release APK & AAB Builds

The empty `output/` directory is prepared for your final signed outputs (`output/Release.APK` and `output/Release.AAB`).

```bash
# Release APK
./gradlew clean assembleRelease
# Output: app/build/outputs/apk/release/app-release.apk -> copy to output/Release.APK

# Release AAB (Google Play)
./gradlew clean bundleRelease
# Output: app/build/outputs/bundle/release/app-release.aab -> copy to output/Release.AAB
```

---

## WebView Security & Permissions

- **HTTPS-only:** `usesCleartextTraffic="false"` and `network_security_config.xml` block plain HTTP and trust system CAs only.
- **Strict SSL validation:** `onReceivedSslError` always calls `handler.cancel()` and displays a native security error screen—never calls `proceed()`.
- **No unsafe JS bridges:** Zero `addJavascriptInterface` hooks and `MIXED_CONTENT_NEVER_ALLOW`.
- **Safe external intents:** Supports `tel:`, `mailto:`, `sms:`, `whatsapp:`, `wa.me`, and sanitized `intent://` links; blocks `javascript:`, `file:`, and `data:` schemes.
- **Runtime permissions (on-demand only):**
  - `INTERNET` / `ACCESS_NETWORK_STATE` (always required)
  - `CAMERA` / `RECORD_AUDIO` / `MODIFY_AUDIO_SETTINGS` (requested only when the site uses profile camera capture or AI voice calling)
  - `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` (requested only when the site prompts for geolocation)
  - All hardware features are marked `required="false"` so every Android phone can install the app.
- **Zero legacy storage permissions:** HTML uploads use Android's modern `ACTION_GET_CONTENT` / `ACTION_CHOOSER` picker and `FileProvider` for camera capture inside internal cache.

---

## Troubleshooting

- **Missing `gradle-wrapper.jar`:** Open `android-app/` once in Android Studio or run `gradle wrapper --gradle-version 8.11.1`.
- **Google Sign-In / Auth inside WebView:** Ensure your live HTTPS domain and any Android/WebView origins are listed under **Firebase Console → Authentication → Settings → Authorized domains**. Note that Google blocks some embedded WebView OAuth flows by policy; if Google displays `disallowed_useragent`, use Email/Password login or migrate Google Sign-In to native Credential Manager / Chrome Custom Tabs.
- **Blank white page or "No Internet Connection":** Confirm `Config.WEBSITE_URL` starts with `https://` and loads cleanly in mobile Chrome.
- **AdMob crash after enabling ads:** Verify `ADMOB_APP_ID` uses `~` (`ca-app-pub-XXXX~YYYY`) and ad unit IDs use `/` (`ca-app-pub-XXXX/YYYY`).
