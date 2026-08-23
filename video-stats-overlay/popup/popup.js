const enabledEl = document.getElementById("enabled");
const openOptionsEl = document.getElementById("open-options");

chrome.storage.local.get(["enabled"], (stored) => {
  enabledEl.checked = stored.enabled !== false;
});

enabledEl.addEventListener("change", () => {
  chrome.storage.local.set({ enabled: enabledEl.checked });
});

openOptionsEl.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});
