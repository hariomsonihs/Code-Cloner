import { app, db } from "./firebase-config.js";
import {
  collection, onSnapshot, query, orderBy,
  updateDoc, deleteDoc, doc, setDoc, limit,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js";
import { iconSvg, TYPE_LABELS } from "./ui.js";

const VAPID_KEY = "BKC5LpRQPKwiyl3HhNyim_Jo8U5-4vyUUKRpd6EpODTNfp0uf9Fe4tWFZkGy7zBWyUVX2YqJMfDR9Sp57h0QnZk";
const NOTIF_COLLECTION = "notifications";

let currentUser = null;
let rawNotifs = [];
let visibleNotifs = [];
let lastFcmToken = null;

function isVisibleToCurrentUser(n) {
  if (!n || n.targetType !== "user") return true;
  if (!currentUser) return false;
  if (n.targetUid && currentUser.uid && n.targetUid === currentUser.uid) return true;
  if (n.targetEmail && currentUser.email && n.targetEmail.toLowerCase() === currentUser.email.toLowerCase()) return true;
  return false;
}

function isSafeHref(raw) {
  const s = String(raw || "").trim();
  if (!s) return false;
  if (/^https?:\/\//i.test(s)) return true;
  if (/^[a-zA-Z0-9_./-]+\.html(\?.*)?(#.*)?$/i.test(s)) return true;
  return false;
}

function escHtml(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatNotifTime(ts) {
  if (!ts) return "Just now";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(d);
}

// ── Bell button inject karo topbar mein ──────────────────────────────────────
function injectBell() {
  const topbar = document.querySelector(".topbar");
  if (!topbar || document.getElementById("notifBell")) return;

  const bellWrap = document.createElement("div");
  bellWrap.className = "notif-wrap";
  bellWrap.innerHTML = `
    <button class="icon-btn notif-bell" id="notifBell" aria-label="Notifications" title="Notifications">
      <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      <span class="notif-badge" id="notifBadge" style="display:none">0</span>
    </button>
    <div class="notif-panel" id="notifPanel" aria-label="Notification panel">
      <div class="notif-panel-head">
        <span>${iconSvg("bell", 15)} Notifications</span>
        <div style="display:flex;gap:.4rem">
          <button class="small-btn" id="markAllReadBtn" title="Mark all as read">✓ All Read</button>
          <button class="icon-btn" id="closeNotifPanel" aria-label="Close" style="width:30px;height:30px">
            <svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>
      <div class="notif-list" id="notifList">
        <div class="notif-empty">No notifications yet</div>
      </div>
    </div>
  `;

  const menuBtn = topbar.querySelector(".menu-btn");
  if (menuBtn) topbar.insertBefore(bellWrap, menuBtn);
  else topbar.appendChild(bellWrap);

  const panel = bellWrap.querySelector("#notifPanel");
  document.body.appendChild(panel);

  document.getElementById("notifBell").addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("notifPanel").classList.toggle("open");
  });
  document.getElementById("closeNotifPanel").addEventListener("click", () => {
    document.getElementById("notifPanel").classList.remove("open");
  });
  document.addEventListener("click", (e) => {
    const p = document.getElementById("notifPanel");
    const bell = document.getElementById("notifBell");
    if (p && !p.contains(e.target) && !bell.contains(e.target)) {
      p.classList.remove("open");
    }
  });

  document.getElementById("markAllReadBtn").addEventListener("click", markAllRead);
}

// ── Notification Detail Reader Modal ─────────────────────────────────────────
function ensureDetailModal() {
  let overlay = document.getElementById("notifDetailOverlay");
  if (overlay) return overlay;

  overlay = document.createElement("div");
  overlay.id = "notifDetailOverlay";
  overlay.className = "notif-detail-overlay";
  overlay.innerHTML = `
    <div class="notif-detail-card" role="dialog" aria-modal="true" aria-labelledby="ndTitle">
      <button class="notif-detail-close" id="ndCloseBtn" aria-label="Close">&times;</button>
      <div id="ndContent"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeNotifDetail();
  });
  overlay.querySelector("#ndCloseBtn").addEventListener("click", closeNotifDetail);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeNotifDetail();
  });
  return overlay;
}

function openNotifDetail(n) {
  const overlay = ensureDetailModal();
  const content = overlay.querySelector("#ndContent");
  const isPersonal = n.targetType === "user";
  const prio = String(n.priority || "normal").toLowerCase();
  const prioHtml = prio === "urgent"
    ? `<span class="notif-pill urgent">Urgent</span>`
    : prio === "high"
      ? `<span class="notif-pill important">Important</span>`
      : "";
  const personalHtml = isPersonal ? `<span class="notif-pill personal">For You</span>` : "";
  const imgHtml = n.imageUrl && /^https?:\/\//i.test(n.imageUrl)
    ? `<img src="${escHtml(n.imageUrl)}" alt="" class="nd-hero" loading="lazy" />`
    : "";
  const safeLink = isSafeHref(n.url) ? n.url : "";
  const ctaHtml = safeLink
    ? `<a class="nd-cta" href="${escHtml(safeLink)}" ${/^https?:\/\//i.test(safeLink) ? 'target="_blank" rel="noopener"' : ""}>${escHtml(n.linkLabel || "Open Link")} →</a>`
    : "";

  content.innerHTML = `
    ${imgHtml}
    <div class="nd-badges">
      <span class="notif-pill cat">${escHtml(n.category || n.type || "Announcement")}</span>
      ${personalHtml}
      ${prioHtml}
    </div>
    <div class="nd-title-row">
      <span class="nd-emoji">${escHtml(n.icon || "📢")}</span>
      <h3 id="ndTitle">${escHtml(n.title || "Notification")}</h3>
    </div>
    <div class="nd-meta">${escHtml(formatNotifTime(n.createdAt))}${n.senderName ? ` • ${escHtml(n.senderName)}` : ""}</div>
    ${n.message ? `<div class="nd-message">${escHtml(n.message)}</div>` : ""}
    <div class="nd-actions">
      ${ctaHtml}
      <button type="button" class="nd-secondary" id="ndDoneBtn">Close</button>
    </div>
  `;
  content.querySelector("#ndDoneBtn")?.addEventListener("click", closeNotifDetail);
  overlay.classList.add("open");
}

function closeNotifDetail() {
  document.getElementById("notifDetailOverlay")?.classList.remove("open");
}

// ── Auth + Firestore listeners ───────────────────────────────────────────────
function listenAuth() {
  try {
    const auth = getAuth(app);
    onAuthStateChanged(auth, (user) => {
      currentUser = user || null;
      refreshVisible();
      if (lastFcmToken) syncFcmTokenOwner(lastFcmToken);
    });
  } catch (e) {
    console.warn("Auth listener skipped in notifications:", e.message);
  }
}

function listenNotifications() {
  const q = query(collection(db, NOTIF_COLLECTION), orderBy("createdAt", "desc"), limit(50));
  onSnapshot(q, (snap) => {
    rawNotifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    refreshVisible();
  }, (err) => {
    console.warn("Notifications listener:", err.message);
  });
}

function refreshVisible() {
  visibleNotifs = rawNotifs.filter(isVisibleToCurrentUser);
  renderNotifList(visibleNotifs);
  updateBadge(visibleNotifs.filter((n) => !n.read).length);
}

function renderNotifList(notifs) {
  const list = document.getElementById("notifList");
  if (!list) return;
  if (!notifs.length) {
    list.innerHTML = `<div class="notif-empty">No notifications yet</div>`;
    return;
  }

  list.innerHTML = notifs.map((n) => {
    const catKey = n.category?.toLowerCase();
    const isCustom = Boolean(n.isCustom || n.type === "custom");
    const iconHtml = n.icon
      ? `<span class="notif-emoji">${escHtml(n.icon)}</span>`
      : iconSvg(catKey || "bell", 18);
    const catLabel = TYPE_LABELS[catKey] || n.category || "Update";
    const time = formatNotifTime(n.createdAt);
    const isPersonal = n.targetType === "user";
    const prio = String(n.priority || "normal").toLowerCase();
    const pills = [
      isPersonal ? `<span class="notif-pill personal">For You</span>` : "",
      prio === "urgent" ? `<span class="notif-pill urgent">Urgent</span>` : (prio === "high" ? `<span class="notif-pill important">Important</span>` : ""),
    ].join("");
    const msgPreview = n.message ? `<div class="notif-msg-preview">${escHtml(n.message)}</div>` : "";
    const thumbHtml = n.imageUrl && /^https?:\/\//i.test(n.imageUrl)
      ? `<img src="${escHtml(n.imageUrl)}" class="notif-thumb" alt="" loading="lazy" />`
      : "";

    return `
      <div class="notif-item${n.read ? " read" : ""}${isCustom ? " custom" : ""}" data-id="${escHtml(n.id)}">
        <div class="notif-icon">${iconHtml}</div>
        <div class="notif-body" data-open-id="${escHtml(n.id)}">
          <div class="notif-cat-row">
            <span class="notif-category">${escHtml(catLabel)}</span>
            ${pills}
          </div>
          <div class="notif-title">${escHtml(n.title || "New content added")}</div>
          ${msgPreview}
          <div class="notif-time">${escHtml(time)}${(n.message || isCustom) ? " • Tap to read" : ""}</div>
        </div>
        ${thumbHtml}
        <div class="notif-actions">
          ${!n.read ? `<button class="notif-action-btn" title="Mark as read" data-read-id="${escHtml(n.id)}">${iconSvg("check", 13)}</button>` : ""}
          <button class="notif-action-btn danger" title="Delete" data-del-id="${escHtml(n.id)}">${iconSvg("trash", 13)}</button>
        </div>
      </div>`;
  }).join("");

  list.querySelectorAll("[data-open-id]").forEach((el) => {
    el.addEventListener("click", () => handleOpenNotif(el.dataset.openId));
  });
  list.querySelectorAll("[data-read-id]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      markRead(el.dataset.readId);
    });
  });
  list.querySelectorAll("[data-del-id]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteNotif(el.dataset.delId);
    });
  });
}

function updateBadge(count) {
  const badge = document.getElementById("notifBadge");
  if (!badge) return;
  badge.textContent = count > 9 ? "9+" : count;
  badge.style.display = count > 0 ? "flex" : "none";
}

async function handleOpenNotif(id) {
  const n = visibleNotifs.find((item) => item.id === id);
  if (!n) return;
  if (!n.read) {
    try { await updateDoc(doc(db, NOTIF_COLLECTION, id), { read: true }); } catch { /* ignore */ }
  }
  document.getElementById("notifPanel")?.classList.remove("open");

  if (n.message || n.isCustom) {
    openNotifDetail(n);
  } else if (isSafeHref(n.url)) {
    window.location.href = n.url;
  }
}

async function markRead(id) {
  try { await updateDoc(doc(db, NOTIF_COLLECTION, id), { read: true }); } catch { /* ignore */ }
}

async function deleteNotif(id) {
  try { await deleteDoc(doc(db, NOTIF_COLLECTION, id)); } catch { /* ignore */ }
}

async function markAllRead() {
  const unread = visibleNotifs.filter((n) => !n.read);
  await Promise.all(unread.map((n) => updateDoc(doc(db, NOTIF_COLLECTION, n.id), { read: true }).catch(() => {})));
}

// ── FCM Push Subscription ────────────────────────────────────────────────────
async function syncFcmTokenOwner(token) {
  if (!token) return;
  try {
    await setDoc(doc(db, "fcm_tokens", token), {
      token,
      uid: currentUser?.uid || "",
      email: currentUser?.email || "",
      updatedAt: new Date().toISOString(),
    }, { merge: true });
  } catch (e) {
    console.warn("FCM token sync skipped:", e.message);
  }
}

async function subscribePush() {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
  if (Notification.permission === "denied") return;

  try {
    const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const messaging = getMessaging(app);

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;

    const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (token) {
      lastFcmToken = token;
      localStorage.setItem("fcm_token", token);
      await syncFcmTokenOwner(token);
    }

    onMessage(messaging, (payload) => {
      const { title, body } = payload.notification || {};
      const data = payload.data || {};
      showInAppToast(title, body, data);
    });
  } catch (e) {
    console.warn("FCM setup:", e.message);
  }
}

// ── In-app toast for foreground notifications ─────────────────────────────────
function showInAppToast(title, body, data) {
  const toast = document.createElement("div");
  toast.className = "push-toast";
  const emoji = data.icon ? escHtml(data.icon) : iconSvg("bell", 18);
  toast.innerHTML = `
    <div class="push-toast-icon">${emoji}</div>
    <div class="push-toast-text">
      <strong>${escHtml(title || "Code Cloner")}</strong>
      <span>${escHtml(body || "")}</span>
    </div>
    <button class="push-toast-close" aria-label="Close">✕</button>
  `;
  if (data.url || data.message || data.isCustom === "true") toast.style.cursor = "pointer";
  toast.querySelector(".push-toast-close").addEventListener("click", (e) => {
    e.stopPropagation();
    toast.remove();
  });
  toast.addEventListener("click", () => {
    if (data.isCustom === "true" && data.message) {
      openNotifDetail({
        title: title || "Notification",
        message: data.message,
        category: data.category || "Announcement",
        icon: data.icon || "📢",
        imageUrl: data.imageUrl || "",
        url: data.url || "",
        linkLabel: data.linkLabel || "Open Link",
        priority: data.priority || "normal",
        isCustom: true,
      });
    } else if (isSafeHref(data.url)) {
      window.location.href = data.url;
    }
    toast.remove();
  });
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 6000);
}

// ── Init ─────────────────────────────────────────────────────────────────────
export function initNotifications() {
  injectBell();
  listenAuth();
  listenNotifications();
  subscribePush();
}

// ── Admin helper: naya content add hone par notification save karo ────────────
export async function saveNotification({ title, category, type, docId }) {
  try {
    await fetch("https://code-cloner.vercel.app/api/send-notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, category, type, docId }),
    });
  } catch (e) {
    console.warn("Notification send failed:", e.message);
  }
}
