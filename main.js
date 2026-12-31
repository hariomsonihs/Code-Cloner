import { db } from "./firebase-config.js";
import {
  collection, onSnapshot, query, orderBy, limit, getDocs, where
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { escapeHtml, initRevealAnimations, initShellNavigation, iconSvg, TYPE_SINGULAR, TYPE_LABELS } from "./ui.js";
import { initNotifications } from "./notifications.js";

initShellNavigation();
initRevealAnimations();
initNotifications();

// ── Counters (optimized - single query) ──
let countersLoaded = false;
async function loadCounters() {
  if (countersLoaded) return;
  countersLoaded = true;
  const types = ['articles', 'tips', 'facts', 'projects', 'resources'];
  const ids = ['countArticles', 'countTips', 'countFacts', 'countProjects', 'countResources'];
  
  types.forEach(async (col, i) => {
    try {
      const snap = await getDocs(query(collection(db, col), limit(1)));
      const fullSnap = await getDocs(collection(db, col));
      const el = document.getElementById(ids[i]);
      if (el) el.textContent = fullSnap.size;
    } catch {}
  });
}
loadCounters();

// ── Typing animation ──
const words = ["live content updates.", "in-depth articles.", "quick dev tips.", "hands-on projects.", "tech bytes.", "curated resources."];
let wi = 0, ci = 0, deleting = false;
const typingEl = document.getElementById("typingText");
function type() {
  if (!typingEl) return;
  const word = words[wi];
  typingEl.textContent = deleting ? word.slice(0, ci--) : word.slice(0, ci++);
  if (!deleting && ci > word.length)      { deleting = true; setTimeout(type, 1400); return; }
  if (deleting && ci < 0)                 { deleting = false; wi = (wi + 1) % words.length; ci = 0; }
  setTimeout(type, deleting ? 45 : 80);
}
type();

// ── Helpers ──
function stripHtml(html) { return (html||"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim(); }
function preview(text, len=150) { const p=stripHtml(text); return p.length>len?p.slice(0,len).trimEnd()+"…":p; }
function renderState(el, text) { if(el) el.innerHTML=`<div class="state-box" style="grid-column:1/-1">${escapeHtml(text)}</div>`; }
function banner(cls, icon, imageUrl) {
  // Agar imageUrl hai aur empty string nahi hai, to image dikhaao
  if (imageUrl && imageUrl.trim()) return `<div class="card-banner card-banner-img"><img src="${escapeHtml(imageUrl)}" alt="" loading="lazy" onerror="this.parentElement.classList.remove('card-banner-img');this.remove()"/></div>`;
  // Warna gradient banner with icon dikhaao
  return `<div class="card-banner ${cls}"><span class="card-banner-icon">${icon}</span><div class="card-banner-shape"></div><div class="card-banner-shape2"></div></div>`;
}

// ── Featured Slider (cached) ──
let featuredCache = null;
let featuredLoadTime = 0;
const CACHE_TTL = 5 * 60 * 1000;

async function loadFeatured() {
  const now = Date.now();
  if (featuredCache && (now - featuredLoadTime) < CACHE_TTL) {
    renderFeatured(featuredCache);
    return;
  }

  const types = ["articles","tips","facts","projects","resources"];
  const toMillis = (v) => {
    if (!v) return 0;
    if (typeof v.toMillis === "function") return v.toMillis();
    if (typeof v.seconds === "number") return v.seconds * 1000;
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : 0;
  };
  let all = [];

  const snaps = await Promise.all(
    types.map(t =>
      getDocs(query(collection(db, t), where("featured", "==", true)))
        .then(snap => snap.docs.map(d => ({ id: d.id, type: t, data: d.data() })))
        .catch(() => [])
    )
  );
  snaps.forEach(items => all.push(...items));

  all.sort((a, b) => {
    const aTime = toMillis(a.data.featuredAt) || toMillis(a.data.createdAt);
    const bTime = toMillis(b.data.featuredAt) || toMillis(b.data.createdAt);
    return bTime - aTime;
  });

  // Show newest featured items first; older ones gracefully rotate out past capacity
  all = all.slice(0, 10);

  if (!all.length) return;
  featuredCache = all;
  featuredLoadTime = now;
  renderFeatured(all);
}

function renderFeatured(all) {
  const bannerCls = { articles:"banner-article", tips:"banner-tip", facts:"banner-fact", projects:"banner-project", resources:"banner-resource" };
  const badgeCls  = { articles:"", tips:"badge-green", facts:"badge-orange", projects:"badge-purple", resources:"badge-muted" };
  
  const section = document.getElementById("featuredSection");
  const list    = document.getElementById("featuredList");
  section.style.display = "block";
  list.innerHTML = all.map(({ id, type, data: d }) => {
    const title = d.title || d.name || "Featured";
    const desc  = preview(d.description || d.body || d.content || "", 120);
    const imgUrl = d.imageUrl || "";
    return `<a class="content-card" href="read.html?type=${type}&id=${encodeURIComponent(id)}">
      ${banner(bannerCls[type], iconSvg(type, 34), imgUrl)}
      <div class="card-top">
        <div class="badge-row">
          <span class="badge ${badgeCls[type]}">${iconSvg(type, 12)} ${TYPE_LABELS[type] || type}</span>
          ${d.category ? `<span class="badge">${escapeHtml(d.category)}</span>` : ""}
        </div>
        <h3>${escapeHtml(title)}</h3>
        <p class="card-desc">${escapeHtml(desc)}</p>
      </div>
      <div class="card-bottom"><div class="card-actions"><span class="small-btn">${iconSvg("star", 13)} Read Now →</span></div></div>
    </a>`;
  }).join("");
  initSwiper("featuredList", "dotFeatured");
}
setTimeout(() => loadFeatured(), 100);

// ── Trending (cached) ──
let trendingCache = null;
let trendingLoadTime = 0;

async function loadTrending() {
  const now = Date.now();
  if (trendingCache && (now - trendingLoadTime) < CACHE_TTL) {
    renderTrending(trendingCache);
    return;
  }

  const list = document.getElementById("trendingList");
  const types = ["articles","tips","facts","projects","resources"];
  let all = [];
  
  for (const t of types) {
    const q = query(collection(db, t), orderBy("views","desc"), limit(2));
    try {
      const snap = await getDocs(q);
      snap.docs.forEach(d => {
        const data = d.data();
        if ((data.views||0) > 0) all.push({ id:d.id, type:t, title:data.title||data.name||"Untitled", views:data.views||0, category:data.category||"" });
      });
    } catch {}
  }
  
  all.sort((a,b) => b.views - a.views);
  const top = all.slice(0, 6);
  
  if (!top.length) { 
    list.innerHTML = `<div class="state-box">No trending content yet — views will appear here.</div>`; 
    return; 
  }
  
  trendingCache = top;
  trendingLoadTime = now;
  renderTrending(top);
}

function renderTrending(top) {
  const list = document.getElementById("trendingList");
  
  list.innerHTML = top.map((item, i) => `
    <a class="trending-item" href="read.html?type=${item.type}&id=${item.id}">
      <span class="trending-rank">#${i+1}</span>
      <div class="trending-info">
        <div class="trending-title">${escapeHtml(item.title)}</div>
        <div class="trending-meta">${iconSvg(item.type, 13)} ${TYPE_LABELS[item.type] || item.type} ${item.category ? "· "+escapeHtml(item.category) : ""}</div>
      </div>
      <span class="trending-views">${iconSvg("eye", 14)} ${item.views}</span>
    </a>`).join("");
}
setTimeout(() => loadTrending(), 400);

// ── Swiper ──
function initSwiper(trackId, dotsId) {
  if (window.innerWidth > 760) return;
  const track = document.getElementById(trackId);
  const dotsEl = document.getElementById(dotsId);
  if (!track || !dotsEl) return;
  const cards = Array.from(track.children);
  if (cards.length <= 1) { dotsEl.style.display="none"; return; }
  dotsEl.innerHTML = cards.map((_,i) => `<span class="swiper-dot${i===0?" active":""}" data-idx="${i}"></span>`).join("");
  const dots = dotsEl.querySelectorAll(".swiper-dot");
  dotsEl.addEventListener("click", e => {
    const dot = e.target.closest(".swiper-dot"); if(!dot) return;
    cards[+dot.dataset.idx].scrollIntoView({behavior:"smooth",block:"nearest",inline:"start"});
    dots.forEach((d,j) => d.classList.toggle("active", j===+dot.dataset.idx));
  });
  let t;
  track.addEventListener("scroll", () => {
    clearTimeout(t); t = setTimeout(() => {
      let closest=0, minDist=Infinity;
      cards.forEach((c,i) => { const dist=Math.abs(c.offsetLeft-track.scrollLeft); if(dist<minDist){minDist=dist;closest=i;} });
      dots.forEach((d,j) => d.classList.toggle("active", j===closest));
    }, 60);
  });
}

function watchLatest(col, listId, lim, renderer, dotsId) {
  const container = document.getElementById(listId); if(!container) return;
  const q = query(collection(db, col), orderBy("createdAt","desc"), limit(lim));
  
  getDocs(q).then(snap => {
    if (snap.empty) { renderState(container, `No ${col} yet.`); return; }
    container.innerHTML = snap.docs.map(d => renderer(d.id, d.data())).join("");
    initSwiper(listId, dotsId);
  }).catch(err => renderState(container, `Unable to load ${col}: ${err.message}`));
}

watchLatest("articles","latestArticles",3,(id,d) => `
  <a class="content-card" href="read.html?type=articles&id=${encodeURIComponent(id)}">
    ${banner("banner-article", iconSvg("articles", 34), d.imageUrl)}
    <div class="card-top">
      <div class="badge-row"><span class="badge">${escapeHtml(d.category||"Article")}</span>${d.readTime?`<span class="badge badge-muted">${iconSvg("clock", 12)} ${escapeHtml(d.readTime)}</span>`:""}</div>
      <h3>${escapeHtml(d.title||"Untitled")}</h3>
      <p class="card-desc">${escapeHtml(preview(d.description||d.content||""))}</p>
    </div>
    <div class="card-bottom"><div class="card-actions"><span class="small-btn">Read more →</span></div></div>
  </a>`, "dotArticles");

watchLatest("tips","latestTips",3,(id,d) => `
  <a class="content-card" href="read.html?type=tips&id=${encodeURIComponent(id)}">
    ${banner("banner-tip", iconSvg("tips", 34), d.imageUrl)}
    <div class="card-top">
      <div class="badge-row"><span class="badge badge-green">${TYPE_SINGULAR.tips}</span>${d.category?`<span class="badge">${escapeHtml(d.category)}</span>`:""}${d.readTime?`<span class="badge badge-muted">${iconSvg("clock", 12)} ${escapeHtml(d.readTime)}</span>`:""}</div>
      <h3>${escapeHtml(d.title||TYPE_SINGULAR.tips)}</h3>
      <p class="card-desc">${escapeHtml(preview(d.description||d.body||""))}</p>
    </div>
    <div class="card-bottom"><div class="card-actions"><span class="small-btn">Read more →</span></div></div>
  </a>`, "dotTips");

watchLatest("facts","latestFacts",3,(id,d) => `
  <a class="content-card" href="read.html?type=facts&id=${encodeURIComponent(id)}">
    ${banner("banner-fact", iconSvg("facts", 34), d.imageUrl)}
    <div class="card-top">
      <div class="badge-row"><span class="badge badge-orange">${TYPE_SINGULAR.facts}</span>${d.category?`<span class="badge">${escapeHtml(d.category)}</span>`:""}</div>
      <h3>${escapeHtml(d.title||TYPE_SINGULAR.facts)}</h3>
      <p class="card-desc">${escapeHtml(preview(d.body||""))}</p>
    </div>
    <div class="card-bottom"><div class="card-actions"><span class="small-btn">Read more →</span></div></div>
  </a>`, "dotFacts");

watchLatest("projects","latestProjects",3,(id,d) => `
  <a class="content-card" href="read.html?type=projects&id=${encodeURIComponent(id)}">
    ${banner("banner-project", iconSvg("projects", 34), d.imageUrl)}
    <div class="card-top">
      <div class="badge-row">${d.level?`<span class="badge badge-purple">${escapeHtml(d.level)}</span>`:""}${d.stack?`<span class="badge">${iconSvg("tool", 12)} ${escapeHtml(d.stack)}</span>`:""}</div>
      <h3>${escapeHtml(d.name||"Untitled Project")}</h3>
      <p class="card-desc">${escapeHtml(preview(d.description||""))}</p>
    </div>
    <div class="card-bottom"><div class="card-actions"><span class="small-btn">View details →</span></div></div>
  </a>`, "dotProjects");
