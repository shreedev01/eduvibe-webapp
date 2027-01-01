(() => {
  "use strict";

  if (window.__eduvibeToolsInstalled) return;
  window.__eduvibeToolsInstalled = true;

  const state = {
    root: null,
    frame: null,
    menu: null,
    canvas: null,
    context: null,
    markHistory: [],
    activeStroke: null,
    tool: "pan",
    pdfUrl: "",
    penColor: "#e11d48",
    reading: true,
    inverted: false,
    ppt: false,
    light: 100,
    lightButton: null,
    lightPanel: null,
    mutationObserver: null,
    mediaSyncTimer: 0,
    resizeListenerInstalled: false,
    toastTimer: 0,
    fallbackButton: null
  };

  const svg = {
    menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    read: '<svg viewBox="0 0 24 24"><path d="M3 4h6a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H3zM21 4h-6a3 3 0 0 0-3 3v13a3 3 0 0 1 3-3h6z"/></svg>',
    draw: '<svg viewBox="0 0 24 24"><path d="m14 5 5 5M3 21l4.5-1 12-12a2.1 2.1 0 0 0-3-3l-12 12z"/></svg>',
    erase: '<svg viewBox="0 0 24 24"><path d="m7 21-4-4a2 2 0 0 1 0-3l9-9a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-7 7H7Z"/><path d="m5 13 6 6M14 21h7"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M3 7v6h6M4 13a8 8 0 1 0 2-5"/></svg>',
    clear: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>',
    invert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3"/></svg>',
    ppt: '<svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>',
    scroll: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 6v12"/></svg>',
    print: '<svg viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>',
    palette: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.4-3.4 1.8 1.8 0 0 1 1.3-3.1H18a3 3 0 0 0 3-3c0-4.7-4-8.5-9-8.5Z"/><circle cx="7.5" cy="11" r=".7"/><circle cx="10" cy="7.5" r=".7"/><circle cx="14" cy="7.5" r=".7"/></svg>',
    light: '<svg viewBox="0 0 24 24"><path d="M9 18h6m-5 3h4m-2-19a7 7 0 0 0-4 12.7c.5.4 1 1 1 1.8h6c0-.8.5-1.4 1-1.8A7 7 0 0 0 12 2Z"/></svg>'
  };

  function isPdfUrl(value) {
    if (typeof value !== "string" || !value) return false;
    try {
      const url = new URL(value, window.location.href);
      if (!/^https?:$/.test(url.protocol)) return false;
      if (/docs\.google\.com|drive\.google\.com/i.test(url.hostname)) return false;
      const query = `${url.searchParams.get("type") || ""} ${url.searchParams.get("content-type") || ""} ${url.searchParams.get("mimeType") || ""}`;
      return /\.pdf$/i.test(url.pathname) || /application\/pdf/i.test(query);
    } catch {
      return false;
    }
  }

  function notify(message) {
    if (!state.root) return;
    let toast = state.root.querySelector(".edu-pdf-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "edu-pdf-toast";
      toast.setAttribute("role", "status");
      state.root.append(toast);
    }
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2600);
  }

  function appCommand(name, values = {}) {
    const query = new URLSearchParams(values);
    window.location.href = `median://${name}?${query.toString()}`;
  }

  function makeButton(label, icon, handler, className = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `edu-pdf-button ${className}`.trim();
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = icon;
    button.addEventListener("click", handler);
    return button;
  }

  function installStyles() {
    if (document.getElementById("edu-pdf-style")) return;
    const style = document.createElement("style");
    style.id = "edu-pdf-style";
    style.textContent = `
      #edu-pdf-root { position:fixed; inset:0; z-index:2147483000; overflow:hidden; background:#18181b; color:#fff; font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif; }
      #edu-pdf-root * { box-sizing:border-box; }
      #edu-pdf-frame { position:absolute; inset:54px 0 0; width:100%; height:calc(100% - 54px); border:0; background:#fff; }
      #edu-pdf-root.ppt-mode #edu-pdf-frame { inset:60px 3vw 8px; width:94vw; height:calc(100% - 68px); border-radius:9px; box-shadow:0 8px 30px #0009; }
      #edu-pdf-toolbar { position:absolute; z-index:8; inset:0 0 auto; height:54px; display:flex; align-items:center; justify-content:space-between; gap:5px; padding:0 8px; background:rgba(24,24,27,.97); box-shadow:0 2px 10px #0005; }
      .edu-pdf-group { display:flex; align-items:center; gap:3px; }
      .edu-pdf-button { display:inline-flex; align-items:center; justify-content:center; min-width:38px; height:38px; padding:0 8px; border:0; border-radius:11px; color:#f4f4f5; background:transparent; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
      .edu-pdf-button:active,.edu-pdf-button.active { color:#18181b; background:#fbbf24; }
      .edu-pdf-button:disabled { opacity:.4; cursor:default; }
      #edu-pdf-brand { display:flex; align-items:center; gap:7px; color:#fff; font-weight:650; white-space:nowrap; }
      #edu-pdf-brand-mark { display:block; width:32px; height:32px; border-radius:9px; object-fit:cover; background:#fff; }
      #edu-pdf-brand-label { color:#e4e4e7; font-size:12px; font-weight:600; }
      .edu-pdf-button svg,.edu-pdf-menu-item svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
      #edu-pdf-color-wrap { position:relative; display:grid; width:36px; height:36px; place-items:center; }
      #edu-pdf-color-dot { width:21px; height:21px; border:2px solid #fff; border-radius:50%; background:#e11d48; }
      #edu-pdf-color-picker { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
      #edu-pdf-menu { position:absolute; z-index:10; top:60px; left:8px; display:none; width:min(260px,calc(100vw - 24px)); max-height:calc(100vh - 76px); max-height:calc(100dvh - 76px); overflow-y:auto; overscroll-behavior:contain; padding:6px; border:1px solid #ffffff20; border-radius:14px; background:rgba(24,24,27,.98); box-shadow:0 8px 28px #0008; }
      #edu-pdf-menu.open { display:grid; gap:2px; }
      .edu-pdf-menu-item { display:flex; align-items:center; gap:11px; width:100%; min-height:42px; padding:8px 11px; border:0; border-radius:10px; color:#f4f4f5; background:transparent; text-align:left; font:inherit; cursor:pointer; }
      .edu-pdf-menu-item:active,.edu-pdf-menu-item.active { color:#fbbf24; background:#f59e0b26; }
      .edu-pdf-menu-divider { height:1px; margin:4px 8px; background:#ffffff20; }
      #edu-pdf-tint { position:absolute; z-index:3; inset:54px 0 0; background:rgba(245,228,188,.27); mix-blend-mode:multiply; pointer-events:none; }
      #edu-pdf-tint.hidden { display:none; }
      #edu-pdf-canvas { position:absolute; z-index:5; inset:54px 0 0; width:100%; height:calc(100% - 54px); pointer-events:none; touch-action:auto; }
      #edu-pdf-canvas.drawing { pointer-events:auto; touch-action:none; }
      #edu-pdf-root.inverted #edu-pdf-frame { filter:invert(.92) hue-rotate(180deg) contrast(.94); }
      .edu-pdf-toast { position:absolute; z-index:20; right:12px; bottom:14px; left:12px; max-width:440px; margin:auto; padding:10px 14px; border-radius:11px; color:#fff; background:#27272a; box-shadow:0 4px 16px #0006; text-align:center; opacity:0; transform:translateY(8px); transition:opacity .16s ease,transform .16s ease; pointer-events:none; }
      .edu-pdf-toast.visible { opacity:1; transform:translateY(0); }
      #edu-video-tools { position:fixed; z-index:2147482000; right:14px; top:42%; }
      #edu-video-light { width:42px; height:42px; border:1px solid #fbbf24; border-radius:50%; color:#fbbf24; background:#18181bd9; box-shadow:0 3px 12px #0006; display:grid; place-items:center; }
      #edu-video-light svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; }
      #edu-video-panel { display:none; position:absolute; right:50px; top:-40px; width:180px; padding:12px; border:1px solid #ffffff20; border-radius:14px; color:#fff; background:#18181bf5; box-shadow:0 8px 24px #0008; }
      #edu-video-panel.open { display:block; }
      #edu-video-panel input { width:100%; accent-color:#f59e0b; }
      #edu-video-presets { display:flex; justify-content:space-between; gap:4px; margin-top:8px; }
      #edu-video-presets button { border:0; border-radius:7px; padding:5px 7px; color:#fff; background:#ffffff1a; font:12px system-ui,sans-serif; }
      #edu-video-presets button:active { color:#111; background:#fbbf24; }
      #edu-drm-fallback { position:fixed; z-index:2147482500; right:16px; bottom:18px; max-width:calc(100vw - 32px); padding:12px 16px; border:0; border-radius:12px; color:#19250e; background:#a9f06b; box-shadow:0 4px 16px #0006; font:600 14px system-ui,sans-serif; }
      @media (max-width:380px) { #edu-pdf-toolbar { padding:0 4px; } .edu-pdf-button { min-width:34px; padding:0 6px; } .edu-pdf-group { gap:0; } }
    `;
    (document.head || document.documentElement).append(style);
  }

  function setOrientation(landscape) {
    appCommand("screen/setOrientation", { orientation: landscape ? "landscape" : "portrait" });
  }

  function setDrawing(enabled) {
    state.tool = enabled ? "pen" : "pan";
    state.canvas.classList.toggle("drawing", enabled || state.tool === "eraser");
    state.root.querySelectorAll('[data-action="draw"]').forEach((button) => button.classList.toggle("active", state.tool === "pen"));
    state.root.querySelectorAll('[data-action="erase"]').forEach((button) => button.classList.toggle("active", state.tool === "eraser"));
  }

  function setEraser(enabled) {
    state.tool = enabled ? "eraser" : "pan";
    state.canvas.classList.toggle("drawing", enabled);
    state.root.querySelectorAll('[data-action="draw"]').forEach((button) => button.classList.toggle("active", false));
    state.root.querySelectorAll('[data-action="erase"]').forEach((button) => button.classList.toggle("active", enabled));
  }

  function updateUndoButtons() {
    const disabled = state.markHistory.length === 0;
    state.root.querySelectorAll('[data-action="undo"]').forEach((button) => {
      button.disabled = disabled;
    });
  }

  function setReading(enabled) {
    state.reading = enabled;
    state.root.querySelector("#edu-pdf-tint").classList.toggle("hidden", !enabled);
    state.root.querySelectorAll('[data-action="read"]').forEach((button) => button.classList.toggle("active", enabled));
  }

  function setInvert(enabled) {
    state.inverted = enabled;
    state.root.classList.toggle("inverted", enabled);
    state.root.querySelectorAll('[data-action="invert"]').forEach((button) => button.classList.toggle("active", enabled));
  }

  function setPpt(enabled) {
    state.ppt = enabled;
    state.root.classList.toggle("ppt-mode", enabled);
    state.root.querySelectorAll('[data-action="ppt"]').forEach((button) => button.classList.toggle("active", enabled));
    state.root.querySelectorAll('[data-action="scroll"]').forEach((button) => button.classList.toggle("active", !enabled));
    setOrientation(enabled);
  }

  function setCanvasSize() {
    if (!state.canvas) return;
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight - 54);
    state.canvas.width = Math.round(width * ratio);
    state.canvas.height = Math.round(height * ratio);
    state.canvas.style.width = `${width}px`;
    state.canvas.style.height = `${height}px`;
    state.context = state.canvas.getContext("2d");
    state.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    redrawMarks();
  }

  function drawPath(points, color, width, erase = false) {
    if (points.length === 0) return;
    state.context.beginPath();
    state.context.lineCap = "round";
    state.context.lineJoin = "round";
    state.context.lineWidth = width;
    state.context.strokeStyle = color;
    state.context.globalCompositeOperation = erase ? "destination-out" : "source-over";
    state.context.moveTo(points[0].x, points[0].y);
    if (points.length === 1) {
      state.context.lineTo(points[0].x + 0.1, points[0].y + 0.1);
    } else {
      for (let index = 1; index < points.length; index += 1) {
        state.context.lineTo(points[index].x, points[index].y);
      }
    }
    state.context.stroke();
    state.context.globalCompositeOperation = "source-over";
  }

  function redrawMarks() {
    if (!state.context) return;
    state.context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const action of state.markHistory) {
      if (action.type === "clear") {
        state.context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      } else {
        drawPath(action.points, action.color || "#000", action.width, action.type === "erase");
      }
    }
  }

  function addDrawingHandlers() {
    state.canvas.addEventListener("pointerdown", (event) => {
      if (state.tool === "pan") return;
      event.preventDefault();
      state.canvas.setPointerCapture(event.pointerId);
      const erasing = state.tool === "eraser";
      state.activeStroke = {
        type: erasing ? "erase" : "draw",
        color: state.penColor,
        width: erasing ? 26 : 2.8,
        points: []
      };
      state.markHistory.push(state.activeStroke);
      const point = { x: event.clientX, y: event.clientY - 54 };
      state.activeStroke.points.push(point);
      drawPath(state.activeStroke.points, state.activeStroke.color, state.activeStroke.width, erasing);
      updateUndoButtons();
    });

    state.canvas.addEventListener("pointermove", (event) => {
      if (!state.activeStroke) return;
      event.preventDefault();
      const coalesced = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
      const samples = coalesced.length ? coalesced : [event];
      for (const sample of samples) {
        const point = { x: sample.clientX, y: sample.clientY - 54 };
        const previous = state.activeStroke.points[state.activeStroke.points.length - 1];
        if (Math.hypot(point.x - previous.x, point.y - previous.y) < 1.5) continue;
        state.activeStroke.points.push(point);
        drawPath([previous, point], state.activeStroke.color, state.activeStroke.width, state.activeStroke.type === "erase");
      }
    });

    const finishStroke = () => {
      state.activeStroke = null;
      updateUndoButtons();
    };
    state.canvas.addEventListener("pointerup", finishStroke);
    state.canvas.addEventListener("pointercancel", finishStroke);
  }

  function undoMark() {
    if (!state.markHistory.length) return;
    state.markHistory.pop();
    state.activeStroke = null;
    redrawMarks();
    updateUndoButtons();
  }

  function clearMarks() {
    if (!state.markHistory.length) {
      notify("There are no marks to clear.");
      return;
    }
    state.markHistory.push({ type: "clear" });
    state.activeStroke = null;
    redrawMarks();
    updateUndoButtons();
    notify("Marks cleared. Tap Undo to restore them.");
  }

  function closeViewer(fromHistory = false) {
    if (!state.root) return;
    state.frame.src = "about:blank";
    state.root.remove();
    state.root = null;
    state.frame = null;
    state.canvas = null;
    state.context = null;
    state.menu = null;
    state.markHistory = [];
    state.activeStroke = null;
    state.tool = "pan";
    state.pdfUrl = "";
    setOrientation(false);
    if (!fromHistory && history.state?.eduPdfViewer) history.back();
  }

  function fullScreen() {
    const target = state.root;
    if (!target) return;
    const request = target.requestFullscreen || target.webkitRequestFullscreen;
    if (request) {
      Promise.resolve(request.call(target)).catch(() => notify("Fullscreen is unavailable in this view."));
    } else {
      notify("Fullscreen is unavailable in this view.");
    }
  }

  function downloadPdf() {
    if (!state.pdfUrl) return;
    appCommand("share/downloadFile", { url: state.pdfUrl });
  }

  function printPdf() {
    try {
      state.frame.contentWindow.print();
      notify("Use the PDF viewer's print controls if available.");
    } catch {
      notify("Printing is unavailable in the embedded PDF viewer.");
    }
  }

  function createMenuItem(label, icon, actionName, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "edu-pdf-menu-item";
    button.dataset.action = actionName;
    button.innerHTML = `${icon}<span>${label}</span>`;
    button.addEventListener("click", () => {
      handler();
      state.menu.classList.remove("open");
    });
    return button;
  }

  function createViewer(url) {
    installStyles();
    state.pdfUrl = new URL(url, window.location.href).href;
    if (state.root) {
      state.frame.src = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(state.pdfUrl)}`;
      return true;
    }

    const root = document.createElement("section");
    root.id = "edu-pdf-root";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "PDF viewer");

    const frame = document.createElement("iframe");
    frame.id = "edu-pdf-frame";
    frame.title = "PDF document";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(state.pdfUrl)}`;
    state.frame = frame;
    root.append(frame);

    const tint = document.createElement("div");
    tint.id = "edu-pdf-tint";
    tint.classList.toggle("hidden", !state.reading);
    root.append(tint);

    const canvas = document.createElement("canvas");
    canvas.id = "edu-pdf-canvas";
    state.canvas = canvas;
    root.append(canvas);

    const toolbar = document.createElement("header");
    toolbar.id = "edu-pdf-toolbar";
    const left = document.createElement("div");
    left.className = "edu-pdf-group";
    const menuButton = makeButton("PDF options", svg.menu, (event) => {
      event.stopPropagation();
      state.menu.classList.toggle("open");
    });
    const closeButton = makeButton("Close PDF", svg.close, () => closeViewer());
    const brand = document.createElement("div");
    brand.id = "edu-pdf-brand";
    brand.innerHTML = '<img id="edu-pdf-brand-mark" src="__EDUVIBE_PW_LOGO__" alt="PW logo"><span id="edu-pdf-brand-label">PDF</span>';
    left.append(menuButton, closeButton, brand);

    const right = document.createElement("div");
    right.className = "edu-pdf-group";
    const undoButton = makeButton("Undo last mark", svg.undo, undoMark);
    undoButton.dataset.action = "undo";
    undoButton.disabled = true;
    right.append(undoButton);
    toolbar.append(left, right);
    root.append(toolbar);

    const menu = document.createElement("div");
    menu.id = "edu-pdf-menu";
    state.menu = menu;
    const colorItem = document.createElement("label");
    colorItem.className = "edu-pdf-menu-item";
    colorItem.title = "Pen color";
    colorItem.innerHTML = `${svg.palette}<span>Pen Color</span>`;
    const colorWrap = document.createElement("span");
    colorWrap.id = "edu-pdf-color-wrap";
    const colorDot = document.createElement("span");
    colorDot.id = "edu-pdf-color-dot";
    colorDot.style.background = state.penColor;
    const colorPicker = document.createElement("input");
    colorPicker.id = "edu-pdf-color-picker";
    colorPicker.type = "color";
    colorPicker.value = state.penColor;
    colorPicker.setAttribute("aria-label", "Pen color");
    colorPicker.addEventListener("input", (event) => {
      state.penColor = event.target.value;
      colorDot.style.background = state.penColor;
      if (state.tool !== "pen") setDrawing(true);
    });
    colorWrap.append(colorDot, colorPicker);
    colorItem.append(colorWrap);
    menu.append(
      createMenuItem("PPT Mode", svg.ppt, "ppt", () => setPpt(true)),
      createMenuItem("Scroll Mode", svg.scroll, "scroll", () => setPpt(false)),
      document.createElement("div"),
      createMenuItem("Full Screen", svg.full, "fullscreen", fullScreen),
      createMenuItem("Invert / White PDF", svg.invert, "invert", () => setInvert(!state.inverted)),
      createMenuItem("Download PDF", svg.download, "download", downloadPdf),
      createMenuItem("Print", svg.print, "print", printPdf),
      createMenuItem("Reading Mode", svg.read, "read", () => setReading(!state.reading)),
      createMenuItem("Write / Draw", svg.draw, "draw", () => setDrawing(state.tool !== "pen")),
      createMenuItem("Erase marks", svg.erase, "erase", () => setEraser(state.tool !== "eraser")),
      createMenuItem("Undo last mark", svg.undo, "undo", undoMark),
      createMenuItem("Clear all marks", svg.clear, "clear", clearMarks),
      colorItem
    );
    menu.children[2].className = "edu-pdf-menu-divider";
    root.append(menu);

    document.body.append(root);
    state.root = root;
    setCanvasSize();
    addDrawingHandlers();
    if (!state.resizeListenerInstalled) {
      window.addEventListener("resize", () => {
        if (state.canvas) setCanvasSize();
      }, { passive: true });
      state.resizeListenerInstalled = true;
    }
    if (!history.state?.eduPdfViewer) history.pushState({ eduPdfViewer: true }, "", window.location.href);
    return true;
  }

  function openPdf(url) {
    if (!isPdfUrl(url)) return false;
    try {
      return createViewer(url);
    } catch {
      return false;
    }
  }

  function isDrmError(text) {
    return /REQUESTED_KEY_SYSTEM_CONFIG_UNAVAILABLE/i.test(text)
      || (/\b6001\b/.test(text) && /shaka|drm|key system/i.test(text));
  }

  function showChromeFallback() {
    if (state.fallbackButton || !document.body) return;
    const button = document.createElement("button");
    button.id = "edu-drm-fallback";
    button.type = "button";
    button.textContent = "Play in Chrome view";
    button.setAttribute("aria-label", "Play this lesson in Chrome's in-app view");
    button.addEventListener("click", () => {
      appCommand("window/open", { url: window.location.href, mode: "appbrowser" });
      button.disabled = true;
      button.textContent = "Opening in-app Chrome view…";
    }, { once: true });
    document.body.append(button);
    state.fallbackButton = button;
  }

  function inspectText(node) {
    if (!node) return;
    const text = node.textContent;
    if (text && text.length <= 1600 && isDrmError(text)) showChromeFallback();
  }

  function getMediaTargets() {
    return [...document.querySelectorAll("video, iframe[src]")].filter((element) => {
      if (element.closest("#edu-pdf-root")) return false;
      if (element.tagName === "VIDEO") return true;
      return /youtube|vimeo|player|video|mediadelivery|cloudfront|brightcove/i.test(element.src);
    });
  }

  function applyVideoLight(value) {
    state.light = Number(value) || 100;
    const filter = state.light === 100 ? "" : `brightness(${state.light}%)`;
    getMediaTargets().forEach((element) => {
      element.style.filter = filter;
      element.dataset.eduLight = String(state.light);
    });
    const label = document.querySelector("#edu-video-value");
    if (label) label.textContent = `${state.light}%`;
  }

  function createVideoLight() {
    const mediaTargets = getMediaTargets();
    mediaTargets.forEach((element) => {
      element.style.scale = "1.23";
      element.style.transformOrigin = "center center";
    });

    if (!state.lightButton) {
      const wrapper = document.createElement("div");
      wrapper.id = "edu-video-tools";
      const button = makeButton("Video brightness", svg.light, () => {
        state.lightPanel.classList.toggle("open");
      });
      button.id = "edu-video-light";
      const panel = document.createElement("div");
      panel.id = "edu-video-panel";
      panel.innerHTML = '<strong id="edu-video-value">100%</strong><input type="range" min="50" max="200" value="100" step="1" aria-label="Video brightness"><div id="edu-video-presets"></div>';
      const range = panel.querySelector("input");
      range.addEventListener("input", () => applyVideoLight(range.value));
      const presets = panel.querySelector("#edu-video-presets");
      [125, 150, 175, 200].forEach((value) => {
        const preset = document.createElement("button");
        preset.type = "button";
        preset.textContent = `${value}%`;
        preset.addEventListener("click", () => {
          range.value = String(value);
          applyVideoLight(value);
        });
        presets.append(preset);
      });
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Reset";
      reset.addEventListener("click", () => {
        range.value = "100";
        applyVideoLight(100);
      });
      presets.append(reset);
      wrapper.append(button, panel);
      document.body.append(wrapper);
      state.lightButton = button;
      state.lightPanel = panel;
    }

    const visible = mediaTargets.length > 0;
    state.lightButton.parentElement.style.display = visible ? "block" : "none";
    if (!visible && state.light !== 100) applyVideoLight(100);
  }

  function queueMediaSync() {
    if (state.mediaSyncTimer) return;
    state.mediaSyncTimer = window.setTimeout(() => {
      state.mediaSyncTimer = 0;
      createVideoLight();
    }, 350);
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!target || !isPdfUrl(target.href)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    openPdf(target.href);
  }, true);

  const originalOpen = window.open;
  window.open = function (url, ...args) {
    if (isPdfUrl(url)) {
      openPdf(url);
      return null;
    }
    return originalOpen.call(window, url, ...args);
  };

  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    if (isPdfUrl(this.href)) {
      openPdf(this.href);
      return;
    }
    return originalAnchorClick.apply(this, args);
  };

  window.addEventListener("popstate", () => {
    if (state.root) closeViewer(true);
    if (state.menu?.classList.contains("open")) {
      state.menu.classList.remove("open");
    } else if (state.root) {
      closeViewer();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.menu?.classList.contains("open")) state.menu.classList.remove("open");
    else if (state.root) closeViewer();
    if (state.lightPanel) state.lightPanel.classList.remove("open");
  });

  document.addEventListener("error", (event) => {
    if (event.target instanceof HTMLMediaElement) {
      showChromeFallback();
    }
  }, true);

  function startObservers() {
    if (!document.body) return;
    state.mutationObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          inspectText(record.target);
        } else {
          for (const node of record.addedNodes) inspectText(node);
        }
      }
      if (records.some((record) => record.type === "childList")) queueMediaSync();
    });
    state.mutationObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    queueMediaSync();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObservers, { once: true });
  } else {
    startObservers();
  }

  window.EduvibePdfViewer = { open: openPdf, showChromeFallback };
})();
