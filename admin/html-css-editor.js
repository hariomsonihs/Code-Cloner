/**
 * Reusable HTML + CSS File Upload, Hosted URL, & Same-Design Visual Editor Widget
 * for Code Cloner Admin Panel.
 * - Upload or paste standalone .html and .css files (AI-designed layouts)
 * - Load directly into the interactive Visual Editor with exact same CSS/design,
 *   edit text, formatting, colors, links, and images (incl. Media Library picker),
 *   and auto-sync back to customHtml for Save/Update
 * - Or paste a Hosted Web Page URL (Vercel / Netlify / GitHub Pages)
 */

import { openMediaPicker } from './media-picker.js';

const MAX_COMBINED_BYTES = 400 * 1024; // Keep well below Firestore 1 MB document limit

function ensureStyles() {
  if (document.getElementById('cc-htmlcss-admin-styles')) return;
  const style = document.createElement('style');
  style.id = 'cc-htmlcss-admin-styles';
  style.textContent = `
    .hc-box {
      border: 1.5px solid rgba(99, 102, 241, 0.28);
      border-radius: 14px;
      background: linear-gradient(180deg, rgba(99, 102, 241, 0.05) 0%, rgba(16, 185, 129, 0.03) 100%);
      padding: 0.95rem 1rem;
      margin-top: 0.2rem;
    }
    .hc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.6rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }
    .hc-title-wrap {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .hc-title-wrap strong {
      font-size: 0.92rem;
      color: var(--text, #111827);
    }
    .hc-head-actions {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .hc-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.16rem 0.52rem;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      background: rgba(99, 102, 241, 0.12);
      color: #4338ca;
    }
    .hc-pill.active {
      background: rgba(16, 185, 129, 0.16);
      color: #047857;
    }
    .hc-pill.warn {
      background: rgba(245, 158, 11, 0.18);
      color: #b45309;
    }
    .hc-hint {
      font-size: 0.78rem;
      color: var(--muted, #5a6a8a);
      line-height: 1.45;
      margin: 0 0 0.75rem;
    }
    .hc-upload-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.65rem;
      margin-bottom: 0.75rem;
    }
    .hc-drop {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.72rem 0.85rem;
      border: 1.5px dashed rgba(99, 102, 241, 0.36);
      border-radius: 11px;
      background: #ffffff;
      cursor: pointer;
      transition: border-color 0.18s ease, background 0.18s ease, transform 0.15s ease;
    }
    .hc-drop:hover,
    .hc-drop.dragover {
      border-color: #4f46e5;
      background: rgba(79, 70, 229, 0.05);
    }
    .hc-drop input[type="file"] {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
      width: 100%;
      height: 100%;
    }
    .hc-drop-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .hc-drop-icon.html { background: rgba(239, 68, 68, 0.12); color: #dc2626; }
    .hc-drop-icon.css  { background: rgba(59, 130, 246, 0.12); color: #2563eb; }
    .hc-drop-meta { min-width: 0; flex: 1; }
    .hc-drop-meta strong { display: block; font-size: 0.82rem; color: #111827; }
    .hc-drop-meta small {
      display: block;
      font-size: 0.72rem;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hc-tabs {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }
    .hc-tab {
      border: 1px solid rgba(99, 120, 180, 0.25);
      background: #ffffff;
      color: #475569;
      padding: 0.36rem 0.75rem;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .hc-tab.active {
      background: #4f46e5;
      border-color: #4f46e5;
      color: #ffffff;
    }
    .hc-tab.visual-cta {
      background: linear-gradient(120deg, #4f46e5, #0891b2);
      border-color: transparent;
      color: #ffffff;
      font-weight: 700;
    }
    .hc-tab-spacer { flex: 1; }
    .hc-clear-btn {
      border: 1px solid rgba(239, 68, 68, 0.3);
      background: rgba(239, 68, 68, 0.06);
      color: #dc2626;
      padding: 0.32rem 0.68rem;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
    }
    .hc-load-btn {
      border: 1px solid rgba(79, 70, 229, 0.3);
      background: linear-gradient(120deg, #4f46e5, #06b6d4);
      color: #ffffff;
      padding: 0.34rem 0.82rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
    }
    .hc-panel { display: none; }
    .hc-panel.active { display: block; }
    .hc-code-wrap {
      border-radius: 11px;
      overflow: hidden;
      border: 1px solid #2b3245;
      background: #0f172a;
    }
    .hc-code-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.38rem 0.7rem;
      background: #1a2236;
      font-size: 0.72rem;
      color: #94a3b8;
    }
    .hc-code-textarea {
      width: 100%;
      min-height: 210px;
      resize: vertical;
      border: 0;
      outline: none;
      background: #0f172a;
      color: #e2e8f0;
      padding: 0.75rem;
      font-family: "Fira Code", "Roboto Mono", ui-monospace, monospace;
      font-size: 0.8rem;
      line-height: 1.52;
      tab-size: 2;
    }
    .hc-preview-controls {
      display: flex;
      gap: 0.4rem;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 0.55rem;
    }
    .hc-ve-toolbar {
      display: flex;
      gap: 0.32rem;
      align-items: center;
      flex-wrap: wrap;
      padding: 0.45rem 0.55rem;
      margin-bottom: 0.5rem;
      border: 1px solid rgba(99, 120, 180, 0.25);
      border-radius: 10px;
      background: #ffffff;
    }
    .hc-ve-btn {
      border: 1px solid rgba(100, 116, 139, 0.26);
      background: #f8fafc;
      color: #1e293b;
      border-radius: 7px;
      padding: 0.26rem 0.52rem;
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
      line-height: 1.25;
      transition: background 0.14s ease, border-color 0.14s ease;
    }
    .hc-ve-btn:hover {
      background: rgba(79, 70, 229, 0.08);
      border-color: #4f46e5;
    }
    .hc-ve-select {
      border: 1px solid rgba(100, 116, 139, 0.28);
      background: #f8fafc;
      color: #1e293b;
      border-radius: 7px;
      padding: 0.24rem 0.4rem;
      font-size: 0.73rem;
      font-weight: 600;
      cursor: pointer;
    }
    .hc-ve-color {
      width: 26px;
      height: 24px;
      padding: 1px;
      border: 1px solid rgba(100, 116, 139, 0.28);
      border-radius: 6px;
      background: #fff;
      cursor: pointer;
    }
    .hc-ve-sep {
      width: 1px;
      height: 18px;
      background: rgba(100, 116, 139, 0.25);
      margin: 0 0.1rem;
    }
    .hc-preview-stage {
      border: 1px solid rgba(99, 120, 180, 0.25);
      border-radius: 12px;
      background: #f1f5f9;
      padding: 0.65rem;
      display: flex;
      justify-content: center;
      overflow: auto;
    }
    .hc-preview-stage.dark { background: #0b1120; }
    .hc-preview-frame {
      width: 100%;
      height: 400px;
      border: 0;
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
      transition: width 0.2s ease, background 0.2s ease;
    }
    .hc-visual-frame {
      width: 100%;
      height: 520px;
      border: 2px solid rgba(79, 70, 229, 0.28);
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
      transition: width 0.2s ease, background 0.2s ease;
    }
    .hc-preview-stage.mobile .hc-preview-frame,
    .hc-preview-stage.mobile .hc-visual-frame {
      width: 390px;
      max-width: 100%;
    }
    .hc-preview-stage.dark .hc-preview-frame,
    .hc-preview-stage.dark .hc-visual-frame {
      background: #141c2f;
    }
    .hc-status {
      margin-top: 0.5rem;
      font-size: 0.76rem;
      color: var(--muted, #5a6a8a);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .hc-status .err { color: #dc2626; font-weight: 600; }
    .hc-status .ok  { color: #059669; font-weight: 600; }
    .hc-table-badge {
      display: inline-flex;
      align-items: center;
      margin-left: 0.4rem;
      padding: 0.12rem 0.44rem;
      border-radius: 999px;
      font-size: 0.64rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      background: rgba(99, 102, 241, 0.13);
      color: #4338ca;
      vertical-align: middle;
    }
    .hc-table-badge.url {
      background: rgba(14, 165, 233, 0.14);
      color: #0369a1;
    }
    .hc-table-badge.editor {
      background: rgba(16, 185, 129, 0.14);
      color: #047857;
    }
    .hc-table-badge.off {
      opacity: 0.55;
      text-decoration: line-through;
    }
    .hc-display-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      flex-wrap: wrap;
      padding: 0.58rem 0.78rem;
      margin-bottom: 0.72rem;
      border-radius: 11px;
      background: #ffffff;
      border: 1.5px solid rgba(79, 70, 229, 0.24);
    }
    .hc-display-label {
      font-size: 0.79rem;
      font-weight: 700;
      color: #1e293b;
      display: inline-flex;
      align-items: center;
      gap: 0.38rem;
    }
    .hc-display-toggle {
      display: inline-flex;
      gap: 0.28rem;
      background: #f1f5f9;
      padding: 0.22rem;
      border-radius: 999px;
      flex-wrap: wrap;
    }
    .hc-display-toggle button {
      border: 0;
      background: transparent;
      color: #475569;
      font-size: 0.74rem;
      font-weight: 600;
      padding: 0.32rem 0.72rem;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.16s ease;
      white-space: nowrap;
    }
    .hc-display-toggle button.active {
      background: linear-gradient(120deg, #10b981, #059669);
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28);
    }
    .hc-display-toggle button.active.custom {
      background: linear-gradient(120deg, #4f46e5, #0891b2);
      box-shadow: 0 2px 8px rgba(79, 70, 229, 0.28);
    }
    .hc-url-box {
      padding: 0.68rem 0.82rem;
      margin-bottom: 0.72rem;
      border: 1px solid rgba(14, 165, 233, 0.34);
      border-radius: 11px;
      background: rgba(14, 165, 233, 0.06);
    }
    .hc-url-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.45rem;
      margin-bottom: 0.4rem;
      flex-wrap: wrap;
    }
    .hc-url-head label {
      margin: 0;
      font-size: 0.8rem;
      font-weight: 700;
      color: #0c4a6e;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .hc-url-row {
      display: flex;
      gap: 0.45rem;
      align-items: center;
    }
    .hc-url-row .input {
      flex: 1;
      background: #ffffff;
    }
    .hc-url-hint {
      margin: 0.36rem 0 0;
      font-size: 0.72rem;
      color: #475569;
      line-height: 1.4;
    }
    @media (max-width: 680px) {
      .hc-upload-grid { grid-template-columns: 1fr; }
      .hc-url-row { flex-direction: column; align-items: stretch; }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Parses an uploaded HTML file.
 * Extracts Google Fonts <link> tags, inline <style> blocks, and <body> inner HTML.
 * Strips <script> tags so imported designs remain safe.
 */
export function parseUploadedHtml(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return { html: '', extractedCss: '' };

  const parser = new DOMParser();
  const isFullDoc = /<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(input);
  const doc = parser.parseFromString(input, 'text/html');

  // Remove executable scripts & dangerous embeds
  doc.querySelectorAll('script, object, embed, applet').forEach((el) => el.remove());

  // Collect font stylesheet links (e.g. Google Fonts)
  const fontLinks = [];
  doc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    const href = (link.getAttribute('href') || '').trim();
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/i.test(href) && /^https:\/\//i.test(href)) {
      fontLinks.push(`<link rel="stylesheet" href="${href.replace(/"/g, '&quot;')}">`);
    }
    if (doc.body?.contains(link)) link.remove();
  });

  // Collect inline <style> tags (both from <head> and <body>)
  const cssParts = [];
  doc.querySelectorAll('style').forEach((styleEl) => {
    const text = (styleEl.textContent || '').trim();
    if (text) cssParts.push(text);
    styleEl.remove();
  });

  const bodyHtml = isFullDoc
    ? (doc.body?.innerHTML || '').trim()
    : (doc.body?.innerHTML || input).trim();

  const finalHtml = [fontLinks.join('\n'), bodyHtml].filter(Boolean).join('\n');
  return {
    html: finalHtml,
    extractedCss: cssParts.join('\n\n')
  };
}

function splitFontLinksAndBody(rawHtml) {
  const fontLinks = [];
  const remaining = String(rawHtml || '').replace(/<link\b[^>]*>/gi, (tag) => {
    if (/rel\s*=\s*["']?stylesheet/i.test(tag) && /fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/i.test(tag)) {
      fontLinks.push(tag.trim());
      return '';
    }
    return tag;
  }).trim();
  return { fontLinks, bodyHtml: remaining };
}

function byteSize(str) {
  return new TextEncoder().encode(String(str || '')).length;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function buildPreviewDoc(html, css, isDark, { editable = false } = {}) {
  const rawSafe = String(html || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const { fontLinks, bodyHtml } = splitFontLinksAndBody(rawSafe);
  const safeCss = String(css || '');
  const theme = isDark ? 'dark' : 'light';
  const textColor = isDark ? '#e4eeff' : '#1a2b4f';
  const headingColor = isDark ? '#ffffff' : '#0f1c3a';
  const mutedColor = isDark ? '#9db2da' : '#506488';
  const surfaceColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(79,124,255,0.05)';
  const borderColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(79,124,255,0.18)';

  const editorStyles = editable ? `
    body[contenteditable="true"] { outline: none; cursor: text; min-height: 360px; }
    img[data-cc-ve-selected="1"] { outline: 3px solid #4f46e5 !important; outline-offset: 2px; }
  ` : '';

  return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${fontLinks.join('\n')}
<style>
  :root {
    --cc-text: ${textColor};
    --cc-heading: ${headingColor};
    --cc-muted: ${mutedColor};
    --cc-surface: ${surfaceColor};
    --cc-border: ${borderColor};
    --cc-accent: #4f7cff;
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 14px;
    background: ${isDark ? '#141c2f' : '#ffffff'};
    color: var(--cc-text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    line-height: 1.65;
    overflow-x: hidden;
    word-wrap: break-word;
  }
  img { max-width: 100%; height: auto; border-radius: 12px; }
  table { display: block; max-width: 100%; overflow-x: auto; border-collapse: collapse; }
  pre { overflow-x: auto; max-width: 100%; white-space: pre; }
  iframe, video, canvas, svg { max-width: 100%; }
  ${safeCss}
  ${editorStyles}
</style>
</head>
<body class="${isDark ? 'cc-dark' : 'cc-light'}" data-theme="${theme}"${editable ? ' contenteditable="true" spellcheck="true"' : ''}>
${bodyHtml || (editable ? '<p>Yahan click karke apna content likho ya HTML upload karo...</p>' : '<p style="color:#64748b;text-align:center;padding:2rem 0">Upload or paste HTML + CSS to preview your adaptive design here.</p>')}
</body>
</html>`;
}

/**
 * Mounts the reusable HTML/CSS upload + Hosted URL + Same-Design Visual Editor widget.
 */
export function initHtmlCssEditor(mountTarget, options = {}) {
  ensureStyles();
  const root = typeof mountTarget === 'string' ? document.getElementById(mountTarget) : mountTarget;
  if (!root) {
    return {
      getValue: () => ({ contentDisplayMode: 'editor', customUrl: '', customHtml: '', customCss: '' }),
      setValue: () => {},
      reset: () => {},
      validate: () => true,
      hasContent: () => false
    };
  }

  const label = options.label || 'post';
  const uid = `hc_${Math.random().toString(36).slice(2, 8)}`;

  root.innerHTML = `
    <div class="hc-box" id="${uid}_box">
      <div class="hc-head">
        <div class="hc-title-wrap">
          <strong>HTML + CSS Design Upload</strong>
          <span class="hc-pill">Optional • Adaptive Web &amp; App</span>
          <span class="hc-pill active" id="${uid}_activePill" style="display:none">Active</span>
        </div>
        <div class="hc-head-actions">
          <button type="button" class="hc-load-btn" id="${uid}_loadVisualBtn" style="display:none" title="Open uploaded HTML+CSS with exact same design for direct editing">✏️ Load in Editor</button>
          <button type="button" class="hc-clear-btn" id="${uid}_clearBtn" style="display:none">Clear HTML/CSS</button>
        </div>
      </div>

      <div class="hc-display-bar">
        <span class="hc-display-label">🌍 Website &amp; App par kya dikhe?</span>
        <div class="hc-display-toggle" id="${uid}_modeToggle" role="group" aria-label="Content display mode">
          <button type="button" data-display-mode="editor" class="active">📝 Rich Editor</button>
          <button type="button" data-display-mode="custom" class="custom">🎨 HTML/CSS / Live URL</button>
        </div>
      </div>

      <p class="hc-hint">
        Upar ke toggle se <strong>Website aur Android App</strong> dono ke liye choose karo ki <strong>Rich Editor</strong> content dikhe ya <strong>HTML/CSS / Hosted URL</strong> (bina kuch delete kiye kabhi bhi switch kar sakte ho). Upload ke baad <strong>Load in Editor</strong> click karke <em>exact same design</em> ke saath direct edit aur save/update kar sakte ho.
      </p>

      <div class="hc-url-box">
        <div class="hc-url-head">
          <label for="${uid}_urlInput">🌐 Hosted Web Page URL <span class="hc-pill" style="background:rgba(14,165,233,0.16);color:#0369a1">Vercel / Netlify / Live Link</span></label>
          <div style="display:flex;gap:0.35rem">
            <button type="button" class="hc-clear-btn" id="${uid}_openUrlBtn" style="display:none;color:#0369a1;border-color:rgba(14,165,233,0.35)">Open ↗</button>
            <button type="button" class="hc-clear-btn" id="${uid}_clearUrlBtn" style="display:none">Clear URL</button>
          </div>
        </div>
        <div class="hc-url-row">
          <input type="url" class="input" id="${uid}_urlInput" placeholder="https://your-page.vercel.app/lesson-1">
        </div>
        <p class="hc-url-hint">Agar URL daalte ho to website aur app dono me yehi live web page seamless full-width frame me open hoga (agar dono — URL aur HTML — bhare ho to Hosted URL priority lega).</p>
      </div>

      <div class="hc-upload-grid">
        <label class="hc-drop" id="${uid}_htmlDrop">
          <div class="hc-drop-icon html">HTML</div>
          <div class="hc-drop-meta">
            <strong>Upload .html file</strong>
            <small id="${uid}_htmlName">Click or drag .html / .htm</small>
          </div>
          <input type="file" id="${uid}_htmlFile" accept=".html,.htm,text/html">
        </label>
        <label class="hc-drop" id="${uid}_cssDrop">
          <div class="hc-drop-icon css">CSS</div>
          <div class="hc-drop-meta">
            <strong>Upload .css file</strong>
            <small id="${uid}_cssName">Click or drag .css stylesheet</small>
          </div>
          <input type="file" id="${uid}_cssFile" accept=".css,text/css">
        </label>
      </div>

      <div class="hc-tabs">
        <button type="button" class="hc-tab active" data-tab="html">HTML Code</button>
        <button type="button" class="hc-tab" data-tab="css">CSS Code</button>
        <button type="button" class="hc-tab visual-cta" data-tab="visual">✏️ Visual Editor (Same Design)</button>
        <button type="button" class="hc-tab" data-tab="preview">Live Preview</button>
        <span class="hc-tab-spacer"></span>
        <span id="${uid}_sizeInfo" style="font-size:0.72rem;color:#64748b">0 B</span>
      </div>

      <div class="hc-panel active" data-panel="html">
        <div class="hc-code-wrap">
          <div class="hc-code-bar"><span>customHtml — paste body or full .html file</span><span id="${uid}_htmlLines">0 lines</span></div>
          <textarea class="hc-code-textarea" id="${uid}_htmlInput" spellcheck="false" placeholder="<section class=&quot;hero&quot;>\n  <h1>Your AI-designed ${label}</h1>\n  <p>Images, tables, custom fonts &amp; colors are all supported!</p>\n</section>"></textarea>
        </div>
      </div>

      <div class="hc-panel" data-panel="css">
        <div class="hc-code-wrap">
          <div class="hc-code-bar"><span>customCss — automatically scoped safely</span><span id="${uid}_cssLines">0 lines</span></div>
          <textarea class="hc-code-textarea" id="${uid}_cssInput" spellcheck="false" placeholder=".hero {\n  padding: 24px;\n  border-radius: 16px;\n  background: linear-gradient(135deg, #4f46e5, #06b6d4);\n  color: white;\n}"></textarea>
        </div>
      </div>

      <div class="hc-panel" data-panel="visual">
        <div class="hc-ve-toolbar" id="${uid}_veToolbar">
          <button type="button" class="hc-ve-btn" data-cmd="undo" title="Undo">↩</button>
          <button type="button" class="hc-ve-btn" data-cmd="redo" title="Redo">↪</button>
          <span class="hc-ve-sep"></span>
          <select class="hc-ve-select" id="${uid}_veBlock" title="Text style">
            <option value="">Format</option>
            <option value="P">Paragraph</option>
            <option value="H1">Heading 1</option>
            <option value="H2">Heading 2</option>
            <option value="H3">Heading 3</option>
            <option value="H4">Heading 4</option>
            <option value="BLOCKQUOTE">Quote</option>
            <option value="PRE">Code Block</option>
          </select>
          <span class="hc-ve-sep"></span>
          <button type="button" class="hc-ve-btn" data-cmd="bold" title="Bold"><strong>B</strong></button>
          <button type="button" class="hc-ve-btn" data-cmd="italic" title="Italic"><em>I</em></button>
          <button type="button" class="hc-ve-btn" data-cmd="underline" title="Underline"><u>U</u></button>
          <button type="button" class="hc-ve-btn" data-cmd="strikeThrough" title="Strikethrough"><s>S</s></button>
          <span class="hc-ve-sep"></span>
          <input type="color" class="hc-ve-color" id="${uid}_veColor" value="#1e293b" title="Text color">
          <input type="color" class="hc-ve-color" id="${uid}_veBg" value="#fef08a" title="Highlight color">
          <span class="hc-ve-sep"></span>
          <button type="button" class="hc-ve-btn" data-cmd="justifyLeft" title="Align left">⬅</button>
          <button type="button" class="hc-ve-btn" data-cmd="justifyCenter" title="Align center">↔</button>
          <button type="button" class="hc-ve-btn" data-cmd="justifyRight" title="Align right">➡</button>
          <button type="button" class="hc-ve-btn" data-cmd="insertUnorderedList" title="Bullet list">• List</button>
          <span class="hc-ve-sep"></span>
          <button type="button" class="hc-ve-btn" id="${uid}_veLinkBtn" title="Insert or edit link">🔗 Link</button>
          <button type="button" class="hc-ve-btn" id="${uid}_veMediaBtn" title="Insert or replace image from Media Library" style="background:rgba(79,70,229,0.09);border-color:rgba(79,70,229,0.35);color:#4338ca">🖼️ Media</button>
          <button type="button" class="hc-ve-btn" data-cmd="removeFormat" title="Clear formatting">Clear</button>
          <span class="hc-tab-spacer"></span>
          <button type="button" class="hc-tab" data-ve-vp="desktop">Desktop</button>
          <button type="button" class="hc-tab" data-ve-vp="mobile">Mobile</button>
          <button type="button" class="hc-tab" data-ve-theme="light">Light</button>
          <button type="button" class="hc-tab" data-ve-theme="dark">Dark</button>
        </div>
        <div class="hc-preview-stage" id="${uid}_veStage">
          <iframe class="hc-visual-frame" id="${uid}_veIframe" sandbox="allow-same-origin" title="Visual HTML/CSS Editor"></iframe>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-top:0.42rem;flex-wrap:wrap;font-size:0.74rem;color:#475569">
          <span id="${uid}_veSyncStatus">Click anywhere inside the design to edit text directly. Changes auto-sync to HTML Code!</span>
          <button type="button" class="hc-ve-btn" id="${uid}_veReloadBtn">↻ Reload from HTML/CSS</button>
        </div>
      </div>

      <div class="hc-panel" data-panel="preview">
        <div class="hc-preview-controls">
          <button type="button" class="hc-tab active" data-vp="desktop">Desktop</button>
          <button type="button" class="hc-tab" data-vp="mobile">Mobile (390px)</button>
          <button type="button" class="hc-tab" data-theme-toggle="light">Light</button>
          <button type="button" class="hc-tab" data-theme-toggle="dark">Dark</button>
        </div>
        <div class="hc-preview-stage" id="${uid}_stage">
          <iframe class="hc-preview-frame" id="${uid}_iframe" sandbox="allow-same-origin" title="Custom HTML/CSS preview"></iframe>
        </div>
      </div>

      <div class="hc-status">
        <span id="${uid}_msg">Using Rich Editor content (optional HTML/CSS is empty).</span>
      </div>
    </div>
  `;

  const urlInput = root.querySelector(`#${uid}_urlInput`);
  const openUrlBtn = root.querySelector(`#${uid}_openUrlBtn`);
  const clearUrlBtn = root.querySelector(`#${uid}_clearUrlBtn`);
  const htmlInput = root.querySelector(`#${uid}_htmlInput`);
  const cssInput = root.querySelector(`#${uid}_cssInput`);
  const htmlFile = root.querySelector(`#${uid}_htmlFile`);
  const cssFile = root.querySelector(`#${uid}_cssFile`);
  const htmlName = root.querySelector(`#${uid}_htmlName`);
  const cssName = root.querySelector(`#${uid}_cssName`);
  const htmlDrop = root.querySelector(`#${uid}_htmlDrop`);
  const cssDrop = root.querySelector(`#${uid}_cssDrop`);
  const activePill = root.querySelector(`#${uid}_activePill`);
  const loadVisualBtn = root.querySelector(`#${uid}_loadVisualBtn`);
  const clearBtn = root.querySelector(`#${uid}_clearBtn`);
  const sizeInfo = root.querySelector(`#${uid}_sizeInfo`);
  const htmlLines = root.querySelector(`#${uid}_htmlLines`);
  const cssLines = root.querySelector(`#${uid}_cssLines`);
  const msgEl = root.querySelector(`#${uid}_msg`);
  const stage = root.querySelector(`#${uid}_stage`);
  const iframe = root.querySelector(`#${uid}_iframe`);

  // Visual Editor elements
  const veStage = root.querySelector(`#${uid}_veStage`);
  const veIframe = root.querySelector(`#${uid}_veIframe`);
  const veSyncStatus = root.querySelector(`#${uid}_veSyncStatus`);
  const veBlock = root.querySelector(`#${uid}_veBlock`);
  const veColor = root.querySelector(`#${uid}_veColor`);
  const veBg = root.querySelector(`#${uid}_veBg`);
  const veLinkBtn = root.querySelector(`#${uid}_veLinkBtn`);
  const veMediaBtn = root.querySelector(`#${uid}_veMediaBtn`);
  const veReloadBtn = root.querySelector(`#${uid}_veReloadBtn`);

  let previewDark = false;
  let veDark = false;
  let activeTab = 'html';
  let veDirty = false;
  let veSelectedImg = null;
  let veSavedFontLinks = [];
  let veSyncTimer = null;
  let contentDisplayMode = 'editor';
  let modeManuallyChosen = false;

  function applyModeToggleUI() {
    root.querySelectorAll(`#${uid}_modeToggle [data-display-mode]`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.displayMode === contentDisplayMode);
    });
  }

  function setDisplayMode(mode, manual = false) {
    contentDisplayMode = mode === 'custom' ? 'custom' : 'editor';
    if (manual) modeManuallyChosen = true;
    applyModeToggleUI();
  }

  function isValidHttpUrl(val) {
    if (!val) return false;
    try {
      const u = new URL(val);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }

  function updateSizeAndStatusOnly() {
    const customUrl = (urlInput?.value || '').trim();
    const html = htmlInput.value.trim();
    const css = cssInput.value.trim();
    const totalBytes = byteSize(html) + byteSize(css);

    htmlLines.textContent = `${html ? html.split('\n').length : 0} lines`;
    cssLines.textContent = `${css ? css.split('\n').length : 0} lines`;
    sizeInfo.textContent = `${formatBytes(totalBytes)} / 400 KB`;

    const hasUrl = customUrl.length > 0;
    const validUrl = isValidHttpUrl(customUrl);
    const hasHtml = html.length > 0;
    const hasCss = css.length > 0;
    const showingCustom = contentDisplayMode === 'custom' && (hasHtml || validUrl);

    activePill.style.display = (hasHtml || validUrl) ? 'inline-flex' : 'none';
    if (showingCustom) {
      activePill.textContent = validUrl ? 'Live: Hosted URL' : 'Live: HTML/CSS';
      activePill.classList.remove('warn');
      activePill.classList.add('active');
    } else if (hasHtml || validUrl) {
      activePill.textContent = 'Live: Rich Editor';
      activePill.classList.remove('active');
      activePill.classList.add('warn');
    }
    if (loadVisualBtn) loadVisualBtn.style.display = hasHtml ? '' : 'none';
    clearBtn.style.display = (hasUrl || hasHtml || hasCss) ? '' : 'none';
    if (openUrlBtn) openUrlBtn.style.display = validUrl ? '' : 'none';
    if (clearUrlBtn) clearUrlBtn.style.display = hasUrl ? '' : 'none';

    if (hasUrl && !validUrl) {
      msgEl.innerHTML = `<span class="err">⚠ Invalid URL — please enter a full https:// link (e.g. https://demo.vercel.app).</span>`;
    } else if (totalBytes > MAX_COMBINED_BYTES) {
      msgEl.innerHTML = `<span class="err">⚠ Combined HTML + CSS is ${formatBytes(totalBytes)} (limit: 400 KB for Firestore). Please minify or trim.</span>`;
    } else if (contentDisplayMode === 'editor') {
      msgEl.innerHTML = (hasHtml || validUrl)
        ? `<span class="ok">✓ Website &amp; App will show <strong>Rich Editor</strong> content (HTML/CSS / URL safely saved — toggle anytime).</span>`
        : 'Website &amp; App will show Rich Editor content (optional HTML/CSS / URL is empty).';
    } else if (validUrl) {
      msgEl.innerHTML = `<span class="ok">✓ Website &amp; App will show <strong>Hosted Web Page URL</strong> seamlessly fitted.</span>`;
    } else if (hasHtml) {
      msgEl.innerHTML = `<span class="ok">✓ Website &amp; App will show <strong>Custom HTML${hasCss ? ' + CSS' : ''}</strong> — click <strong>Load in Editor</strong> to edit visually.</span>`;
    } else if (hasCss) {
      msgEl.innerHTML = `<span class="hc-pill warn">CSS added without HTML — upload/paste HTML too, ya Rich Editor select karo.</span>`;
    } else {
      msgEl.innerHTML = `<span class="hc-pill warn">HTML/CSS / Live URL selected, lekin khali hai — fallback me Rich Editor content dikhega.</span>`;
    }
  }

  function syncFromVisualEditor() {
    if (!veIframe || !veIframe.contentDocument || !veIframe.contentDocument.body) return;
    if (!veDirty) return;

    const clone = veIframe.contentDocument.body.cloneNode(true);
    clone.querySelectorAll('[data-cc-ve-selected]').forEach((el) => el.removeAttribute('data-cc-ve-selected'));
    clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
    const bodyHtml = clone.innerHTML.trim();
    const merged = [...veSavedFontLinks, bodyHtml].filter(Boolean).join('\n');
    htmlInput.value = merged;
    veDirty = false;
    updateSizeAndStatusOnly();
    if (veSyncStatus) {
      veSyncStatus.textContent = '✓ Synced to HTML Code — ab Save/Update kar sakte ho.';
      veSyncStatus.style.color = '#047857';
    }
  }

  function scheduleVisualSync() {
    veDirty = true;
    if (veSyncStatus) {
      veSyncStatus.textContent = 'Editing... auto-syncing changes';
      veSyncStatus.style.color = '#4338ca';
    }
    if (veSyncTimer) clearTimeout(veSyncTimer);
    veSyncTimer = setTimeout(() => syncFromVisualEditor(), 250);
  }

  function loadVisualEditorFrame() {
    const { fontLinks } = splitFontLinksAndBody(htmlInput.value);
    veSavedFontLinks = fontLinks;
    veSelectedImg = null;
    veDirty = false;
    veIframe.srcdoc = buildPreviewDoc(htmlInput.value, cssInput.value, veDark, { editable: true });
    if (veSyncStatus) {
      veSyncStatus.textContent = 'Loading design into Visual Editor...';
      veSyncStatus.style.color = '#475569';
    }
  }

  veIframe.addEventListener('load', () => {
    const doc = veIframe.contentDocument;
    if (!doc || !doc.body) return;
    doc.body.setAttribute('contenteditable', 'true');

    doc.body.addEventListener('input', scheduleVisualSync);
    doc.body.addEventListener('blur', () => syncFromVisualEditor());

    // Keep links from navigating away while editing
    doc.body.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link) e.preventDefault();

      doc.querySelectorAll('[data-cc-ve-selected]').forEach((el) => el.removeAttribute('data-cc-ve-selected'));
      const img = e.target.closest('img');
      if (img) {
        img.setAttribute('data-cc-ve-selected', '1');
        veSelectedImg = img;
        if (veSyncStatus) {
          veSyncStatus.textContent = 'Image selected — click "🖼️ Media" button to replace it from Media Library!';
          veSyncStatus.style.color = '#4338ca';
        }
      } else {
        veSelectedImg = null;
      }
    });

    if (veSyncStatus) {
      veSyncStatus.textContent = 'Ready — click any text, heading, table cell, or image to edit directly!';
      veSyncStatus.style.color = '#047857';
    }
  });

  function execVeCmd(cmd, value = null) {
    const doc = veIframe.contentDocument;
    if (!doc || !doc.body) return;
    doc.body.focus();
    try {
      doc.execCommand(cmd, false, value);
      scheduleVisualSync();
    } catch (err) {
      console.warn('Visual editor command failed:', cmd, err);
    }
  }

  root.querySelectorAll(`#${uid}_veToolbar [data-cmd]`).forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => execVeCmd(btn.dataset.cmd));
  });

  veBlock?.addEventListener('change', () => {
    const val = veBlock.value;
    if (!val) return;
    execVeCmd('formatBlock', `<${val}>`);
    veBlock.value = '';
  });

  veColor?.addEventListener('input', () => execVeCmd('foreColor', veColor.value));
  veBg?.addEventListener('input', () => execVeCmd('hiliteColor', veBg.value));

  veLinkBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  veLinkBtn?.addEventListener('click', () => {
    const doc = veIframe.contentDocument;
    if (!doc) return;
    const sel = veIframe.contentWindow.getSelection();
    let existingHref = 'https://';
    if (sel && sel.anchorNode) {
      const a = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('a');
      if (a && a.getAttribute('href')) existingHref = a.getAttribute('href');
    }
    const url = prompt('Enter link URL:', existingHref);
    if (url === null) return;
    if (!url.trim()) {
      execVeCmd('unlink');
    } else {
      execVeCmd('createLink', url.trim());
    }
  });

  veMediaBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  veMediaBtn?.addEventListener('click', () => {
    const doc = veIframe.contentDocument;
    if (!doc) return;
    const targetImg = veSelectedImg && doc.body.contains(veSelectedImg) ? veSelectedImg : null;
    openMediaPicker((url) => {
      if (!url) return;
      if (targetImg) {
        targetImg.setAttribute('src', url);
        targetImg.removeAttribute('data-cc-ve-selected');
        veSelectedImg = null;
        scheduleVisualSync();
        syncFromVisualEditor();
      } else {
        doc.body.focus();
        execVeCmd('insertImage', url);
        syncFromVisualEditor();
      }
    }, { initialTab: 'library' });
  });

  veReloadBtn?.addEventListener('click', () => {
    if (veDirty && !confirm('Unsaved visual edits will be replaced with current HTML/CSS code. Continue?')) return;
    loadVisualEditorFrame();
  });

  root.querySelectorAll('[data-ve-vp]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.veVp === 'desktop');
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-ve-vp]').forEach((b) => b.classList.toggle('active', b === btn));
      veStage.classList.toggle('mobile', btn.dataset.veVp === 'mobile');
    });
  });

  root.querySelectorAll('[data-ve-theme]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.veTheme === 'light');
    btn.addEventListener('click', () => {
      syncFromVisualEditor();
      veDark = btn.dataset.veTheme === 'dark';
      root.querySelectorAll('[data-ve-theme]').forEach((b) => b.classList.toggle('active', b === btn));
      veStage.classList.toggle('dark', veDark);
      loadVisualEditorFrame();
    });
  });

  function refreshPreview() {
    if (activeTab !== 'preview') return;
    const hostedUrl = (urlInput?.value || '').trim();
    if (hostedUrl && isValidHttpUrl(hostedUrl)) {
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
      iframe.removeAttribute('srcdoc');
      if (iframe.src !== hostedUrl) iframe.src = hostedUrl;
      iframe.style.minHeight = '420px';
      return;
    }
    iframe.setAttribute('sandbox', 'allow-same-origin');
    iframe.removeAttribute('src');
    iframe.srcdoc = buildPreviewDoc(htmlInput.value, cssInput.value, previewDark);
  }

  function updateMeta() {
    updateSizeAndStatusOnly();
    refreshPreview();
  }

  function switchTab(tabName) {
    if (activeTab === 'visual' && tabName !== 'visual') {
      syncFromVisualEditor();
    }
    activeTab = tabName;
    root.querySelectorAll('.hc-tabs .hc-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    root.querySelectorAll('.hc-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.panel === tabName);
    });
    if (tabName === 'visual') loadVisualEditorFrame();
    if (tabName === 'preview') refreshPreview();
  }

  root.querySelectorAll('.hc-tabs .hc-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  loadVisualBtn?.addEventListener('click', () => {
    switchTab('visual');
  });

  root.querySelectorAll('[data-vp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-vp]').forEach((b) => b.classList.toggle('active', b === btn));
      stage.classList.toggle('mobile', btn.dataset.vp === 'mobile');
    });
  });

  root.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const mode = btn.dataset.themeToggle;
    btn.classList.toggle('active', mode === 'light');
    btn.addEventListener('click', () => {
      previewDark = mode === 'dark';
      root.querySelectorAll('[data-theme-toggle]').forEach((b) => b.classList.toggle('active', b === btn));
      stage.classList.toggle('dark', previewDark);
      refreshPreview();
    });
  });

  root.querySelectorAll(`#${uid}_modeToggle [data-display-mode]`).forEach((btn) => {
    btn.addEventListener('click', () => {
      setDisplayMode(btn.dataset.displayMode, true);
      updateSizeAndStatusOnly();
    });
  });

  function maybeAutoSelectCustom() {
    if (modeManuallyChosen) return;
    const hasCustom = Boolean(htmlInput.value.trim()) || isValidHttpUrl((urlInput?.value || '').trim());
    if (hasCustom && contentDisplayMode !== 'custom') {
      setDisplayMode('custom', false);
    }
  }

  async function handleHtmlFile(file) {
    if (!file) return;
    const text = await file.text();
    const { html, extractedCss } = parseUploadedHtml(text);
    htmlInput.value = html;
    htmlName.textContent = file.name;
    if (extractedCss) {
      if (!cssInput.value.trim()) {
        cssInput.value = extractedCss;
        cssName.textContent = `Extracted from ${file.name}`;
      } else if (confirm(`"${file.name}" also contains <style> CSS. Replace current CSS box with it?`)) {
        cssInput.value = extractedCss;
        cssName.textContent = `Extracted from ${file.name}`;
      }
    }
    maybeAutoSelectCustom();
    updateMeta();
    if (activeTab === 'visual') loadVisualEditorFrame();
  }

  async function handleCssFile(file) {
    if (!file) return;
    const text = await file.text();
    cssInput.value = text.trim();
    cssName.textContent = file.name;
    updateMeta();
    if (activeTab === 'visual') loadVisualEditorFrame();
  }

  function wireDrop(dropEl, handler) {
    ['dragenter', 'dragover'].forEach((evt) => {
      dropEl.addEventListener(evt, (e) => {
        e.preventDefault();
        dropEl.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropEl.addEventListener(evt, (e) => {
        e.preventDefault();
        dropEl.classList.remove('dragover');
      });
    });
    dropEl.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) handler(file);
    });
  }

  htmlFile.addEventListener('change', (e) => handleHtmlFile(e.target.files?.[0]));
  cssFile.addEventListener('change', (e) => handleCssFile(e.target.files?.[0]));
  wireDrop(htmlDrop, handleHtmlFile);
  wireDrop(cssDrop, handleCssFile);

  urlInput?.addEventListener('input', () => { maybeAutoSelectCustom(); updateMeta(); });
  openUrlBtn?.addEventListener('click', () => {
    const u = (urlInput?.value || '').trim();
    if (isValidHttpUrl(u)) window.open(u, '_blank', 'noopener,noreferrer');
  });
  clearUrlBtn?.addEventListener('click', () => {
    if (urlInput) {
      urlInput.value = '';
      updateMeta();
      urlInput.focus();
    }
  });
  htmlInput.addEventListener('input', () => { maybeAutoSelectCustom(); updateMeta(); });
  cssInput.addEventListener('input', updateMeta);

  clearBtn.addEventListener('click', () => {
    if (!confirm('Clear Hosted URL, custom HTML, and CSS?')) return;
    api.reset();
  });

  const api = {
    getValue() {
      // Flush any unsaved visual edits before saving to Firestore
      if (activeTab === 'visual') {
        syncFromVisualEditor();
      }
      return {
        contentDisplayMode,
        customUrl: (urlInput?.value || '').trim(),
        customHtml: htmlInput.value.trim(),
        customCss: cssInput.value.trim()
      };
    },
    setValue({ contentDisplayMode: savedMode = '', customUrl = '', customHtml = '', customCss = '' } = {}) {
      veDirty = false;
      if (urlInput) urlInput.value = customUrl || '';
      htmlInput.value = customHtml || '';
      cssInput.value = customCss || '';
      htmlName.textContent = customHtml ? 'Loaded saved HTML' : 'Click or drag .html / .htm';
      cssName.textContent = customCss ? 'Loaded saved CSS' : 'Click or drag .css stylesheet';
      if (savedMode === 'editor' || savedMode === 'custom') {
        setDisplayMode(savedMode, true);
      } else {
        setDisplayMode((customUrl || customHtml) ? 'custom' : 'editor', false);
      }
      switchTab('html');
      updateMeta();
    },
    reset() {
      veDirty = false;
      veSavedFontLinks = [];
      modeManuallyChosen = false;
      setDisplayMode('editor', false);
      if (urlInput) urlInput.value = '';
      htmlInput.value = '';
      cssInput.value = '';
      htmlFile.value = '';
      cssFile.value = '';
      htmlName.textContent = 'Click or drag .html / .htm';
      cssName.textContent = 'Click or drag .css stylesheet';
      switchTab('html');
      updateMeta();
    },
    validate() {
      const { customUrl, customHtml, customCss } = api.getValue();
      if (customUrl && !isValidHttpUrl(customUrl)) {
        alert('Please enter a valid https:// Hosted Web Page URL (or leave it empty).');
        urlInput?.focus();
        return false;
      }
      const totalBytes = byteSize(customHtml) + byteSize(customCss);
      if (totalBytes > MAX_COMBINED_BYTES) {
        alert(`Custom HTML + CSS is too large (${formatBytes(totalBytes)}). Maximum allowed is 400 KB.`);
        return false;
      }
      return true;
    },
    hasContent() {
      return Boolean((urlInput?.value || '').trim() || htmlInput.value.trim());
    }
  };

  updateMeta();
  return api;
}
