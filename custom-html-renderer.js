/**
 * Adaptive Shadow DOM renderer for Custom HTML + CSS posts on Code Cloner Web.
 * - Renders directly in the normal page flow (no iframe, no double scrollbar)
 * - Isolates custom CSS inside Shadow DOM so it never breaks the site shell
 * - Hoists Google Fonts (<link> & @import) into document.head so custom fonts work in Shadow DOM
 * - Automatically syncs with light/dark theme toggles
 * - Wraps wide tables for horizontal mobile scrolling, adds copy buttons to <pre>,
 *   opens external links safely, supports click-to-zoom images, and strips scripts/XSS vectors
 */

import { getSyntaxThemeCss, highlightAllCodeBlocks } from './syntax-highlighter.js';

const HOST_ATTR = 'data-cc-custom-host';
const ROOT_CLASS = 'cc-custom-root';
const hoistedFontUrls = new Set();

function isAllowedExternalUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (/^https:\/\//i.test(url)) return true;
  return false;
}

function isFontStylesheetUrl(rawUrl) {
  const url = String(rawUrl || '').trim().toLowerCase();
  return (
    url.includes('fonts.googleapis.com') ||
    url.includes('fonts.gstatic.com') ||
    url.includes('cdn.jsdelivr.net/npm/bootstrap-icons') ||
    url.includes('cdnjs.cloudflare.com/ajax/libs/font-awesome')
  );
}

function hoistStylesheet(url) {
  if (!isAllowedExternalUrl(url)) return;
  if (hoistedFontUrls.has(url)) return;
  hoistedFontUrls.add(url);

  const existing = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'))
    .some((el) => el.getAttribute('href') === url);
  if (existing) return;

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

function detectDarkTheme() {
  const html = document.documentElement;
  const body = document.body;
  const dataTheme = (
    html?.getAttribute('data-theme') ||
    body?.getAttribute('data-theme') ||
    ''
  ).toLowerCase();
  if (dataTheme === 'dark') return true;
  if (dataTheme === 'light') return false;

  const hasDarkClass =
    html?.classList.contains('dark') ||
    html?.classList.contains('dark-theme') ||
    html?.classList.contains('dark-mode') ||
    body?.classList.contains('dark') ||
    body?.classList.contains('dark-theme') ||
    body?.classList.contains('dark-mode');
  if (hasDarkClass) return true;

  try {
    const saved = (localStorage.getItem('theme') || localStorage.getItem('cc-theme') || '').toLowerCase();
    if (saved === 'dark') return true;
  } catch { /* ignore */ }

  return false;
}

function sanitizeUrlValue(val) {
  const trimmed = String(val || '').trim();
  const compact = trimmed.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (compact.startsWith('javascript:') || compact.startsWith('vbscript:') || compact.startsWith('data:text/html')) {
    return '#';
  }
  return trimmed;
}

function sanitizeCustomCss(rawCss) {
  let css = String(rawCss || '');

  // Hoist Google Fonts / icon font @import statements out to document.head
  css = css.replace(/@import\s+(?:url\(\s*['"]?([^'")]+)['"]?\s*\)|['"]([^'"]+)['"])\s*[^;]*;/gi, (_m, u1, u2) => {
    const url = (u1 || u2 || '').trim();
    if (isAllowedExternalUrl(url)) {
      hoistStylesheet(url);
    }
    return '';
  });

  // Strip dangerous legacy CSS constructs
  css = css.replace(/expression\s*\([^)]*\)/gi, '');
  css = css.replace(/behavior\s*:[^;]+;?/gi, '');
  css = css.replace(/-moz-binding\s*:[^;]+;?/gi, '');

  // Remap document-level selectors to Shadow DOM host/root so AI-generated CSS works cleanly
  css = css.replace(/(^|[},;\s])(:root)(?=\s*[{,:\[])/gm, '$1:host, .' + ROOT_CLASS);
  css = css.replace(/(^|[},;\s])(html|body)(?=\s*[{,.:#\[>~+])/gm, '$1.' + ROOT_CLASS);

  return css.trim();
}

function parseAndSanitizeCustomHtml(rawHtml) {
  const input = String(rawHtml || '').trim();
  if (!input) return { html: '', extractedCss: '' };

  const parser = new DOMParser();
  const isFullDoc = /<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]/i.test(input);
  const doc = parser.parseFromString(
    isFullDoc ? input : `<!DOCTYPE html><html><head></head><body>${input}</body></html>`,
    'text/html'
  );

  // Hoist safe font/icon stylesheets
  doc.querySelectorAll('link[rel~="stylesheet"][href]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (isAllowedExternalUrl(href) && isFontStylesheetUrl(href)) {
      hoistStylesheet(href);
    }
  });

  // Collect any embedded <style> blocks
  const styleChunks = [];
  doc.querySelectorAll('style').forEach((styleEl) => {
    if (styleEl.textContent && styleEl.textContent.trim()) {
      styleChunks.push(styleEl.textContent);
    }
    styleEl.remove();
  });

  // Strip unsafe elements from body
  const body = doc.body;
  body.querySelectorAll('script, noscript, object, embed, applet, base, meta, title').forEach((el) => el.remove());

  // Strip inline event handlers and sanitize URL attributes
  const allEls = body.querySelectorAll('*');
  allEls.forEach((el) => {
    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'href' || name === 'src' || name === 'action' || name === 'formaction' || name === 'xlink:href' || name === 'poster') {
        const clean = sanitizeUrlValue(attr.value);
        if (clean !== attr.value) el.setAttribute(attr.name, clean);
      }
    }

    // Safe external links
    if (el.tagName === 'A') {
      const href = (el.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href)) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    }

    // Native responsive image hints
    if (el.tagName === 'IMG') {
      if (!el.getAttribute('loading')) el.setAttribute('loading', 'lazy');
      if (!el.getAttribute('decoding')) el.setAttribute('decoding', 'async');
    }
  });

  return {
    html: body.innerHTML,
    extractedCss: styleChunks.join('\n\n')
  };
}

function buildBaseStyles() {
  return `
    :host {
      display: block;
      width: 100%;
      color: var(--cc-text);
      font-family: 'Outfit', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.65;
      text-size-adjust: 100%;
      -webkit-text-size-adjust: 100%;
      --cc-text: #1e293b;
      --cc-heading: #0f172a;
      --cc-muted: #64748b;
      --cc-surface: #f8fafc;
      --cc-surface-soft: rgba(15, 23, 42, 0.04);
      --cc-border: rgba(15, 23, 42, 0.12);
      --cc-accent: #4f46e5;
      --cc-accent-2: #06b6d4;
      --cc-code-bg: #0f172a;
      --cc-code-text: #e2e8f0;
    }

    :host([data-theme="dark"]),
    .${ROOT_CLASS}.cc-dark {
      --cc-text: #e2e8f0;
      --cc-heading: #f8fafc;
      --cc-muted: #94a3b8;
      --cc-surface: rgba(30, 41, 59, 0.72);
      --cc-surface-soft: rgba(255, 255, 255, 0.06);
      --cc-border: rgba(148, 163, 184, 0.22);
      --cc-accent: #818cf8;
      --cc-accent-2: #22d3ee;
      --cc-code-bg: #020617;
      --cc-code-text: #e2e8f0;
    }

    .${ROOT_CLASS},
    .${ROOT_CLASS} *,
    .${ROOT_CLASS} *::before,
    .${ROOT_CLASS} *::after {
      box-sizing: border-box;
    }

    .${ROOT_CLASS} {
      width: 100%;
      max-width: 100%;
      background: transparent !important;
      color: var(--cc-text);
      margin: 0;
      padding: 0;
      overflow-wrap: break-word;
      word-break: normal;
    }

    .${ROOT_CLASS} img,
    .${ROOT_CLASS} video,
    .${ROOT_CLASS} svg,
    .${ROOT_CLASS} canvas,
    .${ROOT_CLASS} iframe {
      max-width: 100%;
    }

    .${ROOT_CLASS} img {
      height: auto;
      border-radius: 12px;
      cursor: zoom-in;
    }

    .${ROOT_CLASS} a {
      color: var(--cc-accent);
      text-decoration-thickness: 1px;
      text-underline-offset: 3px;
    }

    .${ROOT_CLASS} .cc-table-scroll {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior-x: contain;
      touch-action: pan-x pan-y;
      margin: 1rem 0;
      border-radius: 12px;
    }

    .${ROOT_CLASS} .cc-table-scroll > table {
      width: 100%;
      min-width: 480px;
      border-collapse: collapse;
      margin: 0;
    }

    .${ROOT_CLASS} pre {
      position: relative;
      max-width: 100%;
      overflow-x: auto !important;
      overflow-y: hidden;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior-x: contain;
      touch-action: pan-x pan-y;
      white-space: pre !important;
      word-break: normal !important;
      overflow-wrap: normal !important;
      border-radius: 12px;
    }

    .${ROOT_CLASS} pre code {
      white-space: pre !important;
      word-break: normal !important;
      overflow-wrap: normal !important;
    }

    .${ROOT_CLASS} .cc-copy-btn {
      position: absolute;
      top: 8px;
      right: 8px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 600;
      font-family: system-ui, -apple-system, sans-serif;
      color: #f8fafc;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 7px;
      cursor: pointer;
      backdrop-filter: blur(6px);
      transition: background 0.15s ease, opacity 0.15s ease;
      z-index: 2;
    }

    .${ROOT_CLASS} .cc-copy-btn:hover {
      background: rgba(79, 70, 229, 0.9);
    }

    @media (max-width: 640px) {
      .${ROOT_CLASS} {
        font-size: 0.97rem;
      }
      .${ROOT_CLASS} .cc-table-scroll > table {
        min-width: 420px;
      }
    }
  `;
}

function openDefaultLightbox(src, alt) {
  let modal = document.getElementById('cc-custom-img-lightbox');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'cc-custom-img-lightbox';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.92);display:flex;align-items:center;justify-content:center;padding:20px;cursor:zoom-out;backdrop-filter:blur(6px);';
    const img = document.createElement('img');
    img.style.cssText = 'max-width:95vw;max-height:90vh;object-fit:contain;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,0.45);';
    modal.appendChild(img);
    modal.addEventListener('click', () => modal.remove());
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape' && document.body.contains(modal)) {
        modal.remove();
        document.removeEventListener('keydown', onEsc);
      }
    });
    document.body.appendChild(modal);
  }
  const img = modal.querySelector('img');
  img.src = src;
  img.alt = alt || '';
}

let themeObserver = null;
const activeHosts = new Set();

function syncAllThemes() {
  const isDark = detectDarkTheme();
  const mode = isDark ? 'dark' : 'light';
  activeHosts.forEach((host) => {
    if (!host.isConnected) {
      activeHosts.delete(host);
      return;
    }
    host.setAttribute('data-theme', mode);
    const root = host.shadowRoot?.querySelector('.' + ROOT_CLASS);
    if (root) {
      root.classList.toggle('cc-dark', isDark);
      root.classList.toggle('cc-light', !isDark);
      root.setAttribute('data-theme', mode);
    }
  });
}

function ensureThemeObserver() {
  if (themeObserver || typeof MutationObserver === 'undefined') return;
  themeObserver = new MutationObserver(() => syncAllThemes());
  if (document.documentElement) {
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme']
    });
  }
  if (document.body) {
    themeObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'data-theme']
    });
  }
}

export function clearCustomHtmlFrom(container) {
  if (!container) return;
  container.removeAttribute('data-cc-custom-rendered');
  const existing = container.querySelector(`[${HOST_ATTR}]`);
  if (existing) {
    activeHosts.delete(existing);
    existing.remove();
  }
}

/**
 * Renders an external hosted web page (Vercel, Netlify, GitHub Pages, etc.)
 * seamlessly fitted inside `container` with responsive sizing, fullscreen toggle,
 * auto-height postMessage support, and an external-open fallback.
 */
let embedMsgListenerBound = false;
function ensureEmbedHeightListener() {
  if (embedMsgListenerBound) return;
  embedMsgListenerBound = true;
  window.addEventListener('message', (event) => {
    const data = event?.data;
    if (!data || typeof data !== 'object') return;
    if (data.type !== 'cc-embed-height') return;
    const h = Number(data.height);
    if (!Number.isFinite(h) || h < 180 || h > 16000) return;
    document.querySelectorAll('iframe[data-cc-hosted-frame]').forEach((frame) => {
      if (frame.contentWindow === event.source) {
        frame.style.height = `${Math.ceil(h)}px`;
        frame.style.minHeight = `${Math.ceil(h)}px`;
      }
    });
  });
}

function ensureHostedEmbedStyles() {
  if (document.getElementById('cc-hosted-embed-styles')) return;
  const style = document.createElement('style');
  style.id = 'cc-hosted-embed-styles';
  style.textContent = `
    .cc-hosted-wrap {
      width: 100%;
      border-radius: 12px;
      overflow: hidden;
      background: transparent;
      display: flex;
      flex-direction: column;
    }
    .cc-hosted-stage {
      position: relative;
      width: 100%;
    }
    .cc-hosted-loader {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: linear-gradient(90deg, #4f46e5, #06b6d4, #4f46e5);
      background-size: 200% 100%;
      animation: ccHostedBar 1.2s linear infinite;
      pointer-events: none;
      z-index: 2;
    }
    @keyframes ccHostedBar {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .cc-hosted-frame {
      width: 100%;
      height: calc(100dvh - 54px);
      min-height: 75dvh;
      border: 0;
      display: block;
      background: #ffffff;
      -webkit-overflow-scrolling: touch;
    }
    .cc-hosted-wrap.cc-hosted-fullscreen {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100% !important;
      height: 100% !important;
      max-width: none !important;
      max-height: none !important;
      min-width: 0 !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border-radius: 0 !important;
      border: 0 !important;
      overflow: hidden !important;
      display: block !important;
    }
    .cc-hosted-wrap.cc-hosted-fullscreen .cc-hosted-stage {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100% !important;
      height: 100% !important;
      max-width: none !important;
      max-height: none !important;
      min-width: 0 !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
      display: block !important;
    }
    .cc-hosted-wrap.cc-hosted-fullscreen .cc-hosted-frame {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      width: 100%;
      height: 100%;
      max-width: none !important;
      max-height: none !important;
      min-width: 0 !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      display: block !important;
    }
    @media (max-width: 768px) {
      .cc-hosted-wrap {
        border-radius: 0;
      }
      .cc-hosted-wrap:not(.cc-hosted-fullscreen) .cc-hosted-frame {
        height: calc(100dvh - var(--cc-reader-bar-h, 50px));
        min-height: calc(100dvh - var(--cc-reader-bar-h, 50px));
      }
    }
  `;
  document.head.appendChild(style);
}

export function isValidHostedUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function applyReaderZoom(zoomPercent = 100, target = null) {
  const pct = Math.min(200, Math.max(60, Number(zoomPercent) || 100));
  const scale = pct / 100;

  // Hosted cross-origin iframe zoom (scales cleanly via transform + inverse dimensions)
  const frame = target?.matches?.('iframe[data-cc-hosted-frame]')
    ? target
    : target?.querySelector?.('iframe[data-cc-hosted-frame]') || document.querySelector('iframe[data-cc-hosted-frame]');

  if (frame) {
    // Always clear any leftover CSS zoom on wrapper targets so we never double-scale
    document.querySelectorAll('[data-cc-zoom-target]').forEach((el) => {
      if (el.style.zoom) el.style.zoom = '';
    });
    const isFull = Boolean(frame.closest('.cc-hosted-fullscreen'));
    if (isFull) {
      frame.style.position = 'absolute';
      frame.style.top = '0';
      frame.style.left = '0';
      frame.style.maxWidth = 'none';
      frame.style.maxHeight = 'none';
    }
    if (pct === 100) {
      frame.style.transform = '';
      frame.style.transformOrigin = '';
      frame.style.width = '100%';
      frame.style.height = isFull ? '100%' : '';
    } else {
      frame.style.transformOrigin = '0 0';
      frame.style.transform = `scale(${scale})`;
      frame.style.width = `${(100 / scale).toFixed(4)}%`;
      frame.style.height = isFull
        ? `${(100 / scale).toFixed(4)}%`
        : `calc((100dvh - var(--cc-reader-bar-h, 52px)) / ${scale})`;
    }
    return pct;
  }

  // Standard HTML / Shadow DOM content zoom
  const zoomTarget = target || document.querySelector('[data-cc-zoom-target]');
  if (zoomTarget) {
    zoomTarget.style.zoom = pct === 100 ? '' : `${pct}%`;
  }
  return pct;
}

export function createReaderZoomController({
  outBtn,
  resetBtn,
  inBtn,
  min = 60,
  max = 200,
  step = 10,
  getTarget = () => null
} = {}) {
  let zoomPercent = 100;

  function render() {
    if (resetBtn) resetBtn.textContent = `${zoomPercent}%`;
    if (outBtn) outBtn.disabled = zoomPercent <= min;
    if (inBtn) inBtn.disabled = zoomPercent >= max;
    applyReaderZoom(zoomPercent, getTarget());
  }

  outBtn?.addEventListener('click', () => {
    zoomPercent = Math.max(min, zoomPercent - step);
    render();
  });
  inBtn?.addEventListener('click', () => {
    zoomPercent = Math.min(max, zoomPercent + step);
    render();
  });
  resetBtn?.addEventListener('click', () => {
    zoomPercent = 100;
    render();
  });

  render();
  return {
    getZoom: () => zoomPercent,
    setZoom: (next) => {
      zoomPercent = Math.min(max, Math.max(min, Number(next) || 100));
      render();
    },
    reapply: () => applyReaderZoom(zoomPercent, getTarget())
  };
}

export function renderHostedUrlInto(container, { customUrl = '', title = 'Hosted Page', fullViewport = false } = {}) {
  if (!container) return false;
  const trimmedUrl = String(customUrl || '').trim();
  if (!isValidHostedUrl(trimmedUrl)) return false;

  ensureHostedEmbedStyles();
  ensureEmbedHeightListener();
  clearCustomHtmlFrom(container);

  container.innerHTML = '';
  container.setAttribute('data-cc-custom-rendered', 'true');
  container.setAttribute('data-cc-hosted-rendered', 'true');

  const wrap = document.createElement('div');
  wrap.className = fullViewport ? 'cc-hosted-wrap cc-hosted-fullscreen' : 'cc-hosted-wrap';

  const stage = document.createElement('div');
  stage.className = 'cc-hosted-stage';
  const loader = document.createElement('div');
  loader.className = 'cc-hosted-loader';

  const frame = document.createElement('iframe');
  frame.className = 'cc-hosted-frame';
  frame.setAttribute('data-cc-hosted-frame', 'true');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads');
  frame.setAttribute('loading', 'eager');
  frame.setAttribute('allowfullscreen', 'true');
  frame.title = String(title || 'Hosted Page');
  frame.src = trimmedUrl;
  frame.addEventListener('load', () => {
    loader.style.display = 'none';
  });

  stage.appendChild(loader);
  stage.appendChild(frame);
  wrap.appendChild(stage);
  container.appendChild(wrap);

  return true;
}

/**
 * Renders a Hosted URL (when provided) or custom HTML/CSS inside `container`
 * using an isolated Shadow DOM while keeping normal document flow.
 * Returns true if hosted URL or custom HTML was rendered.
 */
export function renderCustomHtmlInto(container, { customUrl = '', customHtml = '', customCss = '', title = 'Hosted Page', onImageClick = null } = {}) {
  if (!container) return false;
  if (isValidHostedUrl(customUrl)) {
    return renderHostedUrlInto(container, { customUrl, title });
  }
  const trimmedHtml = String(customHtml || '').trim();
  if (!trimmedHtml) {
    clearCustomHtmlFrom(container);
    return false;
  }

  const { html, extractedCss } = parseAndSanitizeCustomHtml(trimmedHtml);
  const mergedCss = [extractedCss, String(customCss || '').trim()].filter(Boolean).join('\n\n');
  const safeCss = sanitizeCustomCss(mergedCss);

  container.innerHTML = '';
  container.setAttribute('data-cc-custom-rendered', 'true');

  const host = document.createElement('div');
  host.setAttribute(HOST_ATTR, 'true');
  const isDark = detectDarkTheme();
  const mode = isDark ? 'dark' : 'light';
  host.setAttribute('data-theme', mode);

  const shadow = host.attachShadow({ mode: 'open' });

  const baseStyle = document.createElement('style');
  baseStyle.textContent = buildBaseStyles() + '\n' + getSyntaxThemeCss();
  shadow.appendChild(baseStyle);

  if (safeCss) {
    const userStyle = document.createElement('style');
    userStyle.textContent = safeCss;
    shadow.appendChild(userStyle);
  }

  const root = document.createElement('div');
  root.className = `${ROOT_CLASS} ${isDark ? 'cc-dark' : 'cc-light'}`;
  root.setAttribute('data-theme', mode);
  root.innerHTML = html;

  // Wrap tables so wide comparison tables scroll cleanly on mobile
  root.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('cc-table-scroll')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'cc-table-scroll';
    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  });

  // Add copy buttons to <pre> blocks (read clean text before adding badge/spans)
  root.querySelectorAll('pre').forEach((pre) => {
    const codeText = (pre.querySelector('code')?.textContent ?? pre.textContent ?? '').trim();
    if (!codeText) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cc-copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(codeText);
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      } catch {
        btn.textContent = 'Error';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      }
    });
    pre.appendChild(btn);
  });

  // Image click-to-zoom
  root.querySelectorAll('img').forEach((img) => {
    img.addEventListener('click', (e) => {
      // Allow clickable image links to open normally
      if (img.closest('a')) return;
      e.preventDefault();
      if (typeof onImageClick === 'function') {
        onImageClick(img.currentSrc || img.src, img.alt || '');
      } else {
        openDefaultLightbox(img.currentSrc || img.src, img.alt || '');
      }
    });
  });

  shadow.appendChild(root);
  container.appendChild(host);

  // Auto-detect & highlight all <pre> code blocks inside Shadow DOM
  // (run after attaching so computed background luminance detection works)
  highlightAllCodeBlocks(root, { showLangBadge: true });

  activeHosts.add(host);
  ensureThemeObserver();
  return true;
}
