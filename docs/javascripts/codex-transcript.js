(() => {
  "use strict";

  const detailsOpening = /^<details(?:[ \t]+[^>]*)?>/i;
  const detailsClosing = /^<\/details>[ \t]*$/i;
  const activitySummary = /^(?:\d+ previous messages?|Plan|Diff|Tool activity|Called a tool)$|^(?:Ran|Created|Edited|Deleted) <code>|^(?:(?:Ran|Created|Edited|Deleted|Denied|Called) (?:a |\d+ )|Explored(?: (?:a |\d+ )|$)|Searched the web(?:,|$)|(?:a request|\d+ requests) timed out)/;
  const metadataBody = {
    "Auto-review": /^Status: /,
    "Context compaction": /^Source: /,
    "Copied conversation": /^Source conversation: /,
    "MCP server elicitation": /^Status: /,
    "Model changed": /^.+ -> .+$/,
    "Model rerouted": /^.+ -> .+$/,
    "Permission request": /^Status: /,
    "Personality changed": /^Personality: /,
    "Plan implementation": /^Status: /,
    "Remote task created": /^Task ID: /,
    "Scheduled task update": /^Mode: /,
    "Subagent action": /^Action: /,
    "Tool call": /^Tool: /,
    "Worktree initialization": /^Worktree: /,
  };

  function extract(source, knownTitle = null) {
    const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
    const firstLine = (lines[0] ?? "").replace(/\n$/, "");
    const title = knownTitle === null ? /^\uFEFF?# \S/.test(firstLine) && !lines[1]?.trim() : firstLine === knownTitle;
    if (!title && knownTitle === null) return { recognized: false, content: "", ranges: [] };

    const removed = new Uint8Array(lines.length);
    let fence = null;
    let quotedFence = null;
    let detailsDepth = 0;
    let activityStart = -1;
    let metadataCount = 0;

    function exclude(start, end) {
      removed.fill(1, start, end);
      metadataCount += 1;
    }

    for (let index = title ? 1 : 0; index < lines.length; index += 1) {
      const line = lines[index].replace(/\n$/, "");
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
        continue;
      }
      if (marker && (marker[1][0] === "~" || !marker[2].includes("`"))) {
        fence = marker[1];
        continue;
      }

      const boundary = !lines[index - 1]?.trim();
      if ((boundary || detailsDepth) && detailsOpening.test(line) && !/<\/details>[ \t]*$/i.test(line)) {
        if (detailsDepth === 0) {
          const summary = /^<details><summary>(.*)<\/summary>[ \t]*$/i.exec(line);
          if (summary && activitySummary.test(summary[1])) activityStart = index;
        }
        detailsDepth += 1;
        continue;
      }
      if (detailsDepth) {
        if (detailsClosing.test(line) && --detailsDepth === 0 && activityStart !== -1) {
          exclude(activityStart, index + 1);
          activityStart = -1;
        }
        continue;
      }

      const quote = /^> ?(.*)$/.exec(line);
      if (!quote) quotedFence = null;
      if (quote) {
        const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(quote[1]);
        if (quotedFence) {
          if (marker && marker[1][0] === quotedFence[0] && marker[1].length >= quotedFence.length && !marker[2].trim()) quotedFence = null;
          continue;
        }
        if (marker && (marker[1][0] === "~" || !marker[2].includes("`"))) quotedFence = marker[1];
      }

      // Codex appends this block inside the quoted user message.
      if (line === "> User context" && /^>\s*$/.test(lines[index + 1] ?? "") &&
          /^> (?:Attachments:|Images:|Comments:|Referenced prior conversation|Mode: |Pull request )/.test(lines[index + 2] ?? "")) {
        const start = /^>\s*$/.test(lines[index - 1] ?? "") ? index - 1 : index;
        let end = index + 3;
        while (end < lines.length && /^>(?:[ \t]|\n|$)/.test(lines[end])) end += 1;
        exclude(start, end);
        index = end - 1;
        continue;
      }

      if (!boundary) continue;
      if (/^Searched the web for `.+`$/.test(line) || /^Viewed (?:an image|\d+ images)$/.test(line)) {
        exclude(index, index + 1);
        continue;
      }
      if (lines[index + 1]?.trim() !== "") continue;
      const body = (lines[index + 2] ?? "").replace(/\n$/, "");
      if (line === "Generated image" && /^(?:!\[Generated image\]\(|Status: )/.test(body)) {
        exclude(index, index + 3);
        index += 2;
      } else if (Object.hasOwn(metadataBody, line) && metadataBody[line].test(body)) {
        let end = index + 3;
        while (end < lines.length && lines[end].trim()) end += 1;
        exclude(index, end);
        index = end - 1;
      }
    }
    if (activityStart !== -1) exclude(activityStart, lines.length);

    // Preserve the original text within kept spans and one blank separator across cuts.
    const ranges = [];
    const content = [];
    let offset = 0;
    let cut = false;
    let pendingBlanks = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const excluded = Boolean(removed[index]);
      const last = ranges.at(-1);
      if (last?.excluded === excluded) {
        last.end += line.length;
        last.endLine = index + 1;
      } else {
        ranges.push({ start: offset, end: offset + line.length, startLine: index, endLine: index + 1, excluded });
      }
      offset += line.length;
      if (excluded) {
        cut = true;
      } else if (!line.trim()) {
        pendingBlanks.push(line);
      } else {
        if (!cut) content.push(pendingBlanks.join(""));
        else if (content.length && pendingBlanks.length) content.push(pendingBlanks[0]);
        content.push(line);
        pendingBlanks = [];
        cut = false;
      }
    }
    if (!cut) content.push(pendingBlanks.join(""));
    return { recognized: true, title: title ? firstLine : knownTitle, content: content.join(""), ranges, metadataCount };
  }

  if (typeof module === "object" && module.exports) module.exports = { extract };
  if (typeof document === "undefined") return;

  window.textTools.mount("[data-codex-transcript]", root => {
    const editor = root.querySelector(".ct-editor");
    const textarea = root.querySelector("textarea");
    const mirror = root.querySelector(".ct-mirror");
    const mirrorText = root.querySelector(".ct-text");
    const copy = root.querySelector("[data-copy]");
    const edit = root.querySelector("[data-edit]");
    const status = root.querySelector(".ct-status");
    const overview = root.querySelector(".ct-overview");
    const legend = root.querySelector(".ct-legend");
    const canvas = overview.querySelector("canvas");
    let result = null;
    let knownTitle = null;
    let timer;
    let revision = 0;
    let resizeFrame;

    function syncScroll() {
      mirror.scrollTop = textarea.scrollTop;
      mirror.scrollLeft = textarea.scrollLeft;
      if (overview.hidden) return;
      window.textTools.updateOverview(overview, textarea);
      overview.setAttribute("aria-valuenow", Math.round(100 * textarea.scrollTop / Math.max(1, textarea.scrollHeight - textarea.clientHeight)));
    }

    function drawOverview() {
      mirror.style.width = `${textarea.clientWidth}px`;
      mirror.style.height = `${textarea.clientHeight}px`;
      overview.hidden = !result?.ranges.length;
      if (overview.hidden) return;
      const scale = window.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) return;
      const colors = getComputedStyle(root);
      const metrics = getComputedStyle(textarea);
      const factor = canvas.height / textarea.scrollHeight;
      const lineHeight = Number.parseFloat(metrics.lineHeight);
      const padding = Number.parseFloat(metrics.paddingTop);
      // Map source lines to the same vertical coordinates the textarea uses.
      for (const range of result.ranges) {
        const top = Math.round((padding + range.startLine * lineHeight) * factor);
        const bottom = Math.round((padding + range.endLine * lineHeight) * factor);
        context.fillStyle = colors.getPropertyValue(range.excluded ? "--ct-excluded" : "--ct-kept").trim();
        context.fillRect(canvas.width * .24, top, canvas.width * .52, Math.max(1, bottom - top));
      }
      syncScroll();
    }

    function fitEditor() {
      if (!root.isConnected) return;
      const height = window.innerHeight - editor.getBoundingClientRect().top - 18;
      // Keep the editor usable if the introduction takes up most of a short screen.
      if (editor.getBoundingClientRect().top >= 0) root.style.setProperty("--ct-height", `${height}px`);
      drawOverview();
    }

    function schedule() {
      const source = textarea.value;
      revision += 1;
      result = null;
      copy.disabled = true;
      clearTimeout(timer);
      editor.removeAttribute("data-highlighted");
      mirrorText.replaceChildren();
      overview.hidden = legend.hidden = true;
      status.textContent = source.trim() ? "Extracting conversation…" : "Paste a Codex conversation to begin.";
      if (!source.trim()) return;
      timer = setTimeout(() => {
        result = extract(source, knownTitle);
        if (!result.recognized) {
          status.textContent = "Format not recognized. Paste the full conversation from Codex’s Copy as Markdown menu.";
          return;
        }
        knownTitle = result.title;
        const fragment = document.createDocumentFragment();
        for (const range of result.ranges) {
          const text = source.slice(range.start, range.end);
          if (range.excluded) {
            const span = document.createElement("span");
            span.className = "ct-excluded";
            span.textContent = text;
            fragment.append(span);
          } else {
            fragment.append(text);
          }
        }
        // Match the textarea's final empty display line when it ends in a newline.
        if (source.endsWith("\n")) fragment.append("\u200b");
        mirrorText.replaceChildren(fragment);
        editor.setAttribute("data-highlighted", "");
        legend.hidden = false;
        copy.disabled = !result.content.trim();
        const count = result.metadataCount;
        status.textContent = copy.disabled ? "No messages to copy." :
          count ? `${count} ${count === 1 ? "activity or metadata block" : "activity or metadata blocks"} excluded.` :
            "Conversation ready to copy.";
        // Showing the rail changes the textarea width and its native scrollbar layout.
        overview.hidden = false;
        fitEditor();
      }, 80);
    }

    function replaceSource(text) {
      knownTitle = null;
      textarea.value = text;
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = textarea.scrollLeft = 0;
      schedule();
    }

    root.querySelector("[data-paste]").addEventListener("click", async () => {
      const request = ++revision;
      try {
        const text = await navigator.clipboard.readText();
        if (request !== revision) return;
        if (text) replaceSource(text);
        else status.textContent = "The clipboard has no text.";
      } catch {
        if (request !== revision) return;
        textarea.focus({ preventScroll: true });
        status.textContent = "Press Ctrl+V or ⌘+V to paste into the editor.";
      }
    });

    textarea.addEventListener("paste", event => {
      if (!textarea.readOnly && textarea.value) return;
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      event.preventDefault();
      replaceSource(text);
    });

    edit.addEventListener("click", () => {
      textarea.readOnly = !textarea.readOnly;
      edit.setAttribute("aria-pressed", String(!textarea.readOnly));
      if (!textarea.readOnly) textarea.focus({ preventScroll: true });
    });
    textarea.addEventListener("input", schedule);
    textarea.addEventListener("scroll", syncScroll);

    copy.addEventListener("click", async () => {
      const snapshot = result;
      if (!snapshot?.content) return;
      let copied = false;
      try {
        await navigator.clipboard.writeText(snapshot.content);
        copied = true;
      } catch {
        const fallback = document.createElement("textarea");
        fallback.value = snapshot.content;
        fallback.readOnly = true;
        fallback.style.cssText = "position:fixed;inset-block-start:0;opacity:0;pointer-events:none";
        root.append(fallback);
        fallback.select();
        try { copied = document.execCommand("copy"); }
        catch { copied = false; }
        fallback.remove();
        copy.focus({ preventScroll: true });
      }
      if (result === snapshot) status.textContent = copied ? "Extracted Markdown copied." : "Clipboard access is blocked by the browser.";
    });

    function jump(event) {
      const bounds = overview.getBoundingClientRect();
      const fraction = (event.clientY - bounds.top) / bounds.height;
      textarea.scrollTop = fraction * textarea.scrollHeight - textarea.clientHeight / 2;
    }
    overview.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      overview.setPointerCapture(event.pointerId);
      jump(event);
    });
    overview.addEventListener("pointermove", event => {
      if (overview.hasPointerCapture(event.pointerId)) jump(event);
    });
    overview.addEventListener("keydown", event => {
      const step = Number.parseFloat(getComputedStyle(textarea).lineHeight);
      const movement = { ArrowUp: -step, ArrowDown: step, PageUp: -textarea.clientHeight, PageDown: textarea.clientHeight, Home: -textarea.scrollHeight, End: textarea.scrollHeight };
      if (!Object.hasOwn(movement, event.key)) return;
      event.preventDefault();
      textarea.scrollTop += movement[event.key];
    });

    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(fitEditor);
    });
    resize.observe(root);
    const color = new MutationObserver(drawOverview);
    color.observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });
    window.addEventListener("resize", fitEditor);
    fitEditor();
    return () => {
      revision += 1;
      cancelAnimationFrame(resizeFrame);
      clearTimeout(timer);
      resize.disconnect();
      color.disconnect();
      window.removeEventListener("resize", fitEditor);
    };
  });
})();
