package com.nikhadfood.App

import android.app.Activity
import android.view.View
import android.widget.FrameLayout

/**
 * No-op AdMob implementation automatically selected when Config.ADMOB_APP_ID is empty.
 * Zero Google Mobile Ads SDK calls, zero ad requests, and zero reserved banner space.
 */
class Admob(@Suppress("UNUSED_PARAMETER") private val activity: Activity) {

    fun initialize(@Suppress("UNUSED_PARAMETER") bannerContainer: FrameLayout) {
        bannerContainer.visibility = View.GONE
    }

    fun onPageTransition() {
        // AdMob disabled — no interstitials loaded or shown.
    }

    fun onResume() {
        // No-op when AdMob is disabled.
    }

    fun onPause() {
        // No-op when AdMob is disabled.
    }

    fun onDestroy() {
        // No-op when AdMob is disabled.
    }
}
