const DEFAULTS = {
  enabled: true,
  unitId: "UNIT-7F3A-9B2C-0041",
  matchName: "BEST Plays of the 2019 NBA Finals",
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
