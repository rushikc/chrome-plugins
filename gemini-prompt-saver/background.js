const DEFAULTS = {
  prompts: [],
  settings: {
    sortBy: "updatedAt",
    sortDir: "desc",
    defaultInsertMode: "append",
  },
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(Object.keys(DEFAULTS), (stored) => {
    const toSet = {};
    for (const [key, value] of Object.entries(DEFAULTS)) {
      if (stored[key] === undefined) {
        toSet[key] = value;
      }
    }
    if (Object.keys(toSet).length > 0) {
      chrome.storage.local.set(toSet);
    }
  });
});

function isGeminiUrl(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return (
      host === "gemini.google.com" ||
      host.endsWith(".gemini.google.com") ||
      host === "bard.google.com" ||
      host.endsWith(".bard.google.com")
    );
  } catch (_err) {
    return false;
  }
}

chrome.action.onClicked.addListener((tab) => {
  if (!tab || !tab.id || !isGeminiUrl(tab.url)) {
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PANEL" }, () => {
    void chrome.runtime.lastError;
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage(() => {
      sendResponse({ ok: !chrome.runtime.lastError });
    });
    return true;
  }
  return false;
});
