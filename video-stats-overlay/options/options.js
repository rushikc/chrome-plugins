const DEFAULTS = {
  unitId: "UNIT-7F3A-9B2C-0041",
  matchName: "BEST Plays of the 2019 NBA Finals",
};

const form = document.getElementById("settings-form");
const unitIdEl = document.getElementById("unitId");
const matchNameEl = document.getElementById("matchName");
const resetEl = document.getElementById("reset");
const statusEl = document.getElementById("status");

function showStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function loadSettings() {
  chrome.storage.local.get(["unitId", "matchName"], (stored) => {
    unitIdEl.value = stored.unitId || DEFAULTS.unitId;
    matchNameEl.value = stored.matchName || DEFAULTS.matchName;
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const unitId = unitIdEl.value.trim();
  const matchName = matchNameEl.value.trim();

  if (!unitId || !matchName) {
    showStatus("Both fields are required.", true);
    return;
  }

  chrome.storage.local.set({ unitId, matchName }, () => {
    showStatus("Settings saved.");
  });
});

resetEl.addEventListener("click", () => {
  unitIdEl.value = DEFAULTS.unitId;
  matchNameEl.value = DEFAULTS.matchName;

  chrome.storage.local.set(
    { unitId: DEFAULTS.unitId, matchName: DEFAULTS.matchName },
    () => {
      showStatus("Reset to defaults and saved.");
    }
  );
});

loadSettings();
