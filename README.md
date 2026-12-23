# Eduvibe Study Space

A lightweight installable web-app shell that embeds `https://pw.eduvibe.cc.cd/`, with fullscreen and page-scale controls.

## Run locally

Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and open `http://localhost:8000`.

## Download the web app from GitHub Actions

Open the **Package Eduvibe Web App** workflow under **Actions** and select **Run workflow** on the `Pw` branch. When it completes, download the `Eduvibe-Webapp` artifact from that run. Changes to the web app files on `Pw` also create a fresh artifact automatically.

## Android app

The Android project is in `app/`. It builds an installable debug APK with `gradle :app:assembleDebug` (Android SDK and Gradle 8.9 required). The GitHub Actions workflow builds the APK and attaches it as a downloadable workflow artifact.

The app loads Eduvibe directly in Android WebView, keeps web navigation in the app, supports fullscreen video and pinch zoom, and sends PDF downloads to Android's Downloads flow. It requests internet access only; location, camera, and microphone are denied. Protected-media ID is allowed only for Eduvibe so the browser can attempt authorized DRM playback; this does not bypass DRM or guarantee the site's player supports WebView. If Shaka reports error 6001, the app offers to open only the current lesson in a Chrome Custom Tab. That in-app browser view has Chrome's compact toolbar until video fullscreen; it does not switch to the full Chrome app.

## Browser and site limitations

- The portal is loaded directly from Eduvibe. The app does not proxy the site, alter its DRM, or provide or bypass license keys.
- The embedded portal is granted encrypted-media access for authorized DRM playback, but is not granted location, camera, or microphone access.
- The iframe sandbox blocks pop-ups and top-level navigation, keeping links within the app view instead of launching another app or browser.
- Eduvibe may block framing with its Content Security Policy or `X-Frame-Options`. If it does, only Eduvibe can authorize embedding; this app cannot safely override that restriction.
- The site runs in a cross-origin frame, so this app cannot intercept its internal links, force its PDF downloads to open in another app, or control its own pinch-zoom settings. The toolbar scale controls and fullscreen support apply to the embedded frame; pinch zoom and PDF handling depend on Eduvibe and the browser.
- The deployment host must serve this app over HTTPS for installability and browser fullscreen behavior.
