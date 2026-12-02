---
title: Codexcleaner
hide:
  - toc
---

# Codexcleaner

Paste a conversation from Codex’s **Copy as Markdown** menu. The editor dims activity and metadata, and copies the session title, your messages, and Codex’s final replies. The transcript is processed in this browser.

<div class="text-tool codex-transcript" data-codex-transcript>
  <div class="ct-toolbar">
    <button type="button" class="md-button" data-paste>Paste</button>
    <button type="button" class="md-button md-button--primary" data-copy disabled>Copy Extracted Content</button>
    <button type="button" class="md-button" data-edit aria-pressed="false" aria-controls="ct-source">Edit Markdown</button>
  </div>
  <div class="ct-info">
    <p class="ct-status" role="status">Paste a Codex conversation to begin.</p>
    <p class="ct-legend" hidden><span>Kept</span><span>Excluded</span></p>
  </div>
  <div class="ct-workspace">
    <div class="ct-editor">
      <div class="ct-mirror" aria-hidden="true"><div class="text-tool-input ct-text"></div></div>
      <textarea id="ct-source" class="text-tool-input" aria-label="Codex conversation Markdown" placeholder="Paste the conversation Markdown here…" wrap="off" spellcheck="false" autocorrect="off" autocapitalize="off" readonly></textarea>
    </div>
    <div class="text-tool-overview ct-overview" role="scrollbar" aria-label="Transcript overview" aria-controls="ct-source" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0" hidden>
      <canvas aria-hidden="true"></canvas>
    </div>
  </div>
  <noscript>Enable JavaScript to extract the conversation.</noscript>
</div>
