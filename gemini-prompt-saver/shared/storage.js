/* global chrome */
(function (global) {
  const STORAGE_KEYS = ["prompts", "settings"];

  const DEFAULT_SETTINGS = {
    sortBy: "updatedAt",
    sortDir: "desc",
    defaultInsertMode: "append",
  };

  function uuid() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) {
      if (typeof tags === "string") {
        return tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      }
      return [];
    }
    return tags.map((t) => String(t).trim()).filter(Boolean);
  }

  function normalizePrompt(raw, now) {
    const createdAt = typeof raw.createdAt === "number" ? raw.createdAt : now;
    return {
      id: raw.id || uuid(),
      title: String(raw.title || "").trim() || "Untitled",
      body: String(raw.body || ""),
      tags: normalizeTags(raw.tags),
      favorite: Boolean(raw.favorite),
      usageCount: typeof raw.usageCount === "number" ? raw.usageCount : 0,
      createdAt,
      updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : createdAt,
      lastUsedAt: raw.lastUsedAt == null ? null : Number(raw.lastUsedAt),
    };
  }

  function getAll(callback) {
    chrome.storage.local.get(STORAGE_KEYS, (stored) => {
      callback({
        prompts: Array.isArray(stored.prompts) ? stored.prompts : [],
        settings: Object.assign({}, DEFAULT_SETTINGS, stored.settings || {}),
      });
    });
  }

  function setPrompts(prompts, callback) {
    chrome.storage.local.set({ prompts }, () => {
      if (callback) callback();
    });
  }

  function setSettings(settings, callback) {
    chrome.storage.local.set({ settings }, () => {
      if (callback) callback();
    });
  }

  function savePrompt(partial, callback) {
    getAll(({ prompts, settings }) => {
      const now = Date.now();
      const existingIndex = prompts.findIndex((p) => p.id === partial.id);
      let next;

      if (existingIndex >= 0) {
        const prev = prompts[existingIndex];
        next = normalizePrompt(
          Object.assign({}, prev, partial, {
            id: prev.id,
            createdAt: prev.createdAt,
            updatedAt: now,
            usageCount: prev.usageCount,
            lastUsedAt: prev.lastUsedAt,
          }),
          now
        );
        prompts = prompts.slice();
        prompts[existingIndex] = next;
      } else {
        next = normalizePrompt(
          Object.assign({}, partial, {
            id: partial.id || uuid(),
            createdAt: now,
            updatedAt: now,
            usageCount: 0,
            lastUsedAt: null,
          }),
          now
        );
        prompts = prompts.concat([next]);
      }

      setPrompts(prompts, () => callback && callback(next, settings));
    });
  }

  function deletePrompt(id, callback) {
    getAll(({ prompts }) => {
      const next = prompts.filter((p) => p.id !== id);
      setPrompts(next, () => callback && callback(next));
    });
  }

  function recordUsage(id, callback) {
    getAll(({ prompts }) => {
      const now = Date.now();
      const next = prompts.map((p) => {
        if (p.id !== id) return p;
        return Object.assign({}, p, {
          usageCount: (p.usageCount || 0) + 1,
          lastUsedAt: now,
        });
      });
      setPrompts(next, () => {
        const updated = next.find((p) => p.id === id) || null;
        if (callback) callback(updated);
      });
    });
  }

  function matchesQuery(prompt, query) {
    const q = String(query || "")
      .trim()
      .toLowerCase();
    if (!q) return true;
    if (prompt.title.toLowerCase().includes(q)) return true;
    if (prompt.body.toLowerCase().includes(q)) return true;
    return prompt.tags.some((t) => t.toLowerCase().includes(q));
  }

  function comparePrompts(a, b, sortBy, sortDir) {
    const dir = sortDir === "asc" ? 1 : -1;
    let cmp = 0;

    switch (sortBy) {
      case "title":
        cmp = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        break;
      case "createdAt":
        cmp = (a.createdAt || 0) - (b.createdAt || 0);
        break;
      case "usageCount":
        cmp = (a.usageCount || 0) - (b.usageCount || 0);
        break;
      case "lastUsedAt":
        cmp = (a.lastUsedAt || 0) - (b.lastUsedAt || 0);
        break;
      case "favoritesFirst":
        cmp = Number(b.favorite) - Number(a.favorite);
        if (cmp === 0) {
          cmp = (a.updatedAt || 0) - (b.updatedAt || 0);
          return cmp * -1;
        }
        return cmp;
      case "updatedAt":
      default:
        cmp = (a.updatedAt || 0) - (b.updatedAt || 0);
        break;
    }

    if (cmp === 0) {
      cmp = (a.updatedAt || 0) - (b.updatedAt || 0);
    }
    return cmp * dir;
  }

  function listPrompts(options, callback) {
    const opts = options || {};
    getAll(({ prompts, settings }) => {
      const sortBy = opts.sortBy || settings.sortBy || "updatedAt";
      const sortDir = opts.sortDir || settings.sortDir || "desc";
      const favoritesOnly = Boolean(opts.favoritesOnly);
      const query = opts.query || "";

      let list = prompts.filter((p) => matchesQuery(p, query));
      if (favoritesOnly) {
        list = list.filter((p) => p.favorite);
      }
      list = list.slice().sort((a, b) => comparePrompts(a, b, sortBy, sortDir));
      callback(list, settings);
    });
  }

  function importPrompts(incoming, mode, callback) {
    const items = Array.isArray(incoming) ? incoming : incoming && incoming.prompts;
    if (!Array.isArray(items)) {
      callback(new Error("Invalid import: expected an array of prompts"), null);
      return;
    }

    getAll(({ prompts }) => {
      const now = Date.now();
      const normalized = items.map((item) => normalizePrompt(item, now));

      let next;
      if (mode === "replace") {
        next = normalized;
      } else {
        const byId = new Map(prompts.map((p) => [p.id, p]));
        normalized.forEach((p) => {
          if (byId.has(p.id)) {
            const prev = byId.get(p.id);
            byId.set(
              p.id,
              normalizePrompt(
                Object.assign({}, prev, p, {
                  createdAt: prev.createdAt,
                  updatedAt: now,
                }),
                now
              )
            );
          } else {
            byId.set(p.id, p);
          }
        });
        next = Array.from(byId.values());
      }

      setPrompts(next, () => callback(null, next));
    });
  }

  function clearPrompts(callback) {
    setPrompts([], () => callback && callback());
  }

  function exportPayload(callback) {
    getAll(({ prompts, settings }) => {
      callback({
        version: 1,
        exportedAt: new Date().toISOString(),
        prompts,
        settings,
      });
    });
  }

  global.PromptStorage = {
    DEFAULT_SETTINGS,
    getAll,
    setSettings,
    savePrompt,
    deletePrompt,
    recordUsage,
    listPrompts,
    importPrompts,
    clearPrompts,
    exportPayload,
    normalizeTags,
    matchesQuery,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
