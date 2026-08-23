(() => {
  const OVERLAY_CLASS = "vso-overlay";
  const TICK_MS = 300;
  const SCAN_MS = 1000;

  let settings = {
    enabled: true,
    unitId: "UNIT-7F3A-9B2C-0041",
    matchName: "BEST Plays of the 2019 NBA Finals",
    overlayTop: null,
    overlayLeft: null,
  };

  /** @type {Map<HTMLVideoElement, { overlay: HTMLElement, ticker: number, sim: object, resizeObserver: ResizeObserver | null, onScrollOrResize: (() => void) | null, mode: string, dragCleanup: (() => void) | null, customPosition: boolean }>} */
  const tracked = new Map();

  function isYouTube() {
    return /(^|\.)youtube\.com$/i.test(window.location.hostname);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function createSimState() {
    return {
      bitrate: 12.0,
      fps: 59.94,
      buffer: 98.2,
    };
  }

  function formatBitrate(mbps) {
    return `${mbps.toFixed(2)} Mbps`;
  }

  function formatFps(fps) {
    return fps.toFixed(2);
  }

  function formatBuffer(pct) {
    return `${pct.toFixed(1)}%`;
  }

  function formatResolution() {
    return "2K RES";
  }

  function isMainVideo(video) {
    if (isYouTube()) {
      return video.classList.contains("html5-main-video");
    }
    return true;
  }

  function isVideoUsable(video) {
    if (!document.contains(video) || !isMainVideo(video)) {
      return false;
    }

    const rect = video.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) {
      return false;
    }

    const style = window.getComputedStyle(video);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  function ensureRelativePosition(element) {
    const style = window.getComputedStyle(element);
    if (style.position === "static") {
      element.style.position = "relative";
    }
  }

  function getOverlayMount(video) {
    if (isYouTube()) {
      const player =
        video.closest("#movie_player") ||
        document.querySelector("#movie_player") ||
        video.closest(".html5-video-player");

      if (player) {
        const overlays = player.querySelector(".ytp-overlays-container");
        return { container: overlays || player, mode: "absolute" };
      }
    }

    const container = video.parentElement;
    if (container) {
      ensureRelativePosition(container);
      return { container, mode: "absolute" };
    }

    return { container: document.documentElement, mode: "fixed" };
  }

  function line(label, value) {
    const row = document.createElement("span");
    row.className = "vso-line";

    const labelEl = document.createElement("span");
    labelEl.className = "vso-label";
    labelEl.textContent = `${label}:`;

    const valueEl = document.createElement("span");
    valueEl.className = "vso-value";
    valueEl.textContent = value;

    row.appendChild(labelEl);
    row.appendChild(valueEl);
    return row;
  }

  function buildOverlay(video, sim, mount) {
    const overlay = document.createElement("div");
    overlay.className = OVERLAY_CLASS;
    overlay.classList.toggle("vso-overlay--fixed", mount.mode === "fixed");

    overlay.appendChild(line("UID", settings.unitId));
    overlay.appendChild(line("MATCH", settings.matchName));
    overlay.appendChild(line("BITRATE", formatBitrate(sim.bitrate)));
    overlay.appendChild(line("FPS", formatFps(sim.fps)));
    overlay.appendChild(line("RES", formatResolution(video)));
    overlay.appendChild(line("BUFFER", formatBuffer(sim.buffer)));

    mount.container.appendChild(overlay);
    return overlay;
  }

  function updateOverlayContent(video, overlay, sim) {
    overlay.children[0].querySelector(".vso-value").textContent = settings.unitId;
    overlay.children[1].querySelector(".vso-value").textContent = settings.matchName;
    overlay.children[2].querySelector(".vso-value").textContent = formatBitrate(sim.bitrate);
    overlay.children[3].querySelector(".vso-value").textContent = formatFps(sim.fps);
    overlay.children[4].querySelector(".vso-value").textContent = formatResolution(video);
    overlay.children[5].querySelector(".vso-value").textContent = formatBuffer(sim.buffer);
  }

  function positionFixedOverlay(video, overlay) {
    const rect = video.getBoundingClientRect();
    overlay.style.top = `${Math.max(0, rect.top + 16)}px`;
    overlay.style.left = `${Math.max(0, rect.left + 16)}px`;
  }

  function applySavedPosition(overlay) {
    if (settings.overlayTop !== null && settings.overlayLeft !== null) {
      overlay.style.top = `${settings.overlayTop}px`;
      overlay.style.left = `${settings.overlayLeft}px`;
      overlay.dataset.vsoCustomPosition = "1";
      return true;
    }
    return false;
  }

  function saveOverlayPosition(overlay, top, left) {
    overlay.dataset.vsoCustomPosition = "1";
    settings.overlayTop = top;
    settings.overlayLeft = left;
    if (chrome?.storage?.local) {
      chrome.storage.local.set({ overlayTop: top, overlayLeft: left });
    }
  }

  function clampOverlayPosition(overlay, mount) {
    const container = overlay.offsetParent instanceof HTMLElement ? overlay.offsetParent : mount.container;
    const maxLeft = Math.max(0, container.clientWidth - overlay.offsetWidth);
    const maxTop = Math.max(0, container.clientHeight - overlay.offsetHeight);
    const top = clamp(parseFloat(overlay.style.top) || 16, 0, maxTop);
    const left = clamp(parseFloat(overlay.style.left) || 16, 0, maxLeft);
    overlay.style.top = `${top}px`;
    overlay.style.left = `${left}px`;
    return { top, left };
  }

  function makeDraggable(overlay, mount) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    const onMouseMove = (event) => {
      if (!dragging) {
        return;
      }

      const left = startLeft + (event.clientX - startX);
      const top = startTop + (event.clientY - startY);
      overlay.style.left = `${left}px`;
      overlay.style.top = `${top}px`;
      clampOverlayPosition(overlay, mount);
    };

    const onMouseUp = () => {
      if (!dragging) {
        return;
      }

      dragging = false;
      overlay.classList.remove("vso-overlay--dragging");
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);

      const { top, left } = clampOverlayPosition(overlay, mount);
      saveOverlayPosition(overlay, top, left);
    };

    overlay.addEventListener("mousedown", (event) => {
      if (event.button !== 0) {
        return;
      }

      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      startLeft = overlay.offsetLeft;
      startTop = overlay.offsetTop;
      overlay.classList.add("vso-overlay--dragging");
      event.preventDefault();
      event.stopPropagation();

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    });

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }

  function tickSim(sim) {
    sim.bitrate = clamp(sim.bitrate * (1 + (Math.random() - 0.5) * 0.1), 9.0, 16.0);
    sim.fps = clamp(sim.fps + (Math.random() - 0.5) * 0.2, 23.97, 60.0);
    sim.buffer = clamp(sim.buffer + (Math.random() - 0.5) * 1.5, 95.0, 100.0);
  }

  function bindVideoEvents(video) {
    const retry = () => attachOverlay(video);
    for (const eventName of ["loadedmetadata", "loadeddata", "playing", "canplay", "resize"]) {
      video.addEventListener(eventName, retry);
    }
  }

  function attachOverlay(video) {
    if (tracked.has(video) || !settings.enabled || !isVideoUsable(video)) {
      return;
    }

    const mount = getOverlayMount(video);
    ensureRelativePosition(mount.container);

    const sim = createSimState();
    const overlay = buildOverlay(video, sim, mount);
    const customPosition = applySavedPosition(overlay);
    const dragCleanup = makeDraggable(overlay, mount);

    if (mount.mode === "fixed" && !customPosition) {
      positionFixedOverlay(video, overlay);
    } else if (!customPosition) {
      clampOverlayPosition(overlay, mount);
    }

    const ticker = window.setInterval(() => {
      if (!document.contains(video) || !document.contains(overlay)) {
        detachOverlay(video);
        return;
      }
      tickSim(sim);
      updateOverlayContent(video, overlay, sim);
      if (mount.mode === "fixed" && !overlay.dataset.vsoCustomPosition) {
        positionFixedOverlay(video, overlay);
      }
    }, TICK_MS);

    let resizeObserver = null;
    let onScrollOrResize = null;

    if (mount.mode === "fixed" && !overlay.dataset.vsoCustomPosition) {
      onScrollOrResize = () => positionFixedOverlay(video, overlay);
      window.addEventListener("scroll", onScrollOrResize, true);
      window.addEventListener("resize", onScrollOrResize);

      resizeObserver = new ResizeObserver(() => {
        positionFixedOverlay(video, overlay);
      });
      resizeObserver.observe(video);
    } else {
      resizeObserver = new ResizeObserver(() => {
        updateOverlayContent(video, overlay, sim);
        clampOverlayPosition(overlay, mount);
      });
      resizeObserver.observe(video);
    }

    tracked.set(video, {
      overlay,
      ticker,
      sim,
      resizeObserver,
      onScrollOrResize,
      mode: mount.mode,
      dragCleanup,
      customPosition,
    });
  }

  function detachOverlay(video) {
    const entry = tracked.get(video);
    if (!entry) {
      return;
    }

    clearInterval(entry.ticker);
    entry.resizeObserver?.disconnect();
    entry.dragCleanup?.();
    if (entry.onScrollOrResize) {
      window.removeEventListener("scroll", entry.onScrollOrResize, true);
      window.removeEventListener("resize", entry.onScrollOrResize);
    }
    entry.overlay.remove();
    tracked.delete(video);
  }

  function detachAll() {
    for (const video of [...tracked.keys()]) {
      detachOverlay(video);
    }
  }

  function refreshStaticFields() {
    for (const [video, entry] of tracked) {
      updateOverlayContent(video, entry.overlay, entry.sim);
    }
  }

  function findVideos() {
    if (isYouTube()) {
      const main = document.querySelector("video.html5-main-video");
      return main ? [main] : [];
    }
    return [...document.querySelectorAll("video")];
  }

  function scanVideos() {
    if (!settings.enabled) {
      return;
    }

    const videos = findVideos();
    for (const video of videos) {
      bindVideoEvents(video);
      attachOverlay(video);
    }

    for (const video of [...tracked.keys()]) {
      if (!document.contains(video) || !isVideoUsable(video)) {
        detachOverlay(video);
      }
    }
  }

  function initObserver() {
    const observer = new MutationObserver(() => {
      scanVideos();
    });

    const target = document.documentElement || document.body;
    if (target) {
      observer.observe(target, { childList: true, subtree: true });
    }
  }

  function initYouTubeHooks() {
    if (!isYouTube()) {
      return;
    }

    document.addEventListener("yt-navigate-finish", () => {
      detachAll();
      window.setTimeout(scanVideos, 300);
      window.setTimeout(scanVideos, 1200);
    });
  }

  function loadSettings(callback) {
    if (!chrome?.storage?.local) {
      callback();
      return;
    }

    chrome.storage.local.get(["enabled", "unitId", "matchName", "overlayTop", "overlayLeft"], (stored) => {
      settings = {
        enabled: stored.enabled !== false,
        unitId: stored.unitId || settings.unitId,
        matchName: stored.matchName || settings.matchName,
        overlayTop: stored.overlayTop ?? null,
        overlayLeft: stored.overlayLeft ?? null,
      };
      callback();
    });
  }

  function boot() {
    scanVideos();
    initObserver();
    initYouTubeHooks();

    window.setInterval(scanVideos, SCAN_MS);

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") {
        return;
      }

      if (changes.enabled !== undefined) {
        settings.enabled = changes.enabled.newValue !== false;
        if (!settings.enabled) {
          detachAll();
        } else {
          scanVideos();
        }
      }

      if (changes.unitId !== undefined) {
        settings.unitId = changes.unitId.newValue;
        refreshStaticFields();
      }

      if (changes.matchName !== undefined) {
        settings.matchName = changes.matchName.newValue;
        refreshStaticFields();
      }

      if (changes.overlayTop !== undefined || changes.overlayLeft !== undefined) {
        if (changes.overlayTop !== undefined) {
          settings.overlayTop = changes.overlayTop.newValue ?? null;
        }
        if (changes.overlayLeft !== undefined) {
          settings.overlayLeft = changes.overlayLeft.newValue ?? null;
        }
        for (const entry of tracked.values()) {
          if (settings.overlayTop !== null && settings.overlayLeft !== null) {
            entry.overlay.style.top = `${settings.overlayTop}px`;
            entry.overlay.style.left = `${settings.overlayLeft}px`;
            entry.overlay.dataset.vsoCustomPosition = "1";
          }
        }
      }
    });
  }

  if (isYouTube() && window !== window.top) {
    return;
  }

  loadSettings(boot);
})();
