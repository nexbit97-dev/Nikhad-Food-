package com.nikhadfood.App

/**
 * Central configuration for the Nikhad Food Android app.
 *
 * AdMob auto-configuration rule (no separate ENABLE_ADMOB switch needed):
 * - Leave ADMOB_APP_ID empty ("") to disable AdMob completely (zero SDK init, zero ad space).
 * - Set ADMOB_APP_ID to enable AdMob automatically on the next Gradle sync/build.
 * - Banner ads are enabled only when both ADMOB_APP_ID and ADMOB_BANNER_AD_UNIT_ID are non-empty.
 * - Interstitial ads are enabled only when both ADMOB_APP_ID and ADMOB_INTERSTITIAL_AD_UNIT_ID are non-empty.
 */
object Config {
    const val WEBSITE_URL = "https://nikhad-food.ai.studio/"
    // Replace with the live HTTPS website URL to load inside the native WebView.
    // Expected format: https://your-domain.com/
    // Current AI Studio shared web app URL (alternative):
    // https://ais-pre-ocgqc5xfin4hywll24joo5-1062344582070.asia-northeast1.run.app/
    // This value must not be empty in a normal build.

    const val ADMOB_APP_ID = ""
    // Optional: replace with your AdMob App ID.
    // Expected format: ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY
    // Official Google test ID: ca-app-pub-3940256099942544~3347511713
    // Leave empty to disable AdMob completely (zero SDK dependency and zero manifest metadata).

    const val ADMOB_BANNER_AD_UNIT_ID = ""
    // Optional: replace with your Adaptive Banner Ad Unit ID.
    // Expected format: ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY
    // Official Google test ID: ca-app-pub-3940256099942544/9214589741
    // Leave empty to disable banner ads completely (WebView uses full height).

    const val ADMOB_INTERSTITIAL_AD_UNIT_ID = ""
    // Optional: replace with your Interstitial Ad Unit ID.
    // Expected format: ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY
    // Official Google test ID: ca-app-pub-3940256099942544/1033173712
    // Leave empty to disable interstitial ads completely.

    const val INTERSTITIAL_INTERVAL_SECONDS = 600L
    // Minimum cooldown between interstitial ad impressions, in seconds.
    // Expected format: positive whole number (default: 600 seconds = 10 minutes).
    // Ignored when ADMOB_INTERSTITIAL_AD_UNIT_ID is empty.

    const val ADMOB_TEST_MODE = true
    // Set true during development/testing.
    // Set false only when publishing with your own production AdMob IDs.
    // Expected format: true or false.

    const val APP_USER_AGENT_TAG = "NikhadFoodAndroid/1.0.0"
    // Optional custom suffix appended to the WebView User-Agent header.
    // Expected format: plain ASCII token without spaces or control characters.
}
