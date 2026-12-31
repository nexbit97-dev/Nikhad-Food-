package com.nikhadfood.App

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.provider.MediaStore
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import java.io.File
import java.io.IOException

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: View
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var errorView: View
    private lateinit var errorTitle: TextView
    private lateinit var errorMessage: TextView
    private lateinit var retryButton: Button
    private lateinit var adContainer: FrameLayout

    private lateinit var admob: Admob

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var hasMainFrameError = false
    private var pageTransitionCount = 0

    private val allowedHost: String by lazy {
        Uri.parse(Config.WEBSITE_URL).host?.lowercase().orEmpty()
    }

    // Modern Activity Result API for HTML <input type="file"> & optional camera capture
    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) {
                pendingCameraUri = null
                return@registerForActivityResult
            }

            if (result.resultCode != Activity.RESULT_OK) {
                pendingCameraUri = null
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data
            val uris = mutableListOf<Uri>()
            val clipData = data?.clipData
            if (clipData != null && clipData.itemCount > 0) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i).uri?.let { uris.add(it) }
                }
            } else if (data?.data != null) {
                data.data?.let { uris.add(it) }
            } else {
                pendingCameraUri?.let { uris.add(it) }
            }

            pendingCameraUri = null
            callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }

    // On-demand runtime permissions for WebView camera & microphone requests
    private val mediaPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val request = pendingWebPermissionRequest
            pendingWebPermissionRequest = null
            if (request == null) return@registerForActivityResult

            val grantedResources = mutableListOf<String>()
            for (resource in request.resources) {
                when (resource) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                        if (results[Manifest.permission.CAMERA] == true ||
                            hasPermission(Manifest.permission.CAMERA)
                        ) {
                            grantedResources.add(resource)
                        }
                    }

                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                        if (results[Manifest.permission.RECORD_AUDIO] == true ||
                            hasPermission(Manifest.permission.RECORD_AUDIO)
                        ) {
                            grantedResources.add(resource)
                        }
                    }
                }
            }

            if (grantedResources.isNotEmpty()) {
                request.grant(grantedResources.toTypedArray())
            } else {
                request.deny()
            }
        }

    // On-demand runtime permissions for WebView geolocation requests
    private val locationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val origin = pendingGeoOrigin
            val callback = pendingGeoCallback
            pendingGeoOrigin = null
            pendingGeoCallback = null
            if (origin == null || callback == null) return@registerForActivityResult

            val granted =
                results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                    results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            callback.invoke(origin, granted, false)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bindViews()
        applyWindowInsets()
        setupSwipeRefresh()
        setupWebView()
        setupBackNavigation()
        setupRetryButton()

        admob = Admob(this)
        admob.initialize(adContainer)

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            loadStartPage()
        }
    }

    private fun bindViews() {
        rootContainer = findViewById(R.id.rootContainer)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.webView)
        progressBar = findViewById(R.id.progressBar)
        errorView = findViewById(R.id.errorView)
        errorTitle = findViewById(R.id.errorTitle)
        errorMessage = findViewById(R.id.errorMessage)
        retryButton = findViewById(R.id.retryButton)
        adContainer = findViewById(R.id.adContainer)
    }

    private fun applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
    }

    private fun setupSwipeRefresh() {
        swipeRefresh.setColorSchemeColors(
            ContextCompat.getColor(this, R.color.brand_primary),
            ContextCompat.getColor(this, R.color.brand_accent)
        )
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            webView.scrollY > 0
        }
        swipeRefresh.setOnRefreshListener {
            if (!isNetworkAvailable()) {
                swipeRefresh.isRefreshing = false
                showError(
                    title = getString(R.string.offline_title),
                    message = getString(R.string.offline_message)
                )
            } else {
                hasMainFrameError = false
                webView.reload()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.mediaPlaybackRequiresUserGesture = false
        settings.setGeolocationEnabled(true)
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.setSupportMultipleWindows(false)
        settings.javaScriptCanOpenWindowsAutomatically = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.safeBrowsingEnabled = true
        }
        if (Config.APP_USER_AGENT_TAG.isNotBlank()) {
            settings.userAgentString = "${settings.userAgentString} ${Config.APP_USER_AGENT_TAG.trim()}"
        }

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.webViewClient = AppWebViewClient()
        webView.webChromeClient = AppWebChromeClient()
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (errorView.visibility == View.VISIBLE && webView.canGoBack()) {
                        hideError()
                        webView.goBack()
                    } else if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        )
    }

    private fun setupRetryButton() {
        retryButton.setOnClickListener {
            if (!isNetworkAvailable()) {
                Toast.makeText(this, R.string.still_offline_toast, Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            hasMainFrameError = false
            hideError()
            if (webView.url.isNullOrBlank()) {
                loadStartPage()
            } else {
                webView.reload()
            }
        }
    }

    private fun loadStartPage() {
        val url = Config.WEBSITE_URL.trim()
        if (!url.startsWith("https://")) {
            showError(
                title = getString(R.string.config_error_title),
                message = getString(R.string.config_error_message)
            )
            return
        }
        if (!isNetworkAvailable()) {
            showError(
                title = getString(R.string.offline_title),
                message = getString(R.string.offline_message)
            )
            return
        }
        hasMainFrameError = false
        hideError()
        webView.loadUrl(url)
    }

    private fun showError(title: String, message: String) {
        errorTitle.text = title
        errorMessage.text = message
        errorView.visibility = View.VISIBLE
        swipeRefresh.isRefreshing = false
        progressBar.visibility = View.GONE
    }

    private fun hideError() {
        errorView.visibility = View.GONE
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val capabilities = cm.getNetworkCapabilities(network) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun shouldStayInWebView(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase().orEmpty()
        if (scheme != "https") return false
        val host = uri.host?.lowercase().orEmpty()
        if (host.isEmpty()) return false
        if (host == allowedHost || host.endsWith(".$allowedHost")) return true

        // Keep Google / Firebase authentication and asset hosts inside WebView
        val authHosts = listOf(
            "accounts.google.com",
            "apis.google.com",
            "firebaseapp.com",
            "googleapis.com",
            "gstatic.com",
            "googleusercontent.com",
            "ai.studio",
            "run.app"
        )
        return authHosts.any { host == it || host.endsWith(".$it") }
    }

    private fun handleExternalUri(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase().orEmpty()
        val raw = uri.toString()

        // Explicitly block unsafe schemes
        if (scheme == "javascript" || scheme == "file" || scheme == "data" || scheme == "about") {
            return true
        }

        if (scheme == "intent") {
            return try {
                val intent = Intent.parseUri(raw, Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                }
                val resolvedScheme = intent.data?.scheme?.lowercase()
                if (resolvedScheme == "file" || resolvedScheme == "javascript") {
                    return true
                }
                startActivity(intent)
                true
            } catch (_: Exception) {
                Toast.makeText(this, R.string.external_app_unavailable, Toast.LENGTH_SHORT).show()
                true
            }
        }

        val supportedExternalSchemes = setOf("tel", "mailto", "sms", "smsto", "whatsapp", "geo")
        val isWhatsAppWeb = (scheme == "https") &&
            (uri.host?.equals("wa.me", ignoreCase = true) == true ||
                uri.host?.equals("api.whatsapp.com", ignoreCase = true) == true)

        if (scheme in supportedExternalSchemes || isWhatsAppWeb || scheme == "https") {
            return try {
                val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                }
                startActivity(intent)
                true
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(this, R.string.external_app_unavailable, Toast.LENGTH_SHORT).show()
                true
            } catch (_: Exception) {
                true
            }
        }

        return true
    }

    private fun createTempImageUri(): Uri? {
        return try {
            val dir = File(cacheDir, "camera_captures").apply { mkdirs() }
            val imageFile = File.createTempFile("capture_${System.currentTimeMillis()}_", ".jpg", dir)
            FileProvider.getUriForFile(this, "$packageName.fileprovider", imageFile)
        } catch (_: IOException) {
            null
        }
    }

    private inner class AppWebViewClient : WebViewClient() {

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url ?: return true
            if (shouldStayInWebView(uri)) {
                return false
            }
            return handleExternalUri(uri)
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            super.onPageStarted(view, url, favicon)
            hasMainFrameError = false
            progressBar.visibility = View.VISIBLE
            progressBar.progress = 10
        }

        override fun onPageFinished(view: WebView, url: String?) {
            super.onPageFinished(view, url)
            swipeRefresh.isRefreshing = false
            progressBar.visibility = View.GONE
            CookieManager.getInstance().flush()
            if (!hasMainFrameError) {
                hideError()
                pageTransitionCount += 1
                // Skip initial launch and checkout URLs before considering interstitial ads
                val lowerUrl = url?.lowercase().orEmpty()
                if (pageTransitionCount > 2 && !lowerUrl.contains("checkout")) {
                    admob.onPageTransition()
                }
            }
        }

        override fun onReceivedSslError(
            view: WebView,
            handler: SslErrorHandler?,
            error: SslError?
        ) {
            // Security requirement: NEVER bypass SSL errors or call handler.proceed()
            handler?.cancel()
            hasMainFrameError = true
            showError(
                title = getString(R.string.ssl_error_title),
                message = getString(R.string.ssl_error_message)
            )
        }

        override fun onReceivedError(
            view: WebView,
            request: WebResourceRequest,
            error: WebResourceError
        ) {
            if (!request.isForMainFrame) return
            hasMainFrameError = true
            showError(
                title = getString(R.string.offline_title),
                message = getString(R.string.offline_message)
            )
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            errorResponse: WebResourceResponse
        ) {
            if (!request.isForMainFrame) return
            if (errorResponse.statusCode >= 500) {
                hasMainFrameError = true
                showError(
                    title = getString(R.string.server_error_title),
                    message = getString(R.string.server_error_message)
                )
            }
        }
    }

    private inner class AppWebChromeClient : WebChromeClient() {

        override fun onProgressChanged(view: WebView, newProgress: Int) {
            super.onProgressChanged(view, newProgress)
            if (newProgress in 1..99) {
                progressBar.visibility = View.VISIBLE
                progressBar.setProgress(newProgress, true)
            } else {
                progressBar.progress = 100
                progressBar.visibility = View.GONE
            }
        }

        override fun onJsAlert(
            view: WebView,
            url: String?,
            message: String?,
            result: JsResult
        ): Boolean {
            if (isFinishing || isDestroyed) {
                result.cancel()
                return true
            }
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message.orEmpty())
                .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onJsConfirm(
            view: WebView,
            url: String?,
            message: String?,
            result: JsResult
        ): Boolean {
            if (isFinishing || isDestroyed) {
                result.cancel()
                return true
            }
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message.orEmpty())
                .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onJsPrompt(
            view: WebView,
            url: String?,
            message: String?,
            defaultValue: String?,
            result: JsPromptResult
        ): Boolean {
            if (isFinishing || isDestroyed) {
                result.cancel()
                return true
            }
            val input = EditText(this@MainActivity).apply {
                setText(defaultValue.orEmpty())
            }
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message.orEmpty())
                .setView(input)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    result.confirm(input.text?.toString().orEmpty())
                }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onPermissionRequest(request: PermissionRequest) {
            val neededPermissions = mutableListOf<String>()
            val immediateGrants = mutableListOf<String>()

            for (res in request.resources) {
                when (res) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                        if (hasPermission(Manifest.permission.CAMERA)) {
                            immediateGrants.add(res)
                        } else {
                            neededPermissions.add(Manifest.permission.CAMERA)
                        }
                    }

                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                        if (hasPermission(Manifest.permission.RECORD_AUDIO)) {
                            immediateGrants.add(res)
                        } else {
                            neededPermissions.add(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                }
            }

            if (neededPermissions.isEmpty()) {
                if (immediateGrants.isNotEmpty()) {
                    request.grant(immediateGrants.toTypedArray())
                } else {
                    request.deny()
                }
                return
            }

            pendingWebPermissionRequest?.deny()
            pendingWebPermissionRequest = request
            mediaPermissionLauncher.launch(neededPermissions.toTypedArray())
        }

        override fun onGeolocationPermissionsShowPrompt(
            origin: String,
            callback: GeolocationPermissions.Callback
        ) {
            if (hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) ||
                hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
            ) {
                callback.invoke(origin, true, false)
                return
            }
            pendingGeoOrigin = origin
            pendingGeoCallback = callback
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }

        override fun onShowFileChooser(
            webView: WebView,
            callback: ValueCallback<Array<Uri>>,
            fileChooserParams: FileChooserParams
        ): Boolean {
            // Release any stale callback so future file pickers never freeze
            filePathCallback?.onReceiveValue(null)
            filePathCallback = callback
            pendingCameraUri = null

            val acceptTypes = fileChooserParams.acceptTypes
                ?.map { it.trim() }
                ?.filter { it.isNotEmpty() }
                ?: emptyList()
            val primaryMime = when {
                acceptTypes.size == 1 -> acceptTypes.first()
                else -> "*/*"
            }

            val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = primaryMime
                if (acceptTypes.size > 1) {
                    putExtra(Intent.EXTRA_MIME_TYPES, acceptTypes.toTypedArray())
                }
                if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
            }

            val extraIntents = mutableListOf<Intent>()
            val wantsImage = acceptTypes.isEmpty() ||
                acceptTypes.any { it.startsWith("image/") || it == "*/*" } ||
                fileChooserParams.isCaptureEnabled

            if (wantsImage && hasPermission(Manifest.permission.CAMERA)) {
                val photoUri = createTempImageUri()
                if (photoUri != null) {
                    pendingCameraUri = photoUri
                    val cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                        putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                        addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    }
                    extraIntents.add(cameraIntent)
                }
            }

            val chooserIntent = Intent(Intent.ACTION_CHOOSER).apply {
                putExtra(Intent.EXTRA_INTENT, contentIntent)
                putExtra(Intent.EXTRA_TITLE, getString(R.string.file_chooser_title))
                if (extraIntents.isNotEmpty()) {
                    putExtra(Intent.EXTRA_INITIAL_INTENTS, extraIntents.toTypedArray())
                }
            }

            return try {
                fileChooserLauncher.launch(chooserIntent)
                true
            } catch (_: ActivityNotFoundException) {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = null
                pendingCameraUri = null
                Toast.makeText(this@MainActivity, R.string.file_chooser_unavailable, Toast.LENGTH_SHORT).show()
                false
            }
        }

        override fun onCreateWindow(
            view: WebView?,
            isDialog: Boolean,
            isUserGesture: Boolean,
            resultMsg: Message?
        ): Boolean = false
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        admob.onResume()
    }

    override fun onPause() {
        admob.onPause()
        webView.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = null
        admob.onDestroy()
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }
}
