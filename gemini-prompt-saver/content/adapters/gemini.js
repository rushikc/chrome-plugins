/* Gemini adapter — classic script, exposes global GeminiAdapter */
(function (global) {
  const COMPOSER_SELECTORS = [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '[aria-label="Enter a prompt for Gemini"]',
    'div[contenteditable="true"][role="textbox"]',
  ];

  const CHAT_CONTAINER_SELECTORS = [
    "#chat-history > infinite-scroller",
    "infinite-scroller",
    ".conversation-container",
  ];

  function isVisible(el) {
    if (!(el instanceof HTMLElement)) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findComposer() {
    for (const selector of COMPOSER_SELECTORS) {
      const nodes = document.querySelectorAll(selector);
      for (const node of nodes) {
        if (isVisible(node)) return node;
      }
    }
    for (const selector of COMPOSER_SELECTORS) {
      const node = document.querySelector(selector);
      if (node instanceof HTMLElement) return node;
    }
    return null;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function findComposerWithRetry(attempts, delayMs) {
    const max = attempts || 3;
    const delay = delayMs || 160;
    for (let i = 0; i < max; i++) {
      const el = findComposer();
      if (el) return el;
      await sleep(delay);
    }
    return null;
  }

  function normalizeText(text) {
    return String(text || "")
      .replace(/\u00A0/g, " ")
      .replace(/\r\n/g, "\n");
  }

  function normalizeForCompare(text) {
    return normalizeText(text)
      .replace(/\s+$/g, "")
      .replace(/^\s+/g, "");
  }

  function placeSelection(editor, mode) {
    const selection = window.getSelection();
    if (!selection) return null;
    const range = document.createRange();
    range.selectNodeContents(editor);
    if (mode === "append") {
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    return selection;
  }

  function execInsertText(text) {
    try {
      return document.execCommand("insertText", false, text);
    } catch (_err) {
      return false;
    }
  }

  function execInsertParagraph() {
    try {
      return document.execCommand("insertParagraph", false);
    } catch (_err) {
      return false;
    }
  }

  function insertMultilineViaExecCommand(text) {
    const segments = text.split("\n");
    for (let i = 0; i < segments.length; i++) {
      if (i > 0) {
        if (!execInsertParagraph()) return false;
      }
      const segment = segments[i];
      if (segment.length > 0 && !execInsertText(segment)) {
        return false;
      }
    }
    return true;
  }

  function buildQuillParagraphs(text) {
    const fragment = document.createDocumentFragment();
    const lines = text.split("\n");
    lines.forEach((line) => {
      const p = document.createElement("p");
      if (line.length === 0) {
        p.appendChild(document.createElement("br"));
      } else {
        p.textContent = line;
      }
      fragment.appendChild(p);
    });
    if (lines.length === 0) {
      const p = document.createElement("p");
      p.appendChild(document.createElement("br"));
      fragment.appendChild(p);
    }
    return fragment;
  }

  function insertViaDomFallback(editor, text, mode) {
    editor.classList.remove("ql-blank");
    if (mode === "replace") {
      editor.innerHTML = "";
      editor.appendChild(buildQuillParagraphs(text));
      return;
    }

    const selection = window.getSelection();
    const range =
      selection && selection.rangeCount > 0
        ? selection.getRangeAt(0)
        : (() => {
            const r = document.createRange();
            r.selectNodeContents(editor);
            r.collapse(false);
            return r;
          })();

    const lines = text.split("\n");
    const fragment = document.createDocumentFragment();
    let lastNode = null;
    lines.forEach((line, index) => {
      if (index > 0) {
        const br = document.createElement("br");
        fragment.appendChild(br);
        lastNode = br;
      }
      if (line.length > 0) {
        const node = document.createTextNode(line);
        fragment.appendChild(node);
        lastNode = node;
      }
    });
    range.deleteContents();
    range.insertNode(fragment);
    if (lastNode && selection) {
      const caret = document.createRange();
      caret.setStartAfter(lastNode);
      caret.collapse(true);
      selection.removeAllRanges();
      selection.addRange(caret);
    }
  }

  function dispatchInput(editor, data) {
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    try {
      editor.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: data || null,
        })
      );
    } catch (_err) {
      /* older engines */
    }
  }

  function tryPasteFallback(editor, text) {
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      const paste = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      return editor.dispatchEvent(paste);
    } catch (_err) {
      return false;
    }
  }

  function verifyInsert(editor, text, mode) {
    const actual = normalizeForCompare(editor.innerText || editor.textContent || "");
    const expected = normalizeForCompare(text);
    if (!expected) return true;
    if (mode === "replace") {
      return actual === expected || actual.replace(/\n+$/, "") === expected.replace(/\n+$/, "");
    }
    return actual.includes(expected) || actual.replace(/\s+/g, " ").includes(expected.replace(/\s+/g, " "));
  }

  async function insertText(text, options) {
    const mode = (options && options.mode) === "replace" ? "replace" : "append";
    const payload = normalizeText(text);
    if (!payload) {
      return { ok: false, reason: "Prompt is empty" };
    }

    const editor = await findComposerWithRetry(3, 160);
    if (!editor) {
      return { ok: false, reason: "Gemini composer not found. Open a chat and try again." };
    }

    editor.focus();
    editor.classList.remove("ql-blank");
    placeSelection(editor, mode);

    let inserted = false;
    if (payload.includes("\n")) {
      inserted = insertMultilineViaExecCommand(payload);
    } else {
      inserted = execInsertText(payload);
    }

    if (!inserted) {
      insertViaDomFallback(editor, payload, mode);
    }

    dispatchInput(editor, payload);

    if (!verifyInsert(editor, payload, mode)) {
      tryPasteFallback(editor, payload);
      dispatchInput(editor, payload);
    }

    if (!verifyInsert(editor, payload, mode)) {
      if (mode === "replace") {
        insertViaDomFallback(editor, payload, "replace");
      } else {
        const existing = normalizeForCompare(editor.innerText || "");
        const combined = existing ? existing + "\n" + payload : payload;
        insertViaDomFallback(editor, combined, "replace");
      }
      dispatchInput(editor, payload);
    }

    if (!verifyInsert(editor, payload, mode)) {
      return { ok: false, reason: "Could not insert into Gemini. Click the chat box and try again." };
    }

    return { ok: true };
  }

  function findChatContainer() {
    for (const selector of CHAT_CONTAINER_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  async function scrollChatToLoad(container) {
    if (!container) return;
    let lastTop = -1;
    for (let i = 0; i < 20; i++) {
      container.scrollTop = 0;
      await sleep(120);
      if (container.scrollTop === lastTop) break;
      lastTop = container.scrollTop;
      // nudge slightly then back to trigger lazy load
      container.scrollTop = Math.min(40, container.scrollHeight);
      await sleep(80);
      container.scrollTop = 0;
      await sleep(100);
    }
  }

  function cleanNbsp(text) {
    return String(text || "").replace(/\u00A0/g, " ").trim();
  }

  function isSkippable(el) {
    if (!el || !el.matches) return true;
    if (el.closest("rich-textarea, .text-input-field, speech-dictation-mic-button")) return true;
    if (el.matches("ms-thought-chunk, [class*='thought']")) return true;
    if (el.closest("ms-thought-chunk, [class*='thought-panel'], [class*='related-queries']")) return true;
    return false;
  }

  function nodeToMarkdown(root) {
    if (!root) return "";
    const parts = [];

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = cleanNbsp(node.textContent);
        if (t) parts.push(t);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node;

      if (el.matches("button, [role='button'], mat-icon, gem-icon, svg")) return;
      if (el.matches("ms-thought-chunk") || el.className && String(el.className).includes("thought")) return;

      if (el.tagName === "PRE") {
        const code = cleanNbsp(el.innerText);
        const langEl = el.querySelector("code");
        const lang = langEl && langEl.className ? String(langEl.className).replace(/^language-/, "").split(/\s+/)[0] : "";
        parts.push("\n```" + (lang && lang !== "code" ? lang : "") + "\n" + code + "\n```\n");
        return;
      }

      if (el.tagName === "CODE" && el.parentElement && el.parentElement.tagName !== "PRE") {
        parts.push("`" + cleanNbsp(el.textContent) + "`");
        return;
      }

      if (el.tagName === "BR") {
        parts.push("\n");
        return;
      }

      const blockTags = { P: 1, DIV: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, SECTION: 1, BLOCKQUOTE: 1 };
      const before = parts.length;
      Array.from(el.childNodes).forEach(walk);
      if (blockTags[el.tagName] && parts.length > before) {
        parts.push("\n");
      }
    }

    walk(root);
    return parts
      .join("")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function extractUserText(turn) {
    const selectors = ["user-query .query-text", ".query-text", "user-query", ".user-query", ".user-prompt-container"];
    for (const sel of selectors) {
      const el = turn.querySelector(sel);
      if (el && !isSkippable(el)) {
        const text = cleanNbsp(el.innerText);
        if (text) return text;
      }
    }
    return "";
  }

  function extractModelText(turn) {
    const selectors = [
      "model-response message-content .markdown.markdown-main-panel",
      "model-response .markdown.markdown-main-panel",
      "model-response .markdown",
      "message-content.model-response-text",
      "model-response",
      ".model-response",
      ".response-content",
    ];
    for (const sel of selectors) {
      const el = turn.querySelector(sel);
      if (el && !isSkippable(el)) {
        const md = nodeToMarkdown(el);
        if (md) return md;
        const text = cleanNbsp(el.innerText);
        if (text) return text;
      }
    }
    return "";
  }

  function collectTurns(container) {
    const messages = [];

    const turnCandidates = container.querySelectorAll(
      "div.conversation-container, conversation-turn, chat-turn, .conversation-turn, .chat-turn-container"
    );

    const roots =
      turnCandidates.length > 0
        ? Array.from(turnCandidates)
        : Array.from(container.children || []);

    roots.forEach((turn) => {
      if (isSkippable(turn)) return;
      const user = extractUserText(turn);
      const model = extractModelText(turn);
      if (user) messages.push({ role: "user", text: user, node: turn });
      if (model) messages.push({ role: "model", text: model, node: turn });
    });

    if (messages.length === 0) {
      const users = Array.from(document.querySelectorAll("user-query, .user-query, [data-message-author='user']"));
      const models = Array.from(
        document.querySelectorAll("model-response, .model-response, [data-message-author='model']")
      );
      const combined = users
        .map((n) => ({ role: "user", node: n }))
        .concat(models.map((n) => ({ role: "model", node: n })));
      combined.sort((a, b) => {
        const pos = a.node.compareDocumentPosition(b.node);
        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        return 0;
      });
      combined.forEach((item) => {
        if (isSkippable(item.node)) return;
        const text =
          item.role === "user"
            ? cleanNbsp(item.node.innerText)
            : nodeToMarkdown(item.node) || cleanNbsp(item.node.innerText);
        if (text) messages.push({ role: item.role, text });
      });
    }

    return messages;
  }

  function toMarkdown(messages) {
    const blocks = ["# Gemini chat", ""];
    messages.forEach((msg) => {
      blocks.push(msg.role === "user" ? "## You" : "## Gemini");
      blocks.push("");
      blocks.push(msg.text);
      blocks.push("");
    });
    blocks.push("_Exported " + new Date().toISOString() + "_");
    return blocks.join("\n").trim() + "\n";
  }

  async function exportChat() {
    const container = findChatContainer();
    if (container) {
      await scrollChatToLoad(container);
    }

    const root = container || document.body;
    const messages = collectTurns(root).filter((m) => m.text && m.text.trim());

    if (messages.length === 0) {
      return { ok: false, reason: "No messages in this chat yet" };
    }

    return { ok: true, markdown: toMarkdown(messages) };
  }

  global.GeminiAdapter = {
    findComposer,
    insertText,
    exportChat,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
