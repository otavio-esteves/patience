package br.com.otavio.patience

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.Gravity
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : ComponentActivity() {
    private var game: WebView? = null

    // O jogo local depende de JavaScript. A WebView só carrega recursos do APK.
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val bars = SystemBarStyle.dark(getColor(R.color.system_bars))
        enableEdgeToEdge(statusBarStyle = bars, navigationBarStyle = bars)
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val container = FrameLayout(this).apply {
            setBackgroundColor(getColor(R.color.system_bars))
        }
        val webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.blockNetworkLoads = true
            isVerticalScrollBarEnabled = false
            overScrollMode = WebView.OVER_SCROLL_NEVER
            setBackgroundColor(getColor(R.color.table))
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView, request: WebResourceRequest
                ): WebResourceResponse? = assets.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(
                    view: WebView, request: WebResourceRequest
                ): Boolean = true

                override fun onRenderProcessGone(
                    view: WebView, detail: RenderProcessGoneDetail
                ): Boolean {
                    container.removeView(view)
                    view.destroy()
                    game = null
                    // Uma falha repetida não deve provocar um ciclo de reinicializações.
                    val retry = Button(this@MainActivity).apply {
                        setText(R.string.reload_game)
                        setOnClickListener { recreate() }
                    }
                    container.addView(retry, FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        Gravity.CENTER
                    ))
                    return true
                }
            }
        }
        game = webView
        container.addView(webView)
        ViewCompat.setOnApplyWindowInsetsListener(container) { view, insets ->
            val safeArea = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(safeArea.left, safeArea.top, safeArea.right, safeArea.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(container)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = goBack()
        })
    }

    private fun goBack() {
        val webView = game ?: return finish()
        val closeDialog = """
            (function () {
                const dialog = document.querySelector('dialog[open]');
                if (!dialog) return false;
                dialog.close();
                return true;
            })()
        """.trimIndent()
        webView.evaluateJavascript(closeDialog) { result ->
            if (result != "true") finish()
        }
    }

    override fun onPause() {
        game?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        game?.onResume()
    }

    override fun onDestroy() {
        game?.destroy()
        game = null
        super.onDestroy()
    }
}
