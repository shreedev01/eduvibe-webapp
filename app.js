const frame = document.querySelector("#portal-frame");
const portal = document.querySelector("#portal");
const shell = document.querySelector(".app-shell");
const zoomLabel = document.querySelector("#zoom-level");
const fullscreenButton = document.querySelector("#fullscreen");

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 1.5;
const ZOOM_STEP = 0.1;
let zoom = 1.23;

function updateZoom(nextZoom) {
  zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextZoom * 100) / 100));
  frame.style.transform = `scale(${zoom})`;
  frame.style.width = `${100 / zoom}%`;
  frame.style.height = `${100 / zoom}%`;
  zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
}

document.querySelector("#zoom-in").addEventListener("click", () => updateZoom(zoom + ZOOM_STEP));
document.querySelector("#zoom-out").addEventListener("click", () => updateZoom(zoom - ZOOM_STEP));

frame.addEventListener("load", () => {
  portal.classList.add("portal-loaded");
});

fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }

    await shell.requestFullscreen();
  } catch {
    fullscreenButton.title = "Fullscreen is not available in this browser";
  }
});

document.addEventListener("fullscreenchange", () => {
  const isFullscreen = Boolean(document.fullscreenElement);
  fullscreenButton.setAttribute("aria-label", isFullscreen ? "Exit fullscreen" : "Enter fullscreen");
  fullscreenButton.title = isFullscreen ? "Exit fullscreen" : "Fullscreen";
});

updateZoom(zoom);
