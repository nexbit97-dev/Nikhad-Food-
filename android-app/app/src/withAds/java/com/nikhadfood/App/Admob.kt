package com.nikhadfood.App

import android.app.Activity
import android.os.Build
import android.util.DisplayMetrics
import android.view.View
import android.widget.FrameLayout
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback

/**
 * Production AdMob controller automatically selected when Config.ADMOB_APP_ID is configured.
 * Supports:
 * - Banner only (ADMOB_BANNER_AD_UNIT_ID set)
 * - Interstitial only (ADMOB_INTERSTITIAL_AD_UNIT_ID set)
 * - Banner + Interstitial (both set)
 * Never crashes on empty IDs or network/fill failures.
 */
class Admob(private val activity: Activity) {

    private var bannerContainer: FrameLayout? = null
    private var adView: AdView? = null
    private var interstitialAd: InterstitialAd? = null
    private var isLoadingInterstitial = false
    private var lastInterstitialShownAtMs = 0L
    private var initialized = false

    private val appId: String get() = Config.ADMOB_APP_ID.trim()
    private val bannerId: String get() = Config.ADMOB_BANNER_AD_UNIT_ID.trim()
    private val interstitialId: String get() = Config.ADMOB_INTERSTITIAL_AD_UNIT_ID.trim()
    private val intervalMs: Long
        get() = Config.INTERSTITIAL_INTERVAL_SECONDS.coerceAtLeast(30L) * 1000L

    fun initialize(container: FrameLayout) {
        bannerContainer = container
        if (appId.isEmpty()) {
            container.visibility = View.GONE
            return
        }

        if (Config.ADMOB_TEST_MODE) {
            val testConfig = RequestConfiguration.Builder()
                .setTestDeviceIds(listOf(AdRequest.DEVICE_ID_EMULATOR))
                .build()
            MobileAds.setRequestConfiguration(testConfig)
        }

        MobileAds.initialize(activity) {
            initialized = true
            activity.runOnUiThread {
                if (bannerId.isNotEmpty()) {
                    loadAdaptiveBanner(container)
                } else {
                    container.visibility = View.GONE
                }
                if (interstitialId.isNotEmpty()) {
                    preloadInterstitial()
                }
            }
        }
    }

    private fun loadAdaptiveBanner(container: FrameLayout) {
        if (bannerId.isEmpty() || activity.isFinishing || activity.isDestroyed) {
            container.visibility = View.GONE
            return
        }

        val view = AdView(activity).apply {
            adUnitId = bannerId
            setAdSize(computeAdaptiveBannerSize())
            adListener = object : AdListener() {
                override fun onAdLoaded() {
                    container.visibility = View.VISIBLE
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    container.visibility = View.GONE
                }
            }
        }

        container.removeAllViews()
        container.addView(view)
        adView = view
        view.loadAd(AdRequest.Builder().build())
    }

    private fun computeAdaptiveBannerSize(): AdSize {
        val windowMetricsWidthPx: Int = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = activity.windowManager.currentWindowMetrics.bounds
            bounds.width()
        } else {
            val outMetrics = DisplayMetrics()
            @Suppress("DEPRECATION")
            activity.windowManager.defaultDisplay.getMetrics(outMetrics)
            outMetrics.widthPixels
        }
        val density = activity.resources.displayMetrics.density.coerceAtLeast(1f)
        val adWidthDp = (windowMetricsWidthPx / density).toInt().coerceAtLeast(320)
        return AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, adWidthDp)
    }

    private fun preloadInterstitial() {
        if (!initialized || interstitialId.isEmpty() || isLoadingInterstitial || interstitialAd != null) {
            return
        }
        isLoadingInterstitial = true

        InterstitialAd.load(
            activity,
            interstitialId,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    isLoadingInterstitial = false
                    interstitialAd = ad
                    ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                        override fun onAdDismissedFullScreenContent() {
                            interstitialAd = null
                            preloadInterstitial()
                        }

                        override fun onAdFailedToShowFullScreenContent(error: AdError) {
                            interstitialAd = null
                            preloadInterstitial()
                        }
                    }
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    isLoadingInterstitial = false
                    interstitialAd = null
                }
            }
        )
    }

    fun onPageTransition() {
        if (!initialized || interstitialId.isEmpty() || activity.isFinishing || activity.isDestroyed) {
            return
        }
        val now = System.currentTimeMillis()
        if (lastInterstitialShownAtMs > 0L && now - lastInterstitialShownAtMs < intervalMs) {
            return
        }
        val ad = interstitialAd ?: run {
            preloadInterstitial()
            return
        }
        lastInterstitialShownAtMs = now
        interstitialAd = null
        ad.show(activity)
    }

    fun onResume() {
        adView?.resume()
    }

    fun onPause() {
        adView?.pause()
    }

    fun onDestroy() {
        adView?.destroy()
        adView = null
        interstitialAd = null
        bannerContainer?.removeAllViews()
        bannerContainer = null
    }
}
