/* global PromptStorage */
(function () {
  const statsEl = document.getElementById("stats");
  const statusEl = document.getElementById("status");
  const sortByEl = document.getElementById("sort-by");

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.classList.toggle("err", Boolean(isError));
  }

  function refresh() {
    PromptStorage.getAll(({ prompts, settings }) => {
      const favorites = prompts.filter((p) => p.favorite).length;
      statsEl.textContent =
        prompts.length +
        " prompt" +
        (prompts.length === 1 ? "" : "s") +
        (favorites ? " · " + favorites + " favorite" + (favorites === 1 ? "" : "s") : "");
      sortByEl.value = settings.sortBy || "updatedAt";
    });
  }

  document.getElementById("export-json").addEventListener("click", () => {
    PromptStorage.exportPayload((payload) => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "gemini-prompts-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(url);
      setStatus("Exported " + payload.prompts.length + " prompts");
    });
  });

  document.getElementById("import-file").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const mode =
      (document.querySelector('input[name="import-mode"]:checked') || {}).value || "merge";

    if (mode === "replace" && !confirm("Replace all prompts with this file?")) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result || ""));
      } catch (_err) {
        setStatus("Invalid JSON file", true);
        return;
      }

      PromptStorage.importPrompts(parsed, mode, (err, next) => {
        if (err) {
          setStatus(err.message || "Import failed", true);
          return;
        }
        refresh();
        setStatus("Imported · " + next.length + " prompts total");
      });
    };
    reader.onerror = () => setStatus("Could not read file", true);
    reader.readAsText(file);
  });

  document.getElementById("clear-all").addEventListener("click", () => {
    if (!confirm("Delete all saved prompts? This cannot be undone.")) return;
    PromptStorage.clearPrompts(() => {
      refresh();
      setStatus("All prompts cleared");
    });
  });

  document.getElementById("save-settings").addEventListener("click", () => {
    PromptStorage.getAll(({ settings }) => {
      PromptStorage.setSettings(
        Object.assign({}, settings, {
          sortBy: sortByEl.value,
        }),
        () => setStatus("Settings saved")
      );
    });
  });

  refresh();
})();
