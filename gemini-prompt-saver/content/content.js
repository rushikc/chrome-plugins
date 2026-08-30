/* Content script — routes messages; panel owns in-page UI */
(function () {
  function pickAdapter() {
    const host = location.hostname || "";
    if (host === "gemini.google.com" || host.endsWith(".gemini.google.com")) {
      return typeof GeminiAdapter !== "undefined" ? GeminiAdapter : null;
    }
    if (host === "bard.google.com" || host.endsWith(".bard.google.com")) {
      return typeof GeminiAdapter !== "undefined" ? GeminiAdapter : null;
    }
    return null;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) {
      sendResponse({ ok: false, reason: "Invalid message" });
      return false;
    }

    if (message.type === "TOGGLE_PANEL") {
      if (typeof GpsPanel !== "undefined" && GpsPanel.toggle) {
        GpsPanel.toggle();
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, reason: "Panel not ready" });
      }
      return false;
    }

    const adapter = pickAdapter();
    if (!adapter) {
      sendResponse({ ok: false, reason: "Unsupported page" });
      return false;
    }

    if (message.type === "INSERT_PROMPT") {
      Promise.resolve(adapter.insertText(message.text || "", { mode: message.mode || "append" }))
        .then((result) => sendResponse(result))
        .catch((err) =>
          sendResponse({ ok: false, reason: err && err.message ? err.message : "Insert failed" })
        );
      return true;
    }

    if (message.type === "EXPORT_CHAT") {
      Promise.resolve(adapter.exportChat())
        .then((result) => sendResponse(result))
        .catch((err) =>
          sendResponse({ ok: false, reason: err && err.message ? err.message : "Export failed" })
        );
      return true;
    }

    sendResponse({ ok: false, reason: "Unknown message type" });
    return false;
  });
})();
