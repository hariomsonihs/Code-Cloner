import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, addDoc, getDocs, getDoc, deleteDoc, doc,
  query, orderBy, limit, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { initMediaPicker, openMediaPicker } from "./media-picker.js";

const cfg = window.__env || {};
const app = initializeApp(cfg);
const db = getFirestore(app);
const auth = getAuth(app);
initMediaPicker(app);

const SEND_API_URL = "https://code-cloner.vercel.app/api/send-notification";
const NOTIF_COLLECTION = "notifications";

// ── Shell bindings ───────────────────────────────────────────────────────────
const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("sidebarOverlay");
document.getElementById("hamburger")?.addEventListener("click", () => {
  sidebar.classList.toggle("open");
  overlay.classList.toggle("show");
});
overlay?.addEventListener("click", () => {
  sidebar.classList.remove("open");
  overlay.classList.remove("show");
});
document.getElementById("logoutBtn")?.addEventListener("click", () => {
  signOut(auth).then(() => { window.location.href = "index.html"; });
});

// ── Helpers ──────────────────────────────────────────────────────────────────
function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtDateTime(ts) {
  if (!ts) return "Just now";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

function toast(msg, type = "success") {
  let wrap = document.getElementById("tw");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "tw";
    wrap.className = "toast-wrap";
    document.body.appendChild(wrap);
  }
  const icon = type === "success"
    ? `<svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>`
    : `<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.innerHTML = `${icon}${esc(msg)}`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function isSafeUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  if (/^(https?:\/\/|\/|[a-zA-Z0-9_-]+\.html)/i.test(s)) return true;
  return false;
}

function resolvePreviewUrl(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return `https://code-cloner.vercel.app/${s.replace(/^\/+/, "")}`;
}

// ── State ────────────────────────────────────────────────────────────────────
let allUsers = [];
let allNotifs = [];
let selectedUser = null;
let selectedPriority = "normal";
let activeFilter = "all";
let currentModalNotif = null;
let historyUnsub = null;

// ── Elements ─────────────────────────────────────────────────────────────────
const notifForm = document.getElementById("notifForm");
const sendBtn = document.getElementById("sendBtn");
const sendStatus = document.getElementById("sendStatus");
const audAllLabel = document.getElementById("audAllLabel");
const audUserLabel = document.getElementById("audUserLabel");
const userPickerBox = document.getElementById("userPickerBox");
const userSearchInput = document.getElementById("userSearchInput");
const userDropdown = document.getElementById("userDropdown");
const selectedUserChip = document.getElementById("selectedUserChip");
const selAvatar = document.getElementById("selAvatar");
const selName = document.getElementById("selName");
const selMeta = document.getElementById("selMeta");
const clearUserBtn = document.getElementById("clearUserBtn");
const targetUidInput = document.getElementById("targetUidInput");
const targetEmailInput = document.getElementById("targetEmailInput");
const notifTitle = document.getElementById("notifTitle");
const titleCount = document.getElementById("titleCount");
const notifCategory = document.getElementById("notifCategory");
const notifIcon = document.getElementById("notifIcon");
const notifMessage = document.getElementById("notifMessage");
const msgCount = document.getElementById("msgCount");
const notifImageUrl = document.getElementById("notifImageUrl");
const imgPreviewBanner = document.getElementById("imgPreviewBanner");
const imgPreviewEl = document.getElementById("imgPreviewEl");
const clearImgBtn = document.getElementById("clearImgBtn");
const notifUrl = document.getElementById("notifUrl");
const notifLinkLabel = document.getElementById("notifLinkLabel");
const notifSender = document.getElementById("notifSender");
const historyBody = document.getElementById("historyBody");
const historyCount = document.getElementById("historyCount");
const histSearch = document.getElementById("histSearch");
const detailModal = document.getElementById("detailModal");
const dmTitle = document.getElementById("dmTitle");
const dmBody = document.getElementById("dmBody");

// ── Auth + Admin check ───────────────────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (!snap.exists() || snap.data().isAdmin !== true) {
      toast("Access denied: admin privileges required.", "error");
      await signOut(auth);
      window.location.href = "index.html";
      return;
    }
  } catch (err) {
    console.error("Admin check failed:", err);
  }

  document.getElementById("userEmail").textContent = user.email || "";
  document.getElementById("userAvatar").textContent = String(user.email || "A")[0].toUpperCase();
  document.body.classList.add("ready");

  await loadUsers();
  applyQueryParams();
  listenHistory();
  updatePreview();
});

// ── Audience toggle ──────────────────────────────────────────────────────────
function getTargetType() {
  return document.querySelector('input[name="targetType"]:checked')?.value || "all";
}

function setTargetType(type) {
  const radio = document.querySelector(`input[name="targetType"][value="${type}"]`);
  if (radio) radio.checked = true;
  audAllLabel.classList.toggle("active", type === "all");
  audUserLabel.classList.toggle("active", type === "user");
  userPickerBox.classList.toggle("show", type === "user");
  updatePreview();
}

document.querySelectorAll('input[name="targetType"]').forEach((r) => {
  r.addEventListener("change", () => setTargetType(r.value));
});

// ── Users picker ─────────────────────────────────────────────────────────────
async function loadUsers() {
  try {
    const snap = await getDocs(collection(db, "users"));
    allUsers = snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .sort((a, b) => String(a.name || a.email || "").localeCompare(String(b.name || b.email || "")));
  } catch (err) {
    console.error("Failed to load users:", err);
    toast("Could not load users list.", "error");
  }
}

function renderUserDropdown(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const matches = allUsers.filter((u) =>
    `${u.name || ""} ${u.email || ""} ${u.uid || ""}`.toLowerCase().includes(q)
  ).slice(0, 30);

  if (!matches.length) {
    userDropdown.innerHTML = `<div style="padding:.7rem;font-size:.8rem;color:var(--muted);text-align:center">No matching users found</div>`;
    userDropdown.classList.add("show");
    return;
  }

  userDropdown.innerHTML = matches.map((u) => {
    const label = u.name || u.email || "User";
    const initial = String(label)[0].toUpperCase();
    return `
      <div class="user-opt" data-uid="${esc(u.uid)}">
        <div class="sel-avatar" style="width:28px;height:28px;font-size:.74rem">${esc(initial)}</div>
        <div style="min-width:0;flex:1">
          <strong>${esc(label)}${u.isAdmin ? ' <span class="badge badge-green" style="font-size:.64rem">Admin</span>' : ""}</strong>
          <small>${esc(u.email || u.uid)}</small>
        </div>
      </div>
    `;
  }).join("");
  userDropdown.classList.add("show");

  userDropdown.querySelectorAll(".user-opt").forEach((el) => {
    el.addEventListener("click", () => {
      const uid = el.dataset.uid;
      const u = allUsers.find((item) => item.uid === uid);
      if (u) selectUser(u);
      userDropdown.classList.remove("show");
      userSearchInput.value = "";
    });
  });
}

function selectUser(u) {
  selectedUser = u;
  const label = u.name || u.email || "Selected User";
  selAvatar.textContent = String(label)[0].toUpperCase();
  selName.textContent = label;
  selMeta.textContent = `${u.email || "No email"} • ${u.uid}`;
  selectedUserChip.classList.add("show");
  targetUidInput.value = u.uid || "";
  targetEmailInput.value = u.email || "";
  updatePreview();
}

function clearSelectedUser() {
  selectedUser = null;
  selectedUserChip.classList.remove("show");
  targetUidInput.value = "";
  targetEmailInput.value = "";
  updatePreview();
}

userSearchInput.addEventListener("focus", () => renderUserDropdown(userSearchInput.value));
userSearchInput.addEventListener("input", () => renderUserDropdown(userSearchInput.value));
document.addEventListener("click", (e) => {
  if (!userPickerBox.contains(e.target)) userDropdown.classList.remove("show");
});
clearUserBtn.addEventListener("click", clearSelectedUser);
targetUidInput.addEventListener("input", updatePreview);
targetEmailInput.addEventListener("input", updatePreview);

function applyQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const uid = params.get("uid")?.trim();
  const email = params.get("email")?.trim();
  const name = params.get("name")?.trim();
  if (!uid && !email) return;

  setTargetType("user");
  const found = allUsers.find((u) => (uid && u.uid === uid) || (email && u.email?.toLowerCase() === email.toLowerCase()));
  if (found) {
    selectUser(found);
  } else {
    selectUser({ uid: uid || "", email: email || "", name: name || email || uid });
  }
  notifCategory.value = "Personal";
  notifIcon.value = "💬";
  syncEmojiChips("💬");
  notifTitle.focus();
}

// ── Emoji, Priority, Link presets, Media Picker ──────────────────────────────
function syncEmojiChips(val) {
  document.querySelectorAll("#emojiPresets .emoji-chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.emoji === val);
  });
}

document.querySelectorAll("#emojiPresets .emoji-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    notifIcon.value = btn.dataset.emoji;
    syncEmojiChips(btn.dataset.emoji);
    updatePreview();
  });
});

notifIcon.addEventListener("input", () => {
  syncEmojiChips(notifIcon.value.trim());
  updatePreview();
});

function setPriority(prio) {
  selectedPriority = prio || "normal";
  document.querySelectorAll(".prio-pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.prio === selectedPriority);
  });
  updatePreview();
}

document.querySelectorAll(".prio-pill").forEach((btn) => {
  btn.addEventListener("click", () => setPriority(btn.dataset.prio));
});

document.querySelectorAll("#linkPresets .link-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    notifUrl.value = btn.dataset.url || "";
    if (!notifLinkLabel.value.trim() && btn.dataset.label) {
      notifLinkLabel.value = btn.dataset.label;
    }
    updatePreview();
  });
});

document.querySelectorAll("#quickTemplates .link-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    notifTitle.value = btn.dataset.title || "";
    notifMessage.value = btn.dataset.msg || "";
    if (btn.dataset.cat) notifCategory.value = btn.dataset.cat;
    if (btn.dataset.icon) {
      notifIcon.value = btn.dataset.icon;
      syncEmojiChips(btn.dataset.icon);
    }
    if (btn.dataset.prio) setPriority(btn.dataset.prio);
    notifUrl.value = btn.dataset.url || "";
    notifLinkLabel.value = btn.dataset.label || "";
    updatePreview();
  });
});

document.getElementById("pickImageBtn").addEventListener("click", () => {
  openMediaPicker((url) => {
    if (!url) return;
    notifImageUrl.value = url;
    updatePreview();
  }, { initialTab: "library" });
});

clearImgBtn.addEventListener("click", () => {
  notifImageUrl.value = "";
  updatePreview();
});

// ── Live Preview ─────────────────────────────────────────────────────────────
function updatePreview() {
  const title = notifTitle.value.trim();
  const icon = notifIcon.value.trim();
  const msg = notifMessage.value.trim();
  const cat = notifCategory.value || "Announcement";
  const img = notifImageUrl.value.trim();
  const url = notifUrl.value.trim();
  const label = notifLinkLabel.value.trim() || "Open Link";
  const targetType = getTargetType();

  titleCount.textContent = `${notifTitle.value.length}/120`;
  msgCount.textContent = `${notifMessage.value.length}/3000`;

  // Audience badge
  const pvAud = document.getElementById("pvAudienceBadge");
  if (targetType === "user") {
    const who = selectedUser?.name || targetEmailInput.value.trim() || targetUidInput.value.trim() || "1 User";
    pvAud.textContent = `👤 ${who.slice(0, 18)}`;
    pvAud.className = "badge badge-pink";
  } else {
    pvAud.textContent = "📢 All Users";
    pvAud.className = "badge badge-blue";
  }

  // Image banner in composer
  if (img && /^https?:\/\//i.test(img)) {
    imgPreviewEl.src = img;
    imgPreviewBanner.classList.add("show");
  } else {
    imgPreviewBanner.classList.remove("show");
    imgPreviewEl.removeAttribute("src");
  }

  // Android shade preview
  document.getElementById("pvShadeCat").textContent = cat;
  const displayTitle = title || "Your notification title";
  document.getElementById("pvShadeTitle").textContent = icon ? `${icon} ${displayTitle}` : displayTitle;
  document.getElementById("pvShadeBody").textContent = msg || "Write a message to see how it appears in the status bar notification shade.";

  const pvShadeImg = document.getElementById("pvShadeImg");
  if (img && /^https?:\/\//i.test(img)) {
    pvShadeImg.src = img;
    pvShadeImg.classList.add("show");
  } else {
    pvShadeImg.classList.remove("show");
    pvShadeImg.removeAttribute("src");
  }

  const pvShadeAction = document.getElementById("pvShadeAction");
  if (url) {
    pvShadeAction.textContent = label;
    pvShadeAction.classList.add("show");
  } else {
    pvShadeAction.classList.remove("show");
  }

  // In-app card preview
  document.getElementById("pvInAppIcon").textContent = icon || "🔔";
  document.getElementById("pvInAppCat").textContent = cat;
  document.getElementById("pvInAppPersonal").style.display = targetType === "user" ? "inline-flex" : "none";
  document.getElementById("pvInAppTitle").textContent = displayTitle;
  document.getElementById("pvInAppMsg").textContent = msg || "Message preview shows here — tap inside the app to read the complete notification.";

  const pvPrio = document.getElementById("pvPrioBadge");
  if (selectedPriority === "urgent") {
    pvPrio.textContent = "🚨 Urgent";
    pvPrio.className = "badge badge-red";
    pvPrio.style.display = "inline-flex";
  } else if (selectedPriority === "high") {
    pvPrio.textContent = "Important";
    pvPrio.className = "badge badge-orange";
    pvPrio.style.display = "inline-flex";
  } else {
    pvPrio.style.display = "none";
  }

  const pvThumb = document.getElementById("pvInAppThumb");
  if (img && /^https?:\/\//i.test(img)) {
    pvThumb.src = img;
    pvThumb.classList.add("show");
  } else {
    pvThumb.classList.remove("show");
    pvThumb.removeAttribute("src");
  }
}

[notifTitle, notifCategory, notifMessage, notifImageUrl, notifUrl, notifLinkLabel, notifSender]
  .forEach((el) => el.addEventListener("input", updatePreview));
notifCategory.addEventListener("change", updatePreview);

// Reset composer
function resetForm() {
  notifForm.reset();
  notifIcon.value = "📢";
  notifSender.value = "Code Cloner Team";
  syncEmojiChips("📢");
  setPriority("normal");
  setTargetType("all");
  clearSelectedUser();
  sendStatus.textContent = "";
  updatePreview();
}
document.getElementById("resetFormBtn").addEventListener("click", resetForm);

// ── Submit / Send Notification ───────────────────────────────────────────────
notifForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const targetType = getTargetType();
  const title = notifTitle.value.trim();
  const message = notifMessage.value.trim();
  const category = notifCategory.value.trim() || "Announcement";
  const icon = notifIcon.value.trim() || "📢";
  const imageUrl = notifImageUrl.value.trim();
  const url = notifUrl.value.trim();
  const linkLabel = notifLinkLabel.value.trim() || (url ? "Open Link" : "");
  const senderName = notifSender.value.trim() || "Code Cloner Team";
  const targetUid = targetType === "user" ? targetUidInput.value.trim() : "";
  const targetEmail = targetType === "user" ? targetEmailInput.value.trim() : "";
  const targetName = targetType === "user" ? (selectedUser?.name || targetEmail || targetUid) : "";

  if (!title) {
    toast("Notification title is required.", "error");
    notifTitle.focus();
    return;
  }
  if (targetType === "user" && !targetUid && !targetEmail) {
    toast("Select a user or enter a User UID / Email.", "error");
    userSearchInput.focus();
    return;
  }
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    toast("Image URL must start with http:// or https://", "error");
    notifImageUrl.focus();
    return;
  }
  if (url && !isSafeUrl(url)) {
    toast("Enter a valid http(s) URL or site page like read.html?...", "error");
    notifUrl.focus();
    return;
  }

  const confirmMsg = targetType === "all"
    ? `Send "${title}" to ALL users?`
    : `Send "${title}" to ${targetName || targetEmail || targetUid}?`;
  if (!confirm(confirmMsg)) return;

  sendBtn.disabled = true;
  sendBtn.textContent = "Sending...";
  sendStatus.textContent = "Saving notification to Firestore...";

  const payload = {
    title,
    message,
    category,
    type: "custom",
    icon,
    imageUrl,
    url,
    linkLabel,
    targetType,
    targetUid,
    targetEmail,
    targetName,
    priority: selectedPriority,
    isCustom: true,
    senderName,
    read: false,
    createdAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, NOTIF_COLLECTION), payload);
    sendStatus.textContent = "Saved! Triggering web push...";

    // Best-effort FCM push for web subscribers (mode: "fcm_only" avoids duplicate Firestore doc)
    let fcmNote = "";
    try {
      const resp = await fetch(SEND_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "fcm_only",
          notifId: docRef.id,
          title,
          message,
          category,
          type: "custom",
          icon,
          imageUrl,
          url,
          linkLabel,
          targetType,
          targetUid,
          targetEmail,
          priority: selectedPriority,
          isCustom: true,
          senderName,
        }),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (typeof json.sent === "number" && json.sent > 0) {
          fcmNote = ` (+${json.sent} web push)`;
        }
      }
    } catch (fcmErr) {
      console.warn("Optional web push skipped:", fcmErr.message);
    }

    toast(`Notification sent successfully${fcmNote}!`, "success");
    resetForm();
    sendStatus.textContent = `Sent at ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}${fcmNote}`;
  } catch (err) {
    console.error("Failed to send notification:", err);
    toast(`Failed to send: ${err.message}`, "error");
    sendStatus.textContent = "Failed to send. Check console/rules.";
  } finally {
    sendBtn.disabled = false;
    sendBtn.innerHTML = `<svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>Send Notification`;
  }
});

// ── History listener & rendering ─────────────────────────────────────────────
function listenHistory() {
  if (typeof historyUnsub === "function") historyUnsub();
  const q = query(collection(db, NOTIF_COLLECTION), orderBy("createdAt", "desc"), limit(100));
  historyUnsub = onSnapshot(q, (snap) => {
    allNotifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateStats();
    renderHistory();
  }, (err) => {
    console.error("History listener error:", err);
    historyBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--red);padding:1.5rem">Failed to load notifications: ${esc(err.message)}</td></tr>`;
  });
}

function updateStats() {
  const total = allNotifs.length;
  const custom = allNotifs.filter((n) => n.isCustom || n.type === "custom").length;
  const individual = allNotifs.filter((n) => n.targetType === "user").length;
  const broadcast = total - individual;

  document.getElementById("statTotal").textContent = total;
  document.getElementById("statCustom").textContent = custom;
  document.getElementById("statBroadcast").textContent = broadcast;
  document.getElementById("statIndividual").textContent = individual;
}

function getFilteredNotifs() {
  const q = histSearch.value.trim().toLowerCase();
  return allNotifs.filter((n) => {
    const isCustom = Boolean(n.isCustom || n.type === "custom");
    const isIndividual = n.targetType === "user";
    if (activeFilter === "custom" && !isCustom) return false;
    if (activeFilter === "broadcast" && isIndividual) return false;
    if (activeFilter === "individual" && !isIndividual) return false;
    if (activeFilter === "auto" && isCustom) return false;

    if (q) {
      const hay = `${n.title || ""} ${n.message || ""} ${n.category || ""} ${n.targetEmail || ""} ${n.targetName || ""} ${n.targetUid || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderHistory() {
  const rows = getFilteredNotifs();
  historyCount.textContent = rows.length;

  if (!rows.length) {
    historyBody.innerHTML = `<tr><td colspan="5"><div class="empty-state"><p>No notifications match this filter.</p></div></td></tr>`;
    return;
  }

  historyBody.innerHTML = rows.map((n) => {
    const isIndividual = n.targetType === "user";
    const isCustom = Boolean(n.isCustom || n.type === "custom");
    const thumbHtml = n.imageUrl
      ? `<img src="${esc(n.imageUrl)}" alt="" onerror="this.remove()" />`
      : esc(n.icon || (isCustom ? "📢" : "🔔"));

    const targetBadge = isIndividual
      ? `<span class="badge badge-pink">👤 ${esc(n.targetName || n.targetEmail || String(n.targetUid || "").slice(0, 8) || "User")}</span>`
      : `<span class="badge badge-green">All Users</span>`;

    const prioBadge = n.priority === "urgent"
      ? `<span class="badge badge-red" style="margin-left:4px;font-size:.66rem">Urgent</span>`
      : n.priority === "high"
        ? `<span class="badge badge-orange" style="margin-left:4px;font-size:.66rem">Important</span>`
        : "";

    const msgSnippet = n.message
      ? `<div class="hist-msg-snippet">${esc(n.message)}</div>`
      : (n.url ? `<div class="hist-msg-snippet">🔗 ${esc(n.url)}</div>` : "");

    return `
      <tr>
        <td>
          <div class="hist-title-cell">
            <div class="hist-thumb">${thumbHtml}</div>
            <div style="min-width:0">
              <div class="td-title">${esc(n.title || "Untitled")}${prioBadge}</div>
              ${msgSnippet}
            </div>
          </div>
        </td>
        <td>${targetBadge}</td>
        <td>
          <span class="badge ${isCustom ? "badge-purple" : "badge-blue"}">${esc(n.category || n.type || "Update")}</span>
        </td>
        <td class="td-muted" style="white-space:nowrap">${fmtDateTime(n.createdAt)}</td>
        <td>
          <div class="td-actions">
            <button type="button" class="btn btn-soft btn-sm" data-action="view" data-id="${esc(n.id)}">View</button>
            <button type="button" class="btn btn-soft btn-sm" data-action="reuse" data-id="${esc(n.id)}">Reuse</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${esc(n.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  historyBody.querySelectorAll("button[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const n = allNotifs.find((item) => item.id === id);
      if (!n) return;
      const action = btn.dataset.action;
      if (action === "view") openDetailModal(n);
      if (action === "reuse") reuseNotification(n);
      if (action === "delete") deleteNotification(n);
    });
  });
}

document.querySelectorAll(".hist-filter").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeFilter = btn.dataset.filter;
    document.querySelectorAll(".hist-filter").forEach((b) => {
      const active = b === btn;
      b.classList.toggle("active", active);
      b.classList.toggle("btn-primary", active);
      b.classList.toggle("btn-soft", !active);
    });
    renderHistory();
  });
});
histSearch.addEventListener("input", renderHistory);

// ── Detail Modal, Reuse, Delete ──────────────────────────────────────────────
function openDetailModal(n) {
  currentModalNotif = n;
  dmTitle.textContent = `${n.icon || "🔔"} ${n.title || "Notification"}`;
  const isIndividual = n.targetType === "user";
  const linkHref = n.url ? resolvePreviewUrl(n.url) : "";

  dmBody.innerHTML = `
    ${n.imageUrl ? `<img src="${esc(n.imageUrl)}" alt="" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px;margin-bottom:.9rem;border:1px solid var(--line)" />` : ""}
    <div style="display:flex;gap:.45rem;flex-wrap:wrap;margin-bottom:.8rem">
      <span class="badge badge-blue">${esc(n.category || n.type || "Update")}</span>
      <span class="badge ${isIndividual ? "badge-pink" : "badge-green"}">${isIndividual ? `User: ${esc(n.targetName || n.targetEmail || n.targetUid)}` : "All Users"}</span>
      ${n.priority && n.priority !== "normal" ? `<span class="badge ${n.priority === "urgent" ? "badge-red" : "badge-orange"}">${esc(n.priority.toUpperCase())}</span>` : ""}
      <span class="badge badge-gray">${fmtDateTime(n.createdAt)}</span>
    </div>
    ${n.message
      ? `<div style="white-space:pre-wrap;line-height:1.6;font-size:.92rem;padding:.85rem 1rem;border-radius:12px;background:var(--surface2);border:1px solid var(--line);margin-bottom:.85rem">${esc(n.message)}</div>`
      : `<p style="color:var(--muted);font-size:.86rem;margin-bottom:.85rem">No extended message body (auto/compact notification).</p>`}
    ${linkHref ? `<p style="font-size:.82rem;word-break:break-all;margin:0 0 .4rem"><strong>Action Link:</strong> <a href="${esc(linkHref)}" target="_blank" rel="noopener" style="color:var(--brand)">${esc(n.url)}</a>${n.linkLabel ? ` <span class="badge badge-gray">${esc(n.linkLabel)}</span>` : ""}</p>` : ""}
    ${n.senderName ? `<p style="font-size:.8rem;color:var(--muted);margin:.3rem 0 0">Sent by: ${esc(n.senderName)}</p>` : ""}
  `;
  detailModal.classList.add("open");
}

function closeDetailModal() {
  detailModal.classList.remove("open");
  currentModalNotif = null;
}

document.getElementById("closeDetailModal").addEventListener("click", closeDetailModal);
document.getElementById("dmCloseBtn").addEventListener("click", closeDetailModal);
detailModal.addEventListener("click", (e) => {
  if (e.target === detailModal) closeDetailModal();
});

document.getElementById("dmReuseBtn").addEventListener("click", () => {
  if (currentModalNotif) {
    reuseNotification(currentModalNotif);
    closeDetailModal();
  }
});

function reuseNotification(n) {
  notifTitle.value = n.title || "";
  notifMessage.value = n.message || "";
  notifCategory.value = [...notifCategory.options].some((o) => o.value === n.category) ? n.category : "Custom";
  notifIcon.value = n.icon || "📢";
  syncEmojiChips(notifIcon.value);
  notifImageUrl.value = n.imageUrl || "";
  notifUrl.value = n.url || "";
  notifLinkLabel.value = n.linkLabel || "";
  notifSender.value = n.senderName || "Code Cloner Team";
  setPriority(n.priority || "normal");

  if (n.targetType === "user" && (n.targetUid || n.targetEmail)) {
    setTargetType("user");
    const found = allUsers.find((u) => (n.targetUid && u.uid === n.targetUid) || (n.targetEmail && u.email === n.targetEmail));
    selectUser(found || { uid: n.targetUid || "", email: n.targetEmail || "", name: n.targetName || n.targetEmail || n.targetUid });
  } else {
    setTargetType("all");
    clearSelectedUser();
  }
  updatePreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
  toast("Loaded into composer. Edit and send!", "success");
}

async function deleteNotification(n) {
  if (!confirm(`Delete notification "${n.title || "Untitled"}"?`)) return;
  try {
    await deleteDoc(doc(db, NOTIF_COLLECTION, n.id));
    toast("Notification deleted.", "success");
  } catch (err) {
    toast(`Delete failed: ${err.message}`, "error");
  }
}
