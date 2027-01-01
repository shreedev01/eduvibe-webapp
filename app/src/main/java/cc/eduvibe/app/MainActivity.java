package cc.eduvibe.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.util.Log;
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
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsIntent;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOME_URL = "https://pw.eduvibe.cc.cd/";
    private static final String SITE_ORIGIN_HOST = "pw.eduvibe.cc.cd";
    private static final String TAG = "Eduvibe";

    private WebView webView;
    private WebView popupWebView;
    private Dialog popupDialog;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUiVisibility;
    private boolean chromeFallbackShown;
    private boolean chromeFallbackDialogShowing;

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
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (request.isForMainFrame()) {
                    chromeFallbackShown = false;
                }
                if (isMessagingLink(uri)) {
                    openMessagingLink(uri);
                    return true;
                }
                if (isGoogleAuthUrl(uri)) {
                    openGoogleAuth(uri);
                    return true;
                }
                if ("median".equalsIgnoreCase(uri.getScheme())) {
                    handleMedianCommand(uri);
                    return true;
                }
                if (isPdf(url)) {
                    openPdfViewer(url, true);
                    return true;
                }

                String scheme = uri.getScheme();
                return !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!isEduvibeUrl(Uri.parse(url))) return;
                hidePortalFooter(view);
                injectPdfTools(view);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                String message = consoleMessage.message();
                if (!chromeFallbackShown && isShakaDrmError(message)) {
                    chromeFallbackShown = true;
                    webView.post(() -> webView.evaluateJavascript(
                            "(function(){if(window.EduvibePdfViewer){window.EduvibePdfViewer.showChromeFallback();return true;}return false;})()",
                            result -> {
                                if (!"true".equals(result)) showChromeFallback();
                            }));
                }
                return super.onConsoleMessage(consoleMessage);
            }

            @Override
            public boolean onCreateWindow(
                    WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                if (!isUserGesture || popupWebView != null || isFinishing()) return false;
                return createPopupWindow(resultMsg);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                grantWebViewPermissions(request);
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
                openPdfViewer(url, true);
            } else {
                Toast.makeText(this, "This download type is not supported in the app.", Toast.LENGTH_LONG).show();
            }
        });

        setContentView(webView);
        webView.loadUrl(HOME_URL);
    }

    private boolean isShakaDrmError(String message) {
        if (message == null) return false;
        String normalized = message.toLowerCase(Locale.ROOT);
        return normalized.contains("requested_key_system_config_unavailable")
                || (normalized.contains("6001")
                && (normalized.contains("shaka")
                || normalized.contains("drm")
                || normalized.contains("key system")));
    }

    private void hidePortalFooter(WebView view) {
        view.evaluateJavascript(
                "(function(){"
                        + "var id='edu-hide-portal-footer';"
                        + "if(document.getElementById(id))return;"
                        + "var style=document.createElement('style');"
                        + "style.id=id;"
                        + "style.textContent='footer,[class*=\"footer\" i],[id*=\"footer\" i]{display:none!important}';"
                        + "(document.head||document.documentElement).appendChild(style);"
                        + "})()",
                null);
    }

    private boolean createPopupWindow(android.os.Message resultMsg) {
        WebView popup = new WebView(this);
        WebSettings settings = popup.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(popup, true);

        popup.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isMessagingLink(uri)) {
                    openMessagingLink(uri);
                    return true;
                }
                if (isGoogleAuthUrl(uri)) {
                    openGoogleAuth(uri);
                    return true;
                }
                if (isPdf(uri.toString())) {
                    openPdfViewer(uri.toString(), true);
                    closePopupWindow();
                    return true;
                }
                String scheme = uri.getScheme();
                return !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme));
            }
        });
        popup.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onCloseWindow(WebView window) {
                closePopupWindow();
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                grantWebViewPermissions(request);
            }
        });

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        Button closeButton = new Button(this);
        closeButton.setText("Close");
        closeButton.setOnClickListener(view -> closePopupWindow());
        content.addView(closeButton, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        content.addView(popup, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        Dialog dialog = new Dialog(this);
        dialog.setContentView(content);
        dialog.setOnDismissListener(ignored -> {
            if (popupDialog == dialog) closePopupWindow();
        });
        popupWebView = popup;
        popupDialog = dialog;

        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
        transport.setWebView(popup);
        resultMsg.sendToTarget();
        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setLayout(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
        return true;
    }

    private void closePopupWindow() {
        Dialog dialog = popupDialog;
        WebView popup = popupWebView;
        popupDialog = null;
        popupWebView = null;
        if (dialog != null && dialog.isShowing()) dialog.dismiss();
        if (popup != null) {
            popup.stopLoading();
            popup.destroy();
        }
    }

    private void grantWebViewPermissions(PermissionRequest request) {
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

    private boolean isMessagingLink(Uri uri) {
        String scheme = uri.getScheme();
        if ("tg".equalsIgnoreCase(scheme) || "whatsapp".equalsIgnoreCase(scheme)) return true;
        if (!"https".equalsIgnoreCase(scheme)) return false;
        String host = uri.getHost();
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        return host.equals("t.me") || host.equals("telegram.me")
                || host.equals("wa.me") || host.equals("whatsapp.com")
                || host.equals("www.whatsapp.com") || host.equals("api.whatsapp.com");
    }

    private void openMessagingLink(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            if ("tg".equalsIgnoreCase(uri.getScheme())) {
                intent.setPackage("org.telegram.messenger");
            } else if ("whatsapp".equalsIgnoreCase(uri.getScheme())) {
                intent.setPackage("com.whatsapp");
            }
            startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(this, "Install Telegram or WhatsApp to open this link.", Toast.LENGTH_LONG).show();
        }
    }

    private boolean isGoogleAuthUrl(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && "accounts.google.com".equalsIgnoreCase(uri.getHost());
    }

    private void openGoogleAuth(Uri uri) {
        Toast.makeText(this,
                "Google sign-in opened in Chrome. The website must return to Eduvibe to finish sign-in.",
                Toast.LENGTH_LONG).show();
        try {
            CustomTabsIntent customTab = new CustomTabsIntent.Builder()
                    .setShowTitle(true)
                    .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                    .build();
            customTab.intent.setPackage("com.android.chrome");
            if (customTab.intent.resolveActivity(getPackageManager()) != null) {
                customTab.launchUrl(this, uri);
            } else {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            }
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(this, "No browser is available for Google sign-in.", Toast.LENGTH_LONG).show();
        }
    }

    private void injectPdfTools(WebView view) {
        try (InputStream input = getAssets().open("pdf-tools.js");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
            }
            byte[] logo = readAsset("pw-logo.png");
            String logoDataUrl = "data:image/png;base64," + Base64.encodeToString(logo, Base64.NO_WRAP);
            String script = new String(output.toByteArray(), StandardCharsets.UTF_8)
                    .replace("__EDUVIBE_PW_LOGO__", logoDataUrl);
            view.evaluateJavascript(script, null);
        } catch (IOException exception) {
            Log.e(TAG, "Unable to load the in-app PDF tools.", exception);
        }
    }

    private byte[] readAsset(String name) throws IOException {
        try (InputStream input = getAssets().open(name);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    private void openPdfViewer(String url, boolean knownPdfMimeType) {
        if (url == null || !isSecureUrl(url) || (!knownPdfMimeType && !isPdf(url))) {
            Toast.makeText(this, "This PDF link cannot be opened in the app.", Toast.LENGTH_LONG).show();
            return;
        }

        String script = "window.EduvibePdfViewer && window.EduvibePdfViewer.open("
                + JSONObject.quote(url) + ")";
        webView.evaluateJavascript(script, result -> {
            if (!"true".equals(result)) downloadPdf(url);
        });
    }

    private void handleMedianCommand(Uri uri) {
        String currentUrl = webView.getUrl();
        if (currentUrl == null || !isEduvibeUrl(Uri.parse(currentUrl))) return;

        String host = uri.getHost();
        String path = uri.getPath();
        if ("share".equalsIgnoreCase(host) && "/downloadFile".equals(path)) {
            downloadPdf(uri.getQueryParameter("url"));
        } else if ("window".equalsIgnoreCase(host) && "/open".equals(path)) {
            String mode = uri.getQueryParameter("mode");
            String url = uri.getQueryParameter("url");
            if ("appbrowser".equals(mode) && isEduvibeUrl(Uri.parse(url == null ? "" : url))) {
                openChromeView(url);
            } else {
                Toast.makeText(this, "This link cannot be opened outside the app.", Toast.LENGTH_LONG).show();
            }
        } else if ("screen".equalsIgnoreCase(host) && "/setOrientation".equals(path)) {
            String orientation = uri.getQueryParameter("orientation");
            setRequestedOrientation("landscape".equalsIgnoreCase(orientation)
                    ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        }
    }

    private void showChromeFallback() {
        if (chromeFallbackDialogShowing) return;
        String lessonUrl = webView.getUrl();
        if (lessonUrl == null || isFinishing() || !isEduvibeUrl(Uri.parse(lessonUrl))) {
            return;
        }

        chromeFallbackDialogShowing = true;
        new AlertDialog.Builder(this)
                .setTitle("Play this lesson")
                .setMessage("This lesson could not play in the WebView. Try Chrome's in-app view?")
                .setNegativeButton("Stay here", null)
                .setPositiveButton("Play in Chrome view", (dialog, which) -> openChromeView(lessonUrl))
                .setOnDismissListener(dialog -> chromeFallbackDialogShowing = false)
                .show();
    }

    private void openChromeView(String url) {
        if (url == null || !isEduvibeUrl(Uri.parse(url))) {
            Toast.makeText(this, "Only Eduvibe lessons can open in Chrome view.", Toast.LENGTH_LONG).show();
            return;
        }
        CustomTabsIntent customTab = new CustomTabsIntent.Builder()
                .setShowTitle(false)
                .setUrlBarHidingEnabled(true)
                .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                .build();
        customTab.intent.setPackage("com.android.chrome");
        if (customTab.intent.resolveActivity(getPackageManager()) == null) {
            Toast.makeText(this, "Chrome's in-app view is not available on this device.", Toast.LENGTH_LONG).show();
            return;
        }
        customTab.launchUrl(this, Uri.parse(url));
    }

    private boolean isPdf(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(url);
            String path = uri.getPath();
            String type = uri.getQueryParameter("type");
            String contentType = uri.getQueryParameter("content-type");
            String mimeType = uri.getQueryParameter("mimeType");
            return (path != null && path.toLowerCase(Locale.ROOT).endsWith(".pdf"))
                    || containsPdfMimeType(type)
                    || containsPdfMimeType(contentType)
                    || containsPdfMimeType(mimeType);
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private boolean containsPdfMimeType(String value) {
        return value != null && ("pdf".equalsIgnoreCase(value)
                || "application/pdf".equalsIgnoreCase(value));
    }

    private boolean isSecureUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private boolean isEduvibeUrl(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        String host = uri.getHost();
        return host != null && (host.equalsIgnoreCase(SITE_ORIGIN_HOST)
                || host.toLowerCase(Locale.ROOT).endsWith(".eduvibe.cc.cd"));
    }

    private boolean isEduvibeOrigin(Uri origin) {
        return isEduvibeUrl(origin)
                && (origin.getPort() == -1 || origin.getPort() == 443);
    }

    private void downloadPdf(String url) {
        if (!isSecureUrl(url)) {
            Toast.makeText(this, "This PDF link cannot be downloaded securely.", Toast.LENGTH_LONG).show();
            return;
        }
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
            if (manager == null) {
                Toast.makeText(this, "Downloads are unavailable on this device.", Toast.LENGTH_LONG).show();
                return;
            }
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

        if (fullscreenView.getParent() instanceof ViewGroup) {
            ((ViewGroup) fullscreenView.getParent()).removeView(fullscreenView);
        }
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
        } else if (popupWebView != null) {
            if (popupWebView.canGoBack()) {
                popupWebView.goBack();
            } else {
                closePopupWindow();
            }
        } else if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        closePopupWindow();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
