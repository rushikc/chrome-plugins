/* global PromptStorage, GeminiAdapter, chrome */
(function (global) {
  const HOST_ID = "gps-host";
  const ROOT_CLASS = "gps-root";
  const OPEN_CLASS = "gps-open";

  let root = null;
  let shadow = null;
  let open = false;
  let favoritesOnly = false;
  let toastTimer = null;
  let styleLoaded = false;
  let inserting = false;

  const els = {};

  function $(sel, ctx) {
    return (ctx || shadow).querySelector(sel);
  }

  function showToast(message, kind) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.remove("hidden", "ok", "err");
    if (kind) els.toast.classList.add(kind);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2600);
  }

  function setOpen(next) {
    open = Boolean(next);
    document.documentElement.classList.toggle(OPEN_CLASS, open);
    if (root) root.classList.toggle("is-open", open);
    if (els.fab) {
      els.fab.setAttribute("aria-expanded", String(open));
      els.fab.title = open ? "Close prompts" : "Open prompts";
    }
    if (open) {
      refreshList();
      if (els.search) els.search.focus();
    }
  }

  function toggle() {
    setOpen(!open);
  }

  function persistSettings() {
    PromptStorage.getAll(({ settings }) => {
      PromptStorage.setSettings(
        Object.assign({}, settings, {
          sortBy: els.sortBy ? els.sortBy.value : settings.sortBy,
        })
      );
    });
  }

  function showList() {
    if (els.listView) els.listView.classList.remove("hidden");
    if (els.editView) els.editView.classList.add("hidden");
    refreshList();
  }

  function showEdit(prompt) {
    if (els.listView) els.listView.classList.add("hidden");
    if (els.editView) els.editView.classList.remove("hidden");
    els.promptId.value = prompt ? prompt.id : "";
    els.title.value = prompt ? prompt.title : "";
    els.body.value = prompt ? prompt.body : "";
    els.tags.value = prompt ? (prompt.tags || []).join(", ") : "";
    els.favorite.checked = prompt ? Boolean(prompt.favorite) : false;
    els.deletePrompt.classList.toggle("hidden", !prompt);
    els.copyBody.disabled = false;
    els.title.focus();
  }

  function previewText(body) {
    return String(body || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function insertPrompt(prompt, cardEl) {
    if (inserting) return;
    const text = prompt && prompt.body;
    if (!text || !String(text).trim()) {
      showToast("Prompt is empty", "err");
      return;
    }
    if (typeof GeminiAdapter === "undefined" || !GeminiAdapter.insertText) {
      showToast("Gemini adapter unavailable", "err");
      return;
    }

    inserting = true;
    if (cardEl) cardEl.classList.add("inserting");

    try {
      const result = await GeminiAdapter.insertText(text, { mode: "append" });
      if (!result || !result.ok) {
        showToast((result && result.reason) || "Insert failed", "err");
        return;
      }
      PromptStorage.recordUsage(prompt.id, () => {
        showToast("Inserted into Gemini", "ok");
        refreshList();
      });
    } catch (err) {
      showToast(err && err.message ? err.message : "Insert failed", "err");
    } finally {
      inserting = false;
      if (cardEl) cardEl.classList.remove("inserting");
    }
  }

  async function copyPromptBody(prompt) {
    const text = prompt && prompt.body;
    if (!text || !String(text).trim()) {
      showToast("Prompt is empty", "err");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("Prompt copied", "ok");
    } catch (_err) {
      showToast("Could not copy", "err");
    }
  }

  function renderCard(prompt) {
    const card = document.createElement("div");
    card.className = "card";
    card.setAttribute("role", "button");
    card.tabIndex = 0;

    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = prompt.title;

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const star = document.createElement("button");
    star.type = "button";
    star.className = "mini star" + (prompt.favorite ? " on" : "");
    star.title = prompt.favorite ? "Unfavorite" : "Favorite";
    star.setAttribute("aria-label", star.title);
    star.textContent = prompt.favorite ? "★" : "☆";
    star.addEventListener("click", (event) => {
      event.stopPropagation();
      PromptStorage.savePrompt(
        {
          id: prompt.id,
          title: prompt.title,
          body: prompt.body,
          tags: prompt.tags,
          favorite: !prompt.favorite,
        },
        () => refreshList()
      );
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "mini";
    copyBtn.title = "Copy";
    copyBtn.setAttribute("aria-label", "Copy");
    copyBtn.textContent = "⧉";
    copyBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      copyPromptBody(prompt);
    });

    const insertBtn = document.createElement("button");
    insertBtn.type = "button";
    insertBtn.className = "mini";
    insertBtn.title = "Insert into Gemini";
    insertBtn.setAttribute("aria-label", "Insert into Gemini");
    insertBtn.textContent = "↵";
    insertBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      insertPrompt(prompt, card);
    });

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "mini";
    edit.title = "Edit";
    edit.setAttribute("aria-label", "Edit");
    edit.textContent = "✎";
    edit.addEventListener("click", (event) => {
      event.stopPropagation();
      showEdit(prompt);
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "mini danger";
    del.title = "Delete";
    del.setAttribute("aria-label", "Delete");
    del.textContent = "✕";
    del.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!confirm('Delete "' + prompt.title + '"?')) return;
      PromptStorage.deletePrompt(prompt.id, () => {
        showToast("Deleted", "ok");
        refreshList();
      });
    });

    actions.appendChild(star);
    actions.appendChild(copyBtn);
    actions.appendChild(insertBtn);
    actions.appendChild(edit);
    actions.appendChild(del);

    const preview = document.createElement("div");
    preview.className = "card-preview";
    preview.textContent = previewText(prompt.body) || "(empty)";

    const meta = document.createElement("div");
    meta.className = "card-meta";
    (prompt.tags || []).slice(0, 4).forEach((tag) => {
      const chip = document.createElement("span");
      chip.className = "tag";
      chip.textContent = tag;
      meta.appendChild(chip);
    });
    if (prompt.usageCount > 0) {
      const hint = document.createElement("span");
      hint.className = "meta-hint";
      hint.textContent = "used " + prompt.usageCount + "×";
      meta.appendChild(hint);
    }

    card.appendChild(title);
    card.appendChild(actions);
    card.appendChild(preview);
    card.appendChild(meta);

    const doCopy = () => copyPromptBody(prompt);
    card.addEventListener("click", doCopy);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        doCopy();
      }
    });

    return card;
  }

  function refreshList() {
    if (!els.promptList) return;
    const query = els.search ? els.search.value : "";
    const sortBy = els.sortBy ? els.sortBy.value : "updatedAt";
    PromptStorage.listPrompts(
      { query, sortBy, favoritesOnly, sortDir: sortBy === "title" ? "asc" : "desc" },
      (list) => {
        els.promptList.innerHTML = "";
        if (!list.length) {
          els.emptyState.classList.remove("hidden");
          return;
        }
        els.emptyState.classList.add("hidden");
        list.forEach((prompt) => {
          els.promptList.appendChild(renderCard(prompt));
        });
      }
    );
  }

  function collectForm() {
    return {
      id: els.promptId.value || undefined,
      title: els.title.value,
      body: els.body.value,
      tags: els.tags.value,
      favorite: els.favorite.checked,
    };
  }

  function buildMarkup() {
    return (
      '<div class="' +
      ROOT_CLASS +
      '">' +
      '<button type="button" class="fab fab-copy" id="gps-copy-chat" title="Copy current Gemini chat as Markdown" aria-label="Copy chat">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect x="8" y="8" width="12" height="12" rx="2"/>' +
      '<path d="M4 16V6a2 2 0 0 1 2-2h10"/>' +
      "</svg>" +
      "</button>" +
      '<button type="button" class="fab" id="gps-fab" aria-expanded="false" title="Open prompts" aria-label="Open prompts">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M5 7h14M5 12h10M5 17h7"/>' +
      "</svg>" +
      "</button>" +
      '<div class="toast hidden" id="toast" role="status" aria-live="polite"></div>' +
      '<aside class="panel" id="gps-panel" role="dialog" aria-label="Prompt library">' +
      '<header class="panel-header">' +
      "<h1>Prompts</h1>" +
      '<div class="header-right">' +
      '<button type="button" class="icon-btn" id="close-panel" title="Close" aria-label="Close">×</button>' +
      "</div>" +
      "</header>" +
      '<div class="actions">' +
      '<input class="search" id="search" type="search" placeholder="Search title, body, tags…" autocomplete="off" spellcheck="false" />' +
      '<button type="button" class="btn primary" id="new-prompt">+ New</button>' +
      "</div>" +
      '<div class="toolbar">' +
      '<label class="sr-only" for="sort-by">Sort</label>' +
      '<select class="select" id="sort-by" aria-label="Sort prompts">' +
      '<option value="updatedAt">Recent</option>' +
      '<option value="createdAt">Created</option>' +
      '<option value="title">A–Z</option>' +
      '<option value="usageCount">Most used</option>' +
      '<option value="lastUsedAt">Last used</option>' +
      '<option value="favoritesFirst">Favorites first</option>' +
      "</select>" +
      '<button type="button" class="chip" id="favorites-only" aria-pressed="false">Favorites</button>' +
      "</div>" +
      '<div class="views">' +
      '<section id="list-view">' +
      '<p class="insert-hint">Click a prompt to copy · use icons to insert or edit</p>' +
      '<div class="prompt-list" id="prompt-list" role="list"></div>' +
      '<p class="empty hidden" id="empty-state">Save prompts you reuse in Gemini.</p>' +
      "</section>" +
      '<section id="edit-view" class="hidden">' +
      '<button type="button" class="back" id="back">← Back</button>' +
      '<form class="prompt-form" id="prompt-form">' +
      '<input type="hidden" id="prompt-id" />' +
      '<label class="field">Title<input id="prompt-title" type="text" maxlength="120" required placeholder="Short name" /></label>' +
      '<label class="field">Prompt<textarea id="prompt-body" rows="8" required placeholder="Paste or write the full prompt…"></textarea></label>' +
      '<label class="field">Tags<input id="prompt-tags" type="text" placeholder="dev, review, comma-separated" /></label>' +
      '<label class="field favorite-row"><input id="prompt-favorite" type="checkbox" /> Favorite</label>' +
      '<div class="form-actions">' +
      '<button type="submit" class="btn primary">Save</button>' +
      '<button type="button" class="btn ghost" id="copy-body">Copy</button>' +
      '<button type="button" class="btn danger" id="delete-prompt">Delete</button>' +
      "</div>" +
      "</form>" +
      "</section>" +
      "</div>" +
      '<footer class="footer">' +
      '<button type="button" class="footer-link" id="open-options">Options · import / export</button>' +
      "</footer>" +
      "</aside>" +
      "</div>"
    );
  }

  function cacheEls() {
    els.fab = $("#gps-fab");
    els.copyChat = $("#gps-copy-chat");
    els.panel = $("#gps-panel");
    els.close = $("#close-panel");
    els.search = $("#search");
    els.sortBy = $("#sort-by");
    els.favoritesOnly = $("#favorites-only");
    els.newPrompt = $("#new-prompt");
    els.listView = $("#list-view");
    els.editView = $("#edit-view");
    els.promptList = $("#prompt-list");
    els.emptyState = $("#empty-state");
    els.back = $("#back");
    els.form = $("#prompt-form");
    els.promptId = $("#prompt-id");
    els.title = $("#prompt-title");
    els.body = $("#prompt-body");
    els.tags = $("#prompt-tags");
    els.favorite = $("#prompt-favorite");
    els.copyBody = $("#copy-body");
    els.deletePrompt = $("#delete-prompt");
    els.openOptions = $("#open-options");
    els.toast = $("#toast");
  }

  function bindEvents() {
    els.fab.addEventListener("click", toggle);
    els.close.addEventListener("click", () => setOpen(false));

    els.copyChat.addEventListener("click", async () => {
      if (typeof GeminiAdapter === "undefined" || !GeminiAdapter.exportChat) {
        showToast("Gemini adapter unavailable", "err");
        return;
      }
      try {
        const result = await GeminiAdapter.exportChat();
        if (!result || !result.ok) {
          showToast((result && result.reason) || "Could not export chat", "err");
          return;
        }
        await navigator.clipboard.writeText(result.markdown || "");
        showToast("Chat copied", "ok");
      } catch (err) {
        showToast(err && err.message ? err.message : "Could not export chat", "err");
      }
    });

    els.search.addEventListener("input", refreshList);
    els.sortBy.addEventListener("change", () => {
      persistSettings();
      refreshList();
    });
    els.favoritesOnly.addEventListener("click", () => {
      favoritesOnly = !favoritesOnly;
      els.favoritesOnly.setAttribute("aria-pressed", String(favoritesOnly));
      refreshList();
    });

    els.newPrompt.addEventListener("click", () => showEdit(null));
    els.back.addEventListener("click", showList);

    els.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = collectForm();
      if (!data.title.trim() || !data.body.trim()) {
        showToast("Title and prompt are required", "err");
        return;
      }
      PromptStorage.savePrompt(data, (saved) => {
        els.promptId.value = saved.id;
        els.deletePrompt.classList.remove("hidden");
        showToast("Saved", "ok");
        showList();
      });
    });

    els.form.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        els.form.requestSubmit();
      }
    });

    els.deletePrompt.addEventListener("click", () => {
      const id = els.promptId.value;
      if (!id) return;
      if (!confirm("Delete this prompt?")) return;
      PromptStorage.deletePrompt(id, () => {
        showToast("Deleted", "ok");
        showList();
      });
    });

    els.copyBody.addEventListener("click", async () => {
      const text = els.body.value;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Prompt copied", "ok");
      } catch (_err) {
        showToast("Could not copy", "err");
      }
    });

    els.openOptions.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" }, () => {
        void chrome.runtime.lastError;
      });
    });

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || !open) return;
        if (els.editView && !els.editView.classList.contains("hidden")) {
          event.preventDefault();
          showList();
          return;
        }
        event.preventDefault();
        setOpen(false);
      },
      true
    );

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes.prompts && open && els.listView && !els.listView.classList.contains("hidden")) {
        refreshList();
      }
    });
  }

  async function loadStyles() {
    if (styleLoaded) return;
    const url = chrome.runtime.getURL("content/panel.css");
    try {
      const res = await fetch(url);
      const css = await res.text();
      const style = document.createElement("style");
      style.textContent = css;
      shadow.appendChild(style);
      styleLoaded = true;
    } catch (_err) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      shadow.appendChild(link);
      styleLoaded = true;
    }
  }

  async function mount() {
    if (document.getElementById(HOST_ID)) {
      root = document.getElementById(HOST_ID).shadowRoot
        ? document.getElementById(HOST_ID).shadowRoot.querySelector("." + ROOT_CLASS)
        : null;
      return;
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    document.documentElement.appendChild(host);
    shadow = host.attachShadow({ mode: "open" });

    await loadStyles();

    const wrap = document.createElement("div");
    wrap.innerHTML = buildMarkup();
    shadow.appendChild(wrap.firstElementChild);
    root = shadow.querySelector("." + ROOT_CLASS);

    cacheEls();
    bindEvents();

    PromptStorage.getAll(({ settings }) => {
      if (els.sortBy) els.sortBy.value = settings.sortBy || "updatedAt";
      if (open) refreshList();
    });
  }

  function ensureMounted() {
    if (!document.getElementById(HOST_ID)) {
      mount();
    }
  }

  // SPA resilience: re-inject if Gemini wipes the host
  const observer = new MutationObserver(() => {
    ensureMounted();
  });

  function start() {
    mount().then(() => {
      observer.observe(document.documentElement, { childList: true });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

  global.GpsPanel = {
    toggle,
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => open,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
