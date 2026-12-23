package cc.eduvibe.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsIntent;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOME_URL = "https://pw.eduvibe.cc.cd/";
    private static final String SITE_ORIGIN_HOST = "pw.eduvibe.cc.cd";

    private WebView webView;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUiVisibility;
    private boolean chromeFallbackShown;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(0xFF10131B);
        getWindow().setNavigationBarColor(0xFF10131B);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFFFFFFF);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (request.isForMainFrame()) {
                    chromeFallbackShown = false;
                }
                if (isPdf(url)) {
                    downloadPdf(url);
                    return true;
                }

                String scheme = request.getUrl().getScheme();
                return !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme));
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                String message = consoleMessage.message();
                if (!chromeFallbackShown
                        && (message.contains("6001")
                        || message.contains("REQUESTED_KEY_SYSTEM_CONFIG_UNAVAILABLE"))) {
                    chromeFallbackShown = true;
                    webView.post(MainActivity.this::showChromeFallback);
                }
                return super.onConsoleMessage(consoleMessage);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (!isEduvibeOrigin(request.getOrigin())) {
                    request.deny();
                    return;
                }

                List<String> approvedResources = new ArrayList<>();
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(resource)) {
                        approvedResources.add(resource);
                    }
                }
                if (approvedResources.isEmpty()) {
                    request.deny();
                } else {
                    request.grant(approvedResources.toArray(new String[0]));
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin, android.webkit.GeolocationPermissions.Callback callback) {
                callback.invoke(origin, false, false);
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden();
                    return;
                }

                fullscreenView = view;
                fullscreenCallback = callback;
                Window window = getWindow();
                previousSystemUiVisibility = window.getDecorView().getSystemUiVisibility();
                webView.setVisibility(View.GONE);
                addContentView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
                window.getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }

            @Override
            public void onHideCustomView() {
                hideFullscreen();
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (isPdf(url) || "application/pdf".equalsIgnoreCase(mimeType)) {
                downloadPdf(url);
            } else {
                Toast.makeText(this, "Only PDF downloads are opened outside Eduvibe.", Toast.LENGTH_LONG).show();
            }
        });

        setContentView(webView);
        webView.loadUrl(HOME_URL);
    }

    private void showChromeFallback() {
        String lessonUrl = webView.getUrl();
        if (lessonUrl == null || isFinishing()) {
            return;
        }

        new AlertDialog.Builder(this)
                .setTitle("Play this lesson")
                .setMessage("This lesson's DRM isn't available in the in-app player. Open it in Chrome's in-app viewer?")
                .setNegativeButton("Stay here", null)
                .setPositiveButton("Play in Chrome view", (dialog, which) -> openChromeView(lessonUrl))
                .show();
    }

    private void openChromeView(String url) {
        CustomTabsIntent customTab = new CustomTabsIntent.Builder()
                .setShowTitle(false)
                .setUrlBarHidingEnabled(true)
                .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                .build();
        customTab.launchUrl(this, Uri.parse(url));
    }

    private boolean isPdf(String url) {
        String path = Uri.parse(url).getPath();
        return path != null && path.toLowerCase(Locale.ROOT).endsWith(".pdf");
    }

    private boolean isEduvibeOrigin(Uri origin) {
        return "https".equalsIgnoreCase(origin.getScheme())
                && SITE_ORIGIN_HOST.equalsIgnoreCase(origin.getHost())
                && (origin.getPort() == -1 || origin.getPort() == 443);
    }

    private void downloadPdf(String url) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("Eduvibe PDF");
            request.setMimeType("application/pdf");
            request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);

            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) {
                request.addRequestHeader("Cookie", cookie);
            }
            request.addRequestHeader("User-Agent", webView.getSettings().getUserAgentString());
            request.setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS, "Eduvibe-" + System.currentTimeMillis() + ".pdf");

            DownloadManager manager =
                    (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(this, "PDF downloading. Open it from the download notification.", Toast.LENGTH_LONG).show();
        } catch (IllegalArgumentException | SecurityException exception) {
            Toast.makeText(this, "Could not download this PDF.", Toast.LENGTH_LONG).show();
        }
    }

    private void hideFullscreen() {
        if (fullscreenView == null) {
            return;
        }

        ((ViewGroup) fullscreenView.getParent()).removeView(fullscreenView);
        fullscreenView = null;
        webView.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(previousSystemUiVisibility);
        if (fullscreenCallback != null) {
            fullscreenCallback.onCustomViewHidden();
            fullscreenCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (fullscreenView != null) {
            hideFullscreen();
        } else if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
