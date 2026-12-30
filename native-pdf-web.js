const PDFJS_VERSION = '3.11.174';
const PDFJS_SCRIPT_URL = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
const PDFJS_WORKER_URL = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;

let pdfJsLoadPromise = null;
let activeController = null;

export function hasMeaningfulHtmlContent(html) {
  const raw = String(html || '');
  if (!raw.trim()) return false;
  // Treat embedded media/code blocks as meaningful content even without surrounding text
  if (/<(img|iframe|video|audio|pre|table|svg|object|embed)\b/i.test(raw)) {
    return true;
  }
  const textOnly = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200b/g, '')
    .trim();
  return textOnly.length > 0;
}

export function extractDriveFileId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /docs\.google\.com\/(?:file|document|presentation)\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.usercontent\.google\.com\/download\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /[?&]id=([a-zA-Z0-9_-]{20,})/i
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) return match[1];
  }
  return '';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadPdfJs() {
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return Promise.resolve(window.pdfjsLib);
  }
  if (pdfJsLoadPromise) return pdfJsLoadPromise;

  pdfJsLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PDFJS_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
        resolve(window.pdfjsLib);
      } else {
        pdfJsLoadPromise = null;
        reject(new Error('PDF renderer failed to initialize.'));
      }
    };
    script.onerror = () => {
      pdfJsLoadPromise = null;
      reject(new Error('Failed to load PDF rendering library.'));
    };
    document.head.appendChild(script);
  });

  return pdfJsLoadPromise;
}

function buildEmbedFallbackUrl(rawUrl) {
  const driveId = extractDriveFileId(rawUrl);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview?rm=minimal`;
  }
  return rawUrl;
}

function ensureNativePdfStyles() {
  if (document.getElementById('native-pdf-web-styles')) return;
  const style = document.createElement('style');
  style.id = 'native-pdf-web-styles';
  style.textContent = `
    .native-pdf-title-row {
      padding: 1.15rem 1.25rem 0.8rem;
      border-bottom: 1px solid rgba(76, 111, 166, 0.14);
    }
    .native-pdf-title-row h1 {
      margin: 0 !important;
      font-size: clamp(1.18rem, 2.2vw, 1.55rem);
      line-height: 1.28;
    }
    .native-pdf-stack {
      position: relative;
      width: 100%;
      background: #ffffff;
      border-radius: 0 0 var(--lrn-radius-xl, 18px) var(--lrn-radius-xl, 18px);
      overflow: hidden;
    }
    .native-pdf-page {
      position: relative;
      width: 100%;
      background: #ffffff;
      line-height: 0;
    }
    .native-pdf-page + .native-pdf-page {
      border-top: 1px solid rgba(15, 23, 42, 0.07);
    }
    .native-pdf-page canvas {
      display: block;
      width: 100% !important;
      height: auto !important;
      max-width: 100% !important;
      user-select: none;
      -webkit-user-select: none;
      touch-action: pan-y pinch-zoom;
    }
    .native-pdf-page-skeleton {
      position: absolute;
      inset: 14px;
      border-radius: 10px;
      background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
      background-size: 200% 100%;
      animation: nativePdfShimmer 1.3s ease-in-out infinite;
    }
    @keyframes nativePdfShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .native-pdf-page-badge {
      position: fixed;
      right: 16px;
      bottom: 84px;
      z-index: 60;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.72);
      color: #ffffff;
      font-size: 0.76rem;
      font-weight: 600;
      letter-spacing: 0.01em;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      pointer-events: none;
      opacity: 0;
      transform: translateY(6px);
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .native-pdf-page-badge.visible {
      opacity: 1;
      transform: translateY(0);
    }
    .native-pdf-loading {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.7rem;
      padding: 3.4rem 1.25rem;
      text-align: center;
      color: #475569;
    }
    .native-pdf-spinner {
      width: 32px;
      height: 32px;
      border-radius: 999px;
      border: 3px solid rgba(79, 70, 229, 0.16);
      border-top-color: #4f46e5;
      animation: nativePdfSpin 0.8s linear infinite;
    }
    @keyframes nativePdfSpin {
      to { transform: rotate(360deg); }
    }
    .native-pdf-error {
      padding: 2rem 1.25rem;
      text-align: center;
      color: #334155;
    }
    .native-pdf-error p {
      margin: 0.5rem auto 1rem;
      max-width: 440px;
      font-size: 0.92rem;
      line-height: 1.5;
      color: #64748b;
    }
    .native-pdf-error-actions {
      display: flex;
      gap: 0.65rem;
      justify-content: center;
      flex-wrap: wrap;
    }
    .native-pdf-error-actions a,
    .native-pdf-error-actions button {
      border: 1px solid rgba(79, 70, 229, 0.35);
      background: rgba(79, 70, 229, 0.08);
      color: #3730a3;
      padding: 0.52rem 0.95rem;
      border-radius: 999px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
    }
    .native-pdf-fallback-frame {
      width: 100%;
      min-height: 78vh;
      border: 0;
      display: block;
      background: #ffffff;
    }
    [data-page="exercise"] .exercise-content.is-pdf-native,
    .read-content.is-pdf-native {
      padding: 0 !important;
      overflow: hidden;
      background: #ffffff !important;
    }
    [data-theme="dark"] .native-pdf-title-row,
    body.dark .native-pdf-title-row {
      background: #161a22;
      border-bottom-color: rgba(255, 255, 255, 0.1);
    }
    [data-theme="dark"] .native-pdf-title-row h1,
    body.dark .native-pdf-title-row h1 {
      color: #f1f5f9 !important;
    }
    [data-theme="dark"] .native-pdf-page canvas,
    body.dark .native-pdf-page canvas {
      filter: brightness(0.92) contrast(1.02);
    }
    @media (max-width: 720px) {
      [data-page="exercise"] .exercise-content.is-pdf-native {
        border-radius: 14px !important;
      }
      .native-pdf-title-row {
        padding: 0.95rem 0.9rem 0.7rem;
      }
      .native-pdf-page-badge {
        right: 12px;
        bottom: 76px;
      }
    }
  `;
  document.head.appendChild(style);
}

function teardownActivePdf() {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
  const existingBadge = document.getElementById('nativePdfPageBadge');
  if (existingBadge) existingBadge.remove();
}

export async function renderNativePdfInto(container, { pdfUrl, title, showTitleHeader = true }) {
  ensureNativePdfStyles();
  teardownActivePdf();

  const controller = new AbortController();
  activeController = controller;

  container.classList.add('is-pdf-native');
  container.innerHTML = `
    ${showTitleHeader ? `<div class="native-pdf-title-row"><h1>${escapeHtml(title || 'Lesson')}</h1></div>` : ''}
    <div class="native-pdf-stack" id="nativePdfStack">
      <div class="native-pdf-loading">
        <div class="native-pdf-spinner"></div>
        <div><strong>Loading lesson…</strong></div>
      </div>
    </div>
  `;

  const stack = container.querySelector('#nativePdfStack');

  const showFallback = (message, canEmbed = true) => {
    if (controller.signal.aborted) return;
    if (canEmbed) {
      const embedUrl = buildEmbedFallbackUrl(pdfUrl);
      stack.innerHTML = `
        <iframe
          class="native-pdf-fallback-frame"
          src="${escapeHtml(embedUrl)}"
          title="${escapeHtml(title || 'Lesson')}"
          loading="lazy"
          allow="autoplay">
        </iframe>
      `;
      return;
    }
    stack.innerHTML = `
      <div class="native-pdf-error">
        <strong>Couldn't load this lesson</strong>
        <p>${escapeHtml(message || 'Make sure the Google Drive file is set to "Anyone with the link" (Viewer).')}</p>
        <div class="native-pdf-error-actions">
          <button type="button" id="nativePdfRetryBtn">Retry</button>
          <a href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer">Open Link</a>
        </div>
      </div>
    `;
    stack.querySelector('#nativePdfRetryBtn')?.addEventListener('click', () => {
      renderNativePdfInto(container, { pdfUrl, title, showTitleHeader });
    });
  };

  try {
    const proxyUrl = `/api/pdf-proxy?url=${encodeURIComponent(pdfUrl)}`;
    const [pdfjsLib, response] = await Promise.all([
      loadPdfJs(),
      fetch(proxyUrl, { signal: controller.signal })
    ]);

    if (controller.signal.aborted) return;

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      if (errJson.code === 'PDF_TOO_LARGE' || response.status === 413) {
        // Large PDF (>4 MB): gracefully embed minimal preview without breaking reading
        showFallback(errJson.error, true);
        return;
      }
      // If running on a local static server without Vercel /api routes (404), fall back cleanly
      if (response.status === 404 && !errJson.error) {
        showFallback('', true);
        return;
      }
      showFallback(errJson.error || 'Failed to load PDF.', false);
      return;
    }

    const arrayBuffer = await response.arrayBuffer();
    if (controller.signal.aborted) return;

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    if (controller.signal.aborted) {
      pdfDoc.destroy();
      return;
    }

    controller.signal.addEventListener('abort', () => {
      try { pdfDoc.destroy(); } catch {}
    }, { once: true });

    const pageCount = pdfDoc.numPages;
    if (!pageCount) {
      showFallback('This PDF has no pages.', false);
      return;
    }

    // Measure first page aspect ratio immediately so placeholders don't jump
    const firstPage = await pdfDoc.getPage(1);
    const firstVp = firstPage.getViewport({ scale: 1 });
    const defaultAspect = (firstVp.height / firstVp.width) || 1.414;

    stack.innerHTML = '';

    const pageElements = [];
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const wrap = document.createElement('div');
      wrap.className = 'native-pdf-page';
      wrap.dataset.pageNum = String(pageNum);
      wrap.style.aspectRatio = `${1} / ${defaultAspect}`;

      const skeleton = document.createElement('div');
      skeleton.className = 'native-pdf-page-skeleton';
      wrap.appendChild(skeleton);

      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-label', `${title || 'Lesson'} — Page ${pageNum}`);
      wrap.appendChild(canvas);

      stack.appendChild(wrap);
      pageElements.push({ pageNum, wrap, canvas, skeleton, renderedWidth: 0, rendering: false });
    }

    const renderPage = async (entry) => {
      if (controller.signal.aborted || entry.rendering) return;
      const cssWidth = Math.max(280, Math.floor(stack.clientWidth || window.innerWidth));
      if (entry.renderedWidth > 0 && Math.abs(entry.renderedWidth - cssWidth) < 48) return;

      entry.rendering = true;
      try {
        const page = await pdfDoc.getPage(entry.pageNum);
        if (controller.signal.aborted) return;

        const baseVp = page.getViewport({ scale: 1 });
        entry.wrap.style.aspectRatio = `${baseVp.width} / ${baseVp.height}`;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
        const renderScale = (cssWidth / baseVp.width) * dpr;
        const viewport = page.getViewport({ scale: renderScale });

        entry.canvas.width = Math.floor(viewport.width);
        entry.canvas.height = Math.floor(viewport.height);

        const ctx = entry.canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, entry.canvas.width, entry.canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        entry.renderedWidth = cssWidth;
        if (entry.skeleton?.parentNode) entry.skeleton.remove();
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error('Error rendering PDF page', entry.pageNum, err);
        }
      } finally {
        entry.rendering = false;
      }
    };

    // Lazy-render visible pages + nearby buffer for fast open & smooth scrolling
    const io = new IntersectionObserver((entries) => {
      for (const item of entries) {
        if (!item.isIntersecting) continue;
        const pageNum = Number(item.target.dataset.pageNum);
        const entry = pageElements[pageNum - 1];
        if (entry) renderPage(entry);
      }
    }, { rootMargin: '600px 0px' });

    pageElements.forEach((entry) => io.observe(entry.wrap));
    controller.signal.addEventListener('abort', () => io.disconnect(), { once: true });

    // Kick off first 2 pages right away for instant above-the-fold display
    renderPage(pageElements[0]);
    if (pageElements[1]) renderPage(pageElements[1]);

    // Subtle floating page badge (only visible while scrolling multi-page PDFs)
    if (pageCount > 1) {
      const badge = document.createElement('div');
      badge.id = 'nativePdfPageBadge';
      badge.className = 'native-pdf-page-badge';
      badge.textContent = `1 / ${pageCount}`;
      document.body.appendChild(badge);

      let hideTimer = null;
      const updateBadge = () => {
        if (controller.signal.aborted) return;
        const viewportMid = window.innerHeight * 0.45;
        let current = 1;
        for (const entry of pageElements) {
          const rect = entry.wrap.getBoundingClientRect();
          if (rect.top <= viewportMid) {
            current = entry.pageNum;
          } else {
            break;
          }
        }
        badge.textContent = `${current} / ${pageCount}`;
        badge.classList.add('visible');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => badge.classList.remove('visible'), 1250);
      };

      window.addEventListener('scroll', updateBadge, { passive: true, signal: controller.signal });
      controller.signal.addEventListener('abort', () => {
        clearTimeout(hideTimer);
        badge.remove();
      }, { once: true });
    }

    // Re-render sharply if screen rotates / window resizes significantly
    let resizeTimer = null;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (controller.signal.aborted) return;
        pageElements.forEach((entry) => {
          const rect = entry.wrap.getBoundingClientRect();
          if (entry.renderedWidth > 0 && rect.bottom > -400 && rect.top < window.innerHeight + 400) {
            renderPage(entry);
          }
        });
      }, 220);
    };
    window.addEventListener('resize', onResize, { passive: true, signal: controller.signal });
    controller.signal.addEventListener('abort', () => clearTimeout(resizeTimer), { once: true });
  } catch (error) {
    if (error?.name === 'AbortError' || controller.signal.aborted) return;
    console.error('Native PDF viewer error:', error);
    showFallback(error?.message || 'Unable to load PDF.', true);
  }
}

export function clearNativePdfFrom(container) {
  teardownActivePdf();
  if (container) container.classList.remove('is-pdf-native');
}
