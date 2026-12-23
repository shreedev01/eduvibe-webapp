# Eduvibe Study Space

A lightweight installable web-app shell that embeds `https://pw.eduvibe.cc.cd/`, with fullscreen and page-scale controls.

## Run locally

Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and open `http://localhost:8000`.

## Browser and site limitations

- The portal is loaded directly from Eduvibe. The app does not proxy the site, alter its DRM, or provide or bypass license keys.
- The embedded portal is not granted location, camera, microphone, or encrypted-media access. This prevents the frame from requesting those capabilities; DRM-protected playback may not work as a result.
- Eduvibe may block framing with its Content Security Policy or `X-Frame-Options`. If it does, only Eduvibe can authorize embedding; this app cannot safely override that restriction.
- The site runs in a cross-origin frame, so this app cannot intercept its internal links, force its PDF downloads to open in another app, or control its own pinch-zoom settings. The toolbar scale controls and fullscreen support apply to the embedded frame; pinch zoom and PDF handling depend on Eduvibe and the browser.
- The deployment host must serve this app over HTTPS for installability and browser fullscreen behavior.
