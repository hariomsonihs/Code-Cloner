import { db } from "./firebase-config.js";
import { doc, getDoc, updateDoc, increment, collection, query, where, limit, getDocs, setDoc, addDoc, onSnapshot, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { app } from "./firebase-config.js";
import { escapeHtml, formatDate, initShellNavigation, iconSvg, TYPE_LABELS, TYPE_SINGULAR } from "./ui.js";
import { initNotifications } from "./notifications.js";
import { renderCustomHtmlInto, renderHostedUrlInto, isValidHostedUrl, createReaderZoomController } from "./custom-html-renderer.js";
import { detectLanguage, highlightCodeToHtml, getLanguageLabel, highlightAllCodeBlocks, ensureSyntaxThemeInDocument } from "./syntax-highlighter.js";

function hasRichText(raw) {
  return String(raw || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
}

function shouldRenderCustom(data, editorHtml) {
  const hasCustom = Boolean((data?.customUrl || "").trim() || (data?.customHtml || "").trim());
  if (!hasCustom) return false;
  const mode = String(data?.contentDisplayMode || "").trim().toLowerCase();
  if (mode === "editor") return !hasRichText(editorHtml);
  return true;
}

initShellNavigation();
initNotifications();

const params = new URLSearchParams(location.search);
const type = params.get("type") || "articles";
const id = params.get("id");

const card = document.getElementById("readCard");
const backBtn = document.getElementById("backBtn");
const bookmarkBtn = document.getElementById("bookmarkBtn");
const shareBtn = document.getElementById("shareBtn");
const backToTop = document.getElementById("backToTop");
const progressBar = document.getElementById("readProgress");

// Back button (icon pill in bottom bar; keep descriptive title & aria-label)
const backMap = { articles:"articles.html", tips:"tips.html", facts:"facts.html", projects:"projects.html", resources:"resources.html" };
backBtn.href = backMap[type] || "articles.html";
const backLabel = "Back to " + (TYPE_LABELS[type] || (type.charAt(0).toUpperCase() + type.slice(1)));
backBtn.title = backLabel;
backBtn.setAttribute("aria-label", backLabel);

let currentContentTitle = "";
const hostedViewport = document.getElementById("hostedViewport");
const readZoomController = createReaderZoomController({
  outBtn: document.getElementById("readZoomOutBtn"),
  resetBtn: document.getElementById("readZoomResetBtn"),
  inBtn: document.getElementById("readZoomInBtn"),
  getTarget: () => {
    if (document.body.getAttribute("data-reader-mode") === "hosted") {
      return hostedViewport?.querySelector("iframe[data-cc-hosted-frame]") || null;
    }
    return document.getElementById("readPageWrap");
  }
});

// ── Reading Progress Bar ──
window.addEventListener("scroll", () => {
  const el = document.documentElement;
  const pct = (el.scrollTop / (el.scrollHeight - el.clientHeight)) * 100;
  progressBar.style.width = Math.min(pct, 100) + "%";
  backToTop.classList.toggle("show", el.scrollTop > 300);
});
backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

// ── Bookmarks (LocalStorage + Cloud Sync) ──
const BKEY = "bs_bookmarks";
let activeBookmarkUid = null;
let unsubscribeBookmarks = null;
function getBookmarks() { try { return JSON.parse(localStorage.getItem(BKEY) || "[]"); } catch { return []; } }
function saveBookmarks(arr) { localStorage.setItem(BKEY, JSON.stringify(arr.slice(-200))); }
function isBookmarked() { return getBookmarks().some(b => b.id === id && b.type === type); }

function mergeBookmarkLists(localArr, remoteArr) {
  const map = new Map();
  [...(Array.isArray(remoteArr) ? remoteArr : []), ...(Array.isArray(localArr) ? localArr : [])].forEach(b => {
    if (!b || !b.id || !b.type) return;
    const key = `${b.type}:${b.id}`;
    const prev = map.get(key);
    const ts = Number(b.savedAt || 0);
    if (!prev || ts >= Number(prev.savedAt || 0)) {
      map.set(key, { id: b.id, type: b.type, title: b.title || prev?.title || "", savedAt: ts || Date.now() });
    }
  });
  return [...map.values()].sort((a, b) => Number(a.savedAt || 0) - Number(b.savedAt || 0)).slice(-200);
}

async function pushBookmarksToCloud(arr) {
  if (!activeBookmarkUid) return;
  try {
    await setDoc(doc(db, "users", activeBookmarkUid), { bookmarks: arr.slice(-200) }, { merge: true });
  } catch (e) {
    console.warn("Bookmark cloud sync skipped:", e);
  }
}

function updateBookmarkBtn() {
  if (isBookmarked()) {
    bookmarkBtn.innerHTML = `<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg><span class="cc-rb-label">Saved</span>`;
    bookmarkBtn.classList.add("saved");
    bookmarkBtn.title = "Saved";
  } else {
    bookmarkBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg><span class="cc-rb-label">Save</span>`;
    bookmarkBtn.classList.remove("saved");
    bookmarkBtn.title = "Save";
  }
}
updateBookmarkBtn();

// Update drawer bookmark count badge
function updateDrawerBmCount() {
  const el = document.getElementById("drawerBmCount");
  if (!el) return;
  const count = getBookmarks().length;
  el.textContent = count;
  el.style.display = count ? "inline" : "none";
}
updateDrawerBmCount();

// Keep bookmarks synced with Firestore when signed in
try {
  const bmAuth = getAuth(app);
  onAuthStateChanged(bmAuth, (user) => {
    if (unsubscribeBookmarks) { unsubscribeBookmarks(); unsubscribeBookmarks = null; }
    activeBookmarkUid = user?.uid || null;
    if (!activeBookmarkUid) return;
    let seeded = false;
    unsubscribeBookmarks = onSnapshot(doc(db, "users", activeBookmarkUid), (snap) => {
      const remoteExists = snap.exists() && Array.isArray(snap.data()?.bookmarks);
      const remote = remoteExists ? snap.data().bookmarks : null;
      if (!seeded) {
        seeded = true;
        const local = getBookmarks();
        if (remote === null) {
          if (local.length) pushBookmarksToCloud(local);
        } else {
          const merged = mergeBookmarkLists(local, remote);
          saveBookmarks(merged);
          const remoteSet = new Set(remote.map(b => `${b.type}:${b.id}`));
          const mergedSet = new Set(merged.map(b => `${b.type}:${b.id}`));
          if (mergedSet.size !== remoteSet.size || [...mergedSet].some(k => !remoteSet.has(k))) {
            pushBookmarksToCloud(merged);
          }
        }
      } else if (remote !== null) {
        saveBookmarks(remote);
      }
      updateBookmarkBtn();
      updateDrawerBmCount();
    }, () => {});
  });
} catch {}

bookmarkBtn.addEventListener("click", () => {
  const bms = getBookmarks();
  let updated;
  if (isBookmarked()) {
    updated = bms.filter(b => !(b.id === id && b.type === type));
  } else {
    const title = currentContentTitle || document.querySelector("#readCard h1")?.textContent || "";
    updated = [...bms, { id, type, title, savedAt: Date.now() }];
  }
  saveBookmarks(updated);
  pushBookmarksToCloud(updated);
  updateBookmarkBtn();
  updateDrawerBmCount();
});

// ── Share ──
const APK_URL = "https://github.com/hariomsonihs/Code-Cloner/releases/latest/download/code_cloner_v2.2.0.apk";
shareBtn.addEventListener("click", async () => {
  const title = currentContentTitle || document.querySelector("#readCard h1")?.textContent || document.title;
  const cleanUrl = `${location.origin}${location.pathname}?type=${type}&id=${id}`;
  const shareText = `${title}\n\n🔗 Read here: ${cleanUrl}\n\n📱 Download Code Cloner App:\n${APK_URL}`;
  if (navigator.share) {
    try { await navigator.share({ title, text: shareText, url: cleanUrl }); return; } catch {}
  }
  await navigator.clipboard.writeText(shareText);
  shareBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg><span class="cc-rb-label">Copied!</span>`;
  setTimeout(() => {
    shareBtn.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg><span class="cc-rb-label">Share</span>`;
  }, 2000);
});

// ── Views Counter ──
async function incrementViews() {
  try { await updateDoc(doc(db, type, id), { views: increment(1) }); } catch {}
}

function displayViews(count) {
  document.querySelectorAll(".views-badge").forEach(el => {
    el.innerHTML = `${iconSvg("eye", 13)} ${count} views`;
    el.style.display = "inline-flex";
  });
}

// ── Related Content ──
async function loadRelated(category, currentId) {
  if (!category) return;
  try {
    const q = query(collection(db, type), where("category", "==", category), limit(6));
    const snap = await getDocs(q);
    const items = snap.docs.filter(d => d.id !== currentId).slice(0, 5);
    if (!items.length) return;
    const section = document.getElementById("relatedSection");
    const grid = document.getElementById("relatedGrid");
    const dots = document.getElementById("relatedDots");
    const titleField = type === "projects" ? "name" : "title";
    const bannerMap = { articles:"banner-article", tips:"banner-tip", facts:"banner-fact", projects:"banner-project", resources:"banner-resource" };
    grid.innerHTML = items.map(d => {
      const data = d.data();
      const hasImage = data.imageUrl && data.imageUrl.trim();
      const bannerHTML = hasImage
        ? `<div class="card-banner card-banner-img"><img src="${escapeHtml(data.imageUrl)}" alt="" loading="lazy" onerror="this.parentElement.classList.remove('card-banner-img');this.remove()"/></div>`
        : `<div class="card-banner ${bannerMap[type] || 'banner-article'}">
             <span class="card-banner-icon">${iconSvg(type, 32)}</span>
             <div class="card-banner-shape"></div>
           </div>`;
      return `<a class="content-card" href="read.html?type=${type}&id=${d.id}">
        ${bannerHTML}
        <div class="card-top" style="padding:.75rem 1rem 0">
          <div class="badge-row"><span class="badge">${escapeHtml(data.category || "")}</span></div>
          <h3 style="font-size:.9rem;margin:0 0 .4rem;line-height:1.3">${escapeHtml(data[titleField] || data.title || "")}</h3>
        </div>
      </a>`;
    }).join("");

    // Dots
    dots.innerHTML = items.map((_, i) => `<button class="related-dot${i===0?' active':''}" data-i="${i}"></button>`).join("");
    dots.querySelectorAll(".related-dot").forEach(dot => {
      dot.addEventListener("click", () => {
        const card = grid.children[+dot.dataset.i];
        if (card) grid.scrollTo({ left: card.offsetLeft - grid.offsetLeft, behavior: "smooth" });
      });
    });
    grid.addEventListener("scroll", () => {
      const idx = Math.round(grid.scrollLeft / (grid.children[0]?.offsetWidth + 12));
      dots.querySelectorAll(".related-dot").forEach((d, i) => d.classList.toggle("active", i === idx));
    }, { passive: true });

    section.style.display = "block";
  } catch {}
}

function esc(t){return String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");}

// Fix code blocks for syntax highlighting
function fixCodeBlocks(container) {
  if (!container) return;
  ensureSyntaxThemeInDocument();

  // Save clean code text before adding copy buttons or badges
  container.querySelectorAll('pre').forEach(pre => {
    if (pre.dataset.ccRawSaved === '1') return;
    const rawText = (pre.querySelector('code')?.textContent ?? pre.textContent ?? '');
    pre.dataset.ccRawCode = rawText;
    pre.dataset.ccRawSaved = '1';
  });

  // Apply auto-detected colorful syntax highlighting (offline, supports Kotlin/XML/Java/JS/HTML/CSS/etc.)
  highlightAllCodeBlocks(container, { showLangBadge: true, forceDark: true });

  // Add copy button to all code blocks
  container.querySelectorAll('pre').forEach(pre => {
    if (pre.parentElement?.querySelector?.('.code-copy-btn') && pre.dataset.ccCopyAdded === '1') return;
    if (pre.querySelector('.code-copy-btn')) return;
    pre.dataset.ccCopyAdded = '1';

    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'code-copy-btn';
    copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>Copy';
    copyBtn.onclick = () => {
      const code = pre.dataset.ccRawCode ?? pre.querySelector('code')?.textContent ?? pre.textContent;
      navigator.clipboard.writeText(code).then(() => {
        copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>Copied!';
        setTimeout(() => {
          copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>Copy';
        }, 2000);
      });
    };
    wrapper.appendChild(copyBtn);
  });

  // Add zoom functionality to all images
  container.querySelectorAll('img').forEach(img => {
    img.style.cursor = 'pointer';
    img.onclick = () => openImageZoom(img.src, img.alt);
  });
}

// Image zoom modal with pinch-to-zoom support
function openImageZoom(src, alt) {
  const overlay = document.createElement('div');
  overlay.className = 'image-zoom-overlay';
  overlay.innerHTML = `
    <button class="image-zoom-close">✕</button>
    <div class="image-zoom-content">
      <img src="${src}" alt="${alt || ''}" />
    </div>
    <div class="image-zoom-controls">
      <button class="image-zoom-btn" data-action="zoom-out">−</button>
      <button class="image-zoom-btn" data-action="reset">⟲</button>
      <button class="image-zoom-btn" data-action="zoom-in">+</button>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  setTimeout(() => overlay.classList.add('active'), 10);
  
  const img = overlay.querySelector('img');
  const content = overlay.querySelector('.image-zoom-content');
  const closeBtn = overlay.querySelector('.image-zoom-close');
  const controls = overlay.querySelectorAll('.image-zoom-btn');
  
  let scale = 1;
  let posX = 0;
  let posY = 0;
  let isDragging = false;
  let startX = 0;
  let startY = 0;
  
  // Pinch to zoom variables
  let initialDistance = 0;
  let initialScale = 1;
  
  function updateTransform() {
    img.style.transform = `translate(${posX}px, ${posY}px) scale(${scale})`;
  }
  
  function zoomIn() {
    scale = Math.min(scale + 0.3, 5);
    updateTransform();
  }
  
  function zoomOut() {
    scale = Math.max(scale - 0.3, 0.5);
    if (scale === 1) { posX = 0; posY = 0; }
    updateTransform();
  }
  
  function resetZoom() {
    scale = 1;
    posX = 0;
    posY = 0;
    updateTransform();
  }
  
  // Mouse wheel zoom
  content.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.deltaY < 0) zoomIn();
    else zoomOut();
  }, { passive: false });
  
  // Double click to zoom
  img.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    if (scale > 1) resetZoom();
    else {
      scale = 2;
      updateTransform();
    }
  });
  
  // Mouse drag to pan
  img.addEventListener('mousedown', (e) => {
    if (scale > 1) {
      isDragging = true;
      startX = e.clientX - posX;
      startY = e.clientY - posY;
      img.classList.add('dragging');
      e.preventDefault();
    }
  });
  
  document.addEventListener('mousemove', (e) => {
    if (isDragging) {
      posX = e.clientX - startX;
      posY = e.clientY - startY;
      updateTransform();
    }
  });
  
  document.addEventListener('mouseup', () => {
    isDragging = false;
    img.classList.remove('dragging');
  });
  
  // Touch pinch to zoom
  function getDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  
  img.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      initialDistance = getDistance(e.touches);
      initialScale = scale;
    } else if (e.touches.length === 1 && scale > 1) {
      isDragging = true;
      startX = e.touches[0].clientX - posX;
      startY = e.touches[0].clientY - posY;
    }
  }, { passive: false });
  
  img.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const currentDistance = getDistance(e.touches);
      const scaleChange = currentDistance / initialDistance;
      scale = Math.min(Math.max(initialScale * scaleChange, 0.5), 5);
      updateTransform();
    } else if (e.touches.length === 1 && isDragging) {
      e.preventDefault();
      posX = e.touches[0].clientX - startX;
      posY = e.touches[0].clientY - startY;
      updateTransform();
    }
  }, { passive: false });
  
  img.addEventListener('touchend', () => {
    isDragging = false;
    if (scale < 1) resetZoom();
  });
  
  // Control buttons
  controls.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = btn.dataset.action;
      if (action === 'zoom-in') zoomIn();
      else if (action === 'zoom-out') zoomOut();
      else if (action === 'reset') resetZoom();
    });
  });
  
  // Close button
  closeBtn.onclick = () => closeImageZoom(overlay);
  
  // Close on overlay click (only if not zoomed)
  overlay.onclick = (e) => { 
    if (e.target === overlay && scale === 1) closeImageZoom(overlay); 
  };
  
  // Close on ESC key
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      closeImageZoom(overlay);
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);
}

function closeImageZoom(overlay) {
  overlay.classList.remove('active');
  document.body.style.overflow = '';
  setTimeout(() => overlay.remove(), 300);
}

function plainToHtml(text) {
  if (!text) return "";
  // Agar already HTML hai toh as-is return karo
  if (/<[a-z][\s\S]*>/i.test(text)) return text;
  // Plain text ko HTML paragraphs mein convert karo
  return text
    .split(/\n\n+/)
    .map(para => {
      const lines = para.split("\n").map(l => l.trimEnd());
      // Bullet list detect karo
      if (lines.every(l => /^[-•*]\s/.test(l) || l === "")) {
        const items = lines.filter(l => l).map(l => `<li>${esc(l.replace(/^[-•*]\s/, ""))}</li>`).join("");
        return `<ul>${items}</ul>`;
      }
      // Numbered list detect karo
      if (lines.every(l => /^\d+\.\s/.test(l) || l === "")) {
        const items = lines.filter(l => l).map(l => `<li>${esc(l.replace(/^\d+\.\s/, ""))}</li>`).join("");
        return `<ol>${items}</ol>`;
      }
      // Normal paragraph — newlines ko <br> mein
      return `<p>${lines.map(l => esc(l)).join("<br>")}</p>`;
    })
    .join("");
}

function renderArticle(data) {
  const tags = data.tags ? data.tags.split(",").map(t => t.trim()).filter(Boolean) : [];
  
  // Update meta tags for SEO
  updateMetaTags(data.title, data.description || data.content?.substring(0, 160) || "", data.imageUrl, {
    tags: data.tags,
    category: data.category,
    type: "articles",
    createdAt: data.createdAt,
  });
  
  card.innerHTML = `
    <div class="badge-row">
      ${data.category ? `<span class="badge">${esc(data.category)}</span>` : ""}
      ${data.readTime ? `<span class="badge">${iconSvg("clock", 12)} ${esc(data.readTime)}</span>` : ""}
    </div>
    <h1>${esc(data.title)}</h1>
    <div class="read-meta">
      ${data.createdAt ? `<span>${iconSvg("calendar", 13)} ${formatDate(data.createdAt)}</span>` : ""}
      ${data.readTime ? `<span>${iconSvg("clock", 13)} ${esc(data.readTime)}</span>` : ""}
      <span class="views-badge" style="display:none"></span>
      ${AUTHOR_HTML}
    </div>
    <div class="read-body ql-editor" id="readBodyHtml"></div>
    ${tags.length ? `<div class="read-tags">${tags.map(t => `<span class="badge">${esc(t)}</span>`).join("")}</div>` : ""}
  `;
  document.title = `${data.title} | Code Cloner`;
  const bodyEl = document.getElementById("readBodyHtml");
  if (bodyEl) {
    if (shouldRenderCustom(data, data.content || data.description || "")) {
      bodyEl.classList.remove("ql-editor");
      renderCustomHtmlInto(bodyEl, {
        customUrl: data.customUrl || "",
        customHtml: data.customHtml || "",
        customCss: data.customCss || "",
        title: data.title || "Article",
        onImageClick: openImageZoom
      });
    } else {
      bodyEl.innerHTML = plainToHtml(data.content || data.description || "");
      // Fix and highlight code blocks
      setTimeout(() => fixCodeBlocks(bodyEl), 100);
    }
  }
}

function renderTip(data) {
  // Update meta tags for SEO
  updateMetaTags(data.title, data.description || data.body?.substring(0, 160) || "", data.imageUrl, {
    tags: data.tags,
    category: data.category,
    type: "tips",
    createdAt: data.createdAt,
  });
  
  card.innerHTML = `
    <div class="badge-row">
      ${data.category ? `<span class="badge">${esc(data.category)}</span>` : ""}
      <span class="badge">${iconSvg("tips", 12)} ${TYPE_SINGULAR.tips}</span>
    </div>
    <h1>${esc(data.title)}</h1>
    <div class="read-meta">
      ${data.createdAt ? `<span>${iconSvg("calendar", 13)} ${formatDate(data.createdAt)}</span>` : ""}
      <span class="views-badge" style="display:none"></span>
      ${AUTHOR_HTML}
    </div>
    <div class="read-body ql-editor" id="tipBodyHtml"></div>
    ${data.example ? `
      <div style="margin-top:1.4rem" id="tipExampleWrap">
        <p style="font-weight:600;margin:0 0 .5rem;color:var(--text)">Code Example</p>
        <pre class="cc-syntax-dark" style="border:1px solid rgba(148,163,184,0.22);border-radius:14px;padding:1rem;overflow-x:auto;font-size:.88rem;line-height:1.6;position:relative"><code>${esc(data.example)}</code></pre>
      </div>` : ""}
    ${data.tags ? `<div class="read-tags">${data.tags.split(",").map(t=>`<span class="badge">${esc(t.trim())}</span>`).join("")}</div>` : ""}
  `;
  document.title = `${data.title} | Code Cloner`;
  const tipExampleWrap = document.getElementById("tipExampleWrap");
  if (tipExampleWrap) {
    setTimeout(() => fixCodeBlocks(tipExampleWrap), 50);
  }
  const tipEl = document.getElementById("tipBodyHtml");
  if (tipEl) {
    if (shouldRenderCustom(data, data.body || "")) {
      tipEl.classList.remove("ql-editor");
      renderCustomHtmlInto(tipEl, {
        customUrl: data.customUrl || "",
        customHtml: data.customHtml || "",
        customCss: data.customCss || "",
        title: data.title || "Tip",
        onImageClick: openImageZoom
      });
    } else {
      tipEl.innerHTML = plainToHtml(data.body || "");
      // Fix and highlight code blocks
      setTimeout(() => fixCodeBlocks(tipEl), 100);
    }
  }
}

function renderFact(data) {
  // Update meta tags for SEO
  updateMetaTags(data.title, data.description || data.body?.substring(0, 160) || "", data.imageUrl, {
    tags: data.tags,
    category: data.category,
    type: "facts",
    createdAt: data.createdAt,
  });
  
  card.innerHTML = `
    <div class="badge-row">
      ${data.category ? `<span class="badge">${esc(data.category)}</span>` : ""}
      <span class="badge">${iconSvg("facts", 12)} ${TYPE_SINGULAR.facts}</span>
    </div>
    <h1>${esc(data.title)}</h1>
    <div class="read-meta">
      ${data.createdAt ? `<span>${iconSvg("calendar", 13)} ${formatDate(data.createdAt)}</span>` : ""}
      <span class="views-badge" style="display:none"></span>
      ${data.source ? `<span>${iconSvg("resources", 13)} <a href="${esc(data.source)}" target="_blank" rel="noopener" style="color:var(--brand-2)">Source</a></span>` : ""}
      ${AUTHOR_HTML}
    </div>
    <div class="read-body ql-editor" id="factBodyHtml"></div>
  `;
  document.title = `${data.title} | Code Cloner`;
  const factEl = document.getElementById("factBodyHtml");
  if (factEl) {
    if (shouldRenderCustom(data, data.body || data.description || "")) {
      factEl.classList.remove("ql-editor");
      renderCustomHtmlInto(factEl, {
        customUrl: data.customUrl || "",
        customHtml: data.customHtml || "",
        customCss: data.customCss || "",
        title: data.title || "Fact",
        onImageClick: openImageZoom
      });
    } else {
      factEl.innerHTML = data.body || plainToHtml(data.description || "");
      // Fix and highlight code blocks
      setTimeout(() => fixCodeBlocks(factEl), 100);
    }
  }
}

function renderProject(data) {
  // Update meta tags for SEO
  updateMetaTags(data.name, data.description?.substring(0, 160) || "", data.imageUrl, {
    tags: data.tags,
    category: data.category,
    stack: data.stack,
    type: "projects",
    createdAt: data.createdAt,
  });
  
  // Support old single `code` field + new `codeFiles` array
  const files = (data.codeFiles && data.codeFiles.length)
    ? data.codeFiles
    : (data.code ? [{ name: "source.js", code: data.code }] : []);

  const linksHtml = [
    data.liveUrl   ? `<a class="proj-link-btn proj-live" href="${esc(data.liveUrl)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>Live Demo</a>` : "",
    data.repoUrl   ? `<a class="proj-link-btn proj-github" href="${esc(data.repoUrl)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>GitHub</a>` : "",
    data.outputUrl ? `<a class="proj-link-btn proj-output" href="${esc(data.outputUrl)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><polyline points="8 21 12 17 16 21"/></svg>Output</a>` : "",
  ].filter(Boolean).join("");

  const codeSection = files.length ? `
    <div class="proj-code-wrap">
      <div class="proj-tabs" id="projTabs">
        ${files.map((f, i) => `<button class="proj-tab${i === 0 ? " active" : ""}" data-idx="${i}">${esc(f.name)}</button>`).join("")}
      </div>
      <div class="proj-code-panels">
        ${files.map((f, i) => `
          <div class="proj-panel${i === 0 ? " active" : ""}" data-idx="${i}">
            <div class="proj-code-bar">
              <span class="proj-code-filename">${esc(f.name)}</span>
              <button class="proj-copy-btn" data-idx="${i}">Copy</button>
              <button class="proj-dl-btn" data-idx="${i}">${iconSvg("download", 13)} Download</button>
            </div>
            <pre class="proj-pre"><code>${esc(f.code)}</code></pre>
          </div>`).join("")}
      </div>
    </div>` : "";

  card.innerHTML = `
    <div class="badge-row">
      ${data.category ? `<span class="badge badge-pink">${esc(data.category)}</span>` : ""}
      ${data.level ? `<span class="badge">${esc(data.level)}</span>` : ""}
      ${data.stack ? `<span class="badge">${iconSvg("tool", 12)} ${esc(data.stack)}</span>` : ""}
    </div>
    <h1>${esc(data.name)}</h1>
    <div class="read-meta">
      ${data.createdAt ? `<span>${iconSvg("calendar", 13)} ${formatDate(data.createdAt)}</span>` : ""}
      <span class="views-badge" style="display:none"></span>
      ${AUTHOR_HTML}
    </div>
    ${linksHtml ? `<div class="proj-links">${linksHtml}</div>` : ""}
    <div class="proj-section-label">About this project</div>
    <div class="read-body ql-editor" id="projDescBody"></div>
    ${codeSection}
  `;
  document.title = `${data.name} | Code Cloner`;

  // Set description HTML safely
  const descEl = document.getElementById("projDescBody");
  if (descEl) {
    if (shouldRenderCustom(data, data.description || "")) {
      descEl.classList.remove("ql-editor");
      renderCustomHtmlInto(descEl, {
        customUrl: data.customUrl || "",
        customHtml: data.customHtml || "",
        customCss: data.customCss || "",
        title: data.name || "Project",
        onImageClick: openImageZoom
      });
    } else {
      descEl.innerHTML = plainToHtml(data.description || "");
      // Fix and highlight code blocks
      setTimeout(() => fixCodeBlocks(descEl), 100);
    }
  }

  // Tab switching
  const tabsEl = document.getElementById("projTabs");
  tabsEl?.addEventListener("click", e => {
    const btn = e.target.closest(".proj-tab");
    if (!btn) return;
    const idx = btn.dataset.idx;
    tabsEl.querySelectorAll(".proj-tab").forEach(t => t.classList.toggle("active", t.dataset.idx === idx));
    card.querySelectorAll(".proj-panel").forEach(p => p.classList.toggle("active", p.dataset.idx === idx));
  });
  
  // Apply auto-detected colorful syntax highlighting to project code files
  setTimeout(() => {
    ensureSyntaxThemeInDocument();
    card.querySelectorAll('.proj-pre').forEach(pre => {
      const block = pre.querySelector('code');
      if (!block) return;
      const panel = block.closest('.proj-panel');
      const idx = panel?.dataset.idx;
      const filename = files[idx]?.name || '';
      const rawCode = files[idx]?.code ?? block.textContent ?? '';
      const lang = detectLanguage(rawCode, filename);
      block.className = `language-${lang} cc-syntax-code`;
      block.innerHTML = highlightCodeToHtml(rawCode, lang);
      pre.classList.add('cc-syntax-dark');
      pre.dataset.ccLang = lang;
      if (lang !== 'plaintext' && !pre.querySelector('.cc-lang-badge')) {
        pre.style.position = 'relative';
        const badge = document.createElement('span');
        badge.className = 'cc-lang-badge';
        badge.textContent = getLanguageLabel(lang);
        pre.appendChild(badge);
        pre.classList.add('cc-has-lang-badge');
      }
    });
  }, 50);

  // Copy buttons
  card.querySelectorAll(".proj-copy-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = files[+btn.dataset.idx]?.code || "";
      navigator.clipboard.writeText(code).then(() => { btn.textContent = "Copied!"; setTimeout(() => btn.textContent = "Copy", 2000); });
    });
  });

  // Download buttons
  card.querySelectorAll(".proj-dl-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const f = files[+btn.dataset.idx];
      if (!f) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([f.code], { type: "text/plain" }));
      a.download = f.name;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  });
}

function renderResource(data) {
  // Update meta tags for SEO
  updateMetaTags(data.title, data.description?.substring(0, 160) || "", data.imageUrl, {
    tags: data.tags,
    category: data.category,
    type: "resources",
    createdAt: data.createdAt,
  });
  
  card.innerHTML = `
    <div class="badge-row">
      ${data.type ? `<span class="badge">${esc(data.type)}</span>` : ""}
      ${data.category ? `<span class="badge">${esc(data.category)}</span>` : ""}
    </div>
    <h1>${esc(data.title)}</h1>
    <div class="read-meta">
      ${data.createdAt ? `<span>${iconSvg("calendar", 13)} ${formatDate(data.createdAt)}</span>` : ""}
      <span class="views-badge" style="display:none"></span>
      ${data.url ? `<a href="${esc(data.url)}" target="_blank" rel="noopener" style="color:var(--brand-2)">${iconSvg("external", 13)} Open Resource</a>` : ""}
      ${AUTHOR_HTML}
    </div>
    <div class="read-body ql-editor" id="resourceBodyHtml"></div>
    ${data.tags ? `<div class="read-tags">${data.tags.split(",").map(t=>`<span class="badge">${esc(t.trim())}</span>`).join("")}</div>` : ""}
  `;
  document.title = `${data.title} | Code Cloner`;
  const resourceEl = document.getElementById("resourceBodyHtml");
  if (resourceEl) {
    if (shouldRenderCustom(data, data.body || data.description || "")) {
      resourceEl.classList.remove("ql-editor");
      renderCustomHtmlInto(resourceEl, {
        customUrl: data.customUrl || "",
        customHtml: data.customHtml || "",
        customCss: data.customCss || "",
        title: data.title || "Resource",
        onImageClick: openImageZoom
      });
    } else {
      resourceEl.innerHTML = data.body || plainToHtml(data.description || "");
      // Fix and highlight code blocks
      setTimeout(() => fixCodeBlocks(resourceEl), 100);
    }
  }
}

function renderError(msg) {
  card.innerHTML = `
    <div class="read-error">
      <h2>Oops!</h2>
      <p>${msg}</p>
      <a href="${backBtn.href}" class="read-back" style="margin-top:1rem;display:inline-flex">← Go Back</a>
    </div>
  `;
}

const AUTHOR_HTML = `<span>✍️ <a href="https://linkedin.com/in/hariomsonihs" target="_blank" rel="noopener me" style="color:var(--brand-2);font-weight:600;text-decoration:none">Hariom Kumar</a></span>`;

// Update meta tags dynamically for SEO
function updateMetaTags(title, description, imageUrl, extra = {}) {
  const fullTitle = `${title} | Code Cloner`;
  const cleanDesc = String(description || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().substring(0, 160);
  const fullUrl = `${location.origin}${location.pathname}${location.search}`;
  const imgUrl = imageUrl || `${location.origin}/code_cloner_logo.jpeg`;

  const kwParts = [
    title,
    extra.category,
    extra.stack,
    ...(extra.tags ? String(extra.tags).split(",").map(t => t.trim()) : []),
    "Code Cloner",
    "Hariom Kumar",
    "Hariom Soni",
    "hariomsonihs",
    "programming",
    "web development",
    "tutorial",
  ].filter(Boolean);
  const uniqueKw = [...new Set(kwParts)].join(", ");

  // Update title
  document.title = fullTitle;

  // Update or create meta tags
  setMeta("description", cleanDesc);
  setMeta("keywords", uniqueKw);
  setMeta("author", "Hariom Kumar (Hariom Soni)");
  setMeta("robots", "index, follow, max-image-preview:large, max-snippet:-1");

  // Open Graph
  setMeta("og:site_name", "Code Cloner", "property");
  setMeta("og:title", fullTitle, "property");
  setMeta("og:description", cleanDesc, "property");
  setMeta("og:url", fullUrl, "property");
  setMeta("og:image", imgUrl, "property");
  setMeta("og:type", "article", "property");
  setMeta("article:author", "Hariom Kumar", "property");

  // Twitter
  setMeta("twitter:title", fullTitle, "property");
  setMeta("twitter:description", cleanDesc, "property");
  setMeta("twitter:image", imgUrl, "property");
  setMeta("twitter:card", "summary_large_image", "property");

  // Canonical URL
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = fullUrl;

  // Dynamic JSON-LD Structured Data
  let publishedIso;
  try {
    const dt = typeof extra.createdAt?.toDate === "function" ? extra.createdAt.toDate() : (extra.createdAt ? new Date(extra.createdAt) : null);
    if (dt && !Number.isNaN(dt.getTime())) publishedIso = dt.toISOString();
  } catch {}

  const schemaType = extra.type === "projects" ? "SoftwareSourceCode" : "TechArticle";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": schemaType,
    "headline": title,
    "name": title,
    "description": cleanDesc,
    "image": imgUrl,
    "url": fullUrl,
    "mainEntityOfPage": fullUrl,
    "keywords": uniqueKw,
    ...(publishedIso ? { "datePublished": publishedIso } : {}),
    "author": {
      "@type": "Person",
      "name": "Hariom Kumar",
      "alternateName": ["Hariom Soni", "hariomsonihs"],
      "url": `${location.origin}/about.html`,
      "sameAs": [
        "https://github.com/hariomsonihs",
        "https://linkedin.com/in/hariomsonihs",
        "https://instagram.com/hariomsonihs"
      ]
    },
    "publisher": {
      "@type": "Organization",
      "name": "Code Cloner",
      "url": `${location.origin}/`,
      "logo": {
        "@type": "ImageObject",
        "url": `${location.origin}/code_cloner_logo.png`
      }
    }
  };
  let ldScript = document.getElementById("dynamicJsonLd");
  if (!ldScript) {
    ldScript = document.createElement("script");
    ldScript.type = "application/ld+json";
    ldScript.id = "dynamicJsonLd";
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(jsonLd);
}

function setMeta(name, content, attr = "name") {
  let meta = document.querySelector(`meta[${attr}="${name}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attr, name);
    document.head.appendChild(meta);
  }
  meta.content = content;
}

function makeSlug(text) {
  return String(text || "").toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

async function load() {
  if (!id) { renderError("No article ID found in URL."); return; }

  try {
    const snap = await getDoc(doc(db, type, id));
    if (!snap.exists()) { renderError("This content was not found or may have been deleted."); return; }

    const data = snap.data();
    // Save to reading history
    try {
      const HKEY = "bs_history";
      const hist = JSON.parse(localStorage.getItem(HKEY) || "[]");
      const titleField = type === "projects" ? (data.name || data.title || "Untitled") : (data.title || "Untitled");
      const existing = hist.findIndex(h => h.id === id && h.type === type);
      const entry = { id, type, title: titleField, category: data.category || "", imageUrl: data.imageUrl || "", readAt: Date.now() };
      if (existing !== -1) hist.splice(existing, 1);
      hist.unshift(entry);
      localStorage.setItem(HKEY, JSON.stringify(hist.slice(0, 100)));
    } catch {}
    // Show views as current + 1 (this visit counts)
    const currentViews = (data.views || 0) + 1;
    data._displayViews = currentViews;
    // Update URL with readable slug
    const titleField = type === "projects" ? (data.name || data.title || "Untitled") : (data.title || "Untitled");
    currentContentTitle = titleField;
    const slug = makeSlug(titleField);
    if (slug && !params.get("slug")) {
      const newUrl = `${location.pathname}?type=${type}&id=${id}&slug=${slug}`;
      history.replaceState(null, "", newUrl);
    }

    const editorBody = type === "articles"
      ? (data.content || data.description || "")
      : type === "tips"
        ? (data.body || "")
        : (data.body || data.description || "");
    const useFullDisplayHosted = isValidHostedUrl(data.customUrl) && shouldRenderCustom(data, editorBody);

    if (useFullDisplayHosted && hostedViewport) {
      document.body.setAttribute("data-reader-mode", "hosted");
      document.title = `${titleField} | Code Cloner`;
      updateMetaTags(titleField, data.description || editorBody.substring(0, 160) || "", data.imageUrl, {
        tags: data.tags,
        category: data.category,
        type,
        createdAt: data.createdAt,
      });
      hostedViewport.style.display = "block";
      renderHostedUrlInto(hostedViewport, {
        customUrl: data.customUrl.trim(),
        title: titleField,
        fullViewport: true
      });
      readZoomController.reapply();
      incrementViews();
    } else {
      document.body.setAttribute("data-reader-mode", "standard");
      if (hostedViewport) hostedViewport.style.display = "none";
      switch (type) {
        case "articles":  renderArticle(data);  break;
        case "tips":      renderTip(data);      break;
        case "facts":     renderFact(data);     break;
        case "projects":  renderProject(data);  break;
        case "resources": renderResource(data); break;
        default:          renderError("Unknown content type.");
      }
      // Always show views badge (even if 1st view)
      displayViews(currentViews);
      incrementViews();
      loadRelated(data.category, id);
      initEngagement();
      readZoomController.reapply();
    }

    // Record in user history if logged in
    const auth = getAuth(app);
    onAuthStateChanged(auth, async user => {
      if (!user) return;
      const titleField = type === "projects" ? data.name : data.title;
      try {
        await setDoc(doc(db, "users", user.uid, "history", id), {
          contentId: id, type, title: titleField || "",
          category: data.category || "",
          imageUrl: data.imageUrl || "",
          viewedAt: new Date(),
        });
      } catch {}
    }, { once: true });
  } catch (e) {
    renderError("Failed to load content: " + e.message);
  }
}

load();

// ── Reactions + Comments ──
function initEngagement() {
  document.getElementById("engageSection").style.display = "block";

  // ── Realtime reactions listener ──
  const REACT_KEY = `bs_reacted_${type}_${id}`;
  const myReaction = localStorage.getItem(REACT_KEY);
  if (myReaction) document.querySelector(`.react-btn[data-key="${myReaction}"]`)?.classList.add("reacted");

  // Listen to doc changes for realtime reaction counts
  onSnapshot(doc(db, type, id), snap => {
    const r = snap.data()?.reactions || {};
    ["like","love","fire","mind","clap"].forEach(k => {
      const el = document.getElementById(`react_${k}`);
      if (el) el.textContent = r[k] || 0;
    });
  });

  document.querySelectorAll(".react-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      const prev = localStorage.getItem(REACT_KEY);
      if (prev === key) {
        // Toggle off
        await updateDoc(doc(db, type, id), { [`reactions.${key}`]: increment(-1) });
        localStorage.removeItem(REACT_KEY);
        btn.classList.remove("reacted");
        return;
      }
      if (prev) {
        await updateDoc(doc(db, type, id), { [`reactions.${prev}`]: increment(-1) });
        document.querySelector(`.react-btn[data-key="${prev}"]`)?.classList.remove("reacted");
      }
      await updateDoc(doc(db, type, id), { [`reactions.${key}`]: increment(1) });
      localStorage.setItem(REACT_KEY, key);
      btn.classList.add("reacted");
    });
  });

  // ── Realtime comments ──
  listenComments();

  // Submit comment
  document.getElementById("submitComment").addEventListener("click", async () => {
    const text = document.getElementById("commentText").value.trim();
    const name = document.getElementById("commentName").value.trim() || "Anonymous";
    if (!text) { document.getElementById("commentText").focus(); return; }
    const btn = document.getElementById("submitComment");
    btn.disabled = true; btn.textContent = "Posting...";
    try {
      await addDoc(collection(db, type, id, "comments"), {
        name, text,
        contentTitle: currentContentTitle || document.querySelector("#readCard h1")?.textContent || "",
        contentType: type,
        contentId: id,
        createdAt: serverTimestamp()
      });
      document.getElementById("commentText").value = "";
      document.getElementById("commentName").value = "";
    } catch { alert("Failed to post comment."); }
    finally { btn.disabled = false; btn.textContent = "Post Comment"; }
  });
}

function listenComments() {
  const list = document.getElementById("commentsList");
  const countEl = document.getElementById("commentCount");
  const q = query(collection(db, type, id, "comments"), orderBy("createdAt", "asc"));
  onSnapshot(q, snap => {
    // Update comment count header
    if (countEl) countEl.textContent = snap.size ? `${snap.size} comment${snap.size !== 1 ? "s" : ""}` : "";
    if (!snap.size) {
      list.innerHTML = `<div style="font-size:.85rem;color:var(--muted);padding:.5rem 0">No comments yet. Be the first!</div>`;
      return;
    }
    list.innerHTML = snap.docs.map(d => {
      const c = d.data();
      const initials = (c.name || "A").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
      const time = c.createdAt?.toDate
        ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(c.createdAt.toDate())
        : "Just now";
      return `<div class="comment-item" data-id="${d.id}">
        <div class="comment-avatar">${escapeHtml(initials)}</div>
        <div class="comment-body">
          <div style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">
            <span class="comment-name">${escapeHtml(c.name || "Anonymous")}</span>
            <span class="comment-time">${time}</span>
          </div>
          <div class="comment-text">${escapeHtml(c.text || "")}</div>
        </div>
      </div>`;
    }).join("");
  });
}

// Feedback modal
const feedbackOverlay = document.getElementById("feedbackOverlay");
const feedbackBtn = document.getElementById("feedbackBtn");
const feedbackClose = document.getElementById("feedbackClose");
const feedbackCancel = document.getElementById("feedbackCancel");
const feedbackSend = document.getElementById("feedbackSend");

function openFeedback() {
  feedbackOverlay.style.display = "flex";
  document.getElementById("feedbackText").focus();
}
function closeFeedback() {
  feedbackOverlay.style.display = "none";
  document.getElementById("feedbackText").value = "";
  document.getElementById("feedbackType").value = "";
}

feedbackBtn?.addEventListener("click", openFeedback);
feedbackClose?.addEventListener("click", closeFeedback);
feedbackCancel?.addEventListener("click", closeFeedback);
feedbackOverlay?.addEventListener("click", e => { if (e.target === feedbackOverlay) closeFeedback(); });

feedbackSend?.addEventListener("click", () => {
  const type = document.getElementById("feedbackType").value;
  const text = document.getElementById("feedbackText").value.trim();
  if (!text) { document.getElementById("feedbackText").focus(); return; }
  const title = currentContentTitle || document.querySelector("#readCard h1")?.textContent || document.title;
  const pageUrl = location.href;
  const typeLabel = type ? `\nType: ${type}` : "";
  const msg = encodeURIComponent(`📝 Feedback on: "${title}"${typeLabel}\n🔗 ${pageUrl}\n\n${text}`);
  window.open(`https://wa.me/917667110195?text=${msg}`, "_blank", "noopener");
  closeFeedback();
});
