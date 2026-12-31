const IMGBB_API_KEY = "fccbe0d61aa2c365cf710c34f0e8cd38";

let mediaPickerCallback = null;
let firebaseApp = null;

export function initMediaPicker(app) {
  firebaseApp = app;
}

export function openMediaPicker(callback, options = {}) {
  mediaPickerCallback = callback;
  const initialTab = options.initialTab || "library";

  const existing = document.getElementById("mediaPickerModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "mediaPickerModal";
  modal.style.cssText = `position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55);backdrop-filter:blur(5px);padding:1rem`;

  modal.innerHTML = `
    <div style="background:#fff;border-radius:18px;width:100%;max-width:920px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.32);overflow:hidden">
      <!-- Header -->
      <div style="padding:1.1rem 1.4rem;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;gap:.75rem">
        <div>
          <h2 style="font-size:1.08rem;font-weight:700;margin:0;color:#0f172a">🖼️ Insert Image</h2>
          <small style="color:#64748b;font-size:.76rem">Media Library se photo choose karo, URL paste karo, ya nayi image upload karo</small>
        </div>
        <button id="closeMediaPicker" type="button" style="background:none;border:none;font-size:1.55rem;cursor:pointer;color:#64748b;line-height:1;padding:.2rem">&times;</button>
      </div>

      <!-- Tabs -->
      <div style="display:flex;gap:.45rem;padding:.75rem 1.4rem;border-bottom:1px solid #e5e7eb;flex-wrap:wrap;background:#f8fafc">
        <button type="button" class="media-tab" data-tab="library" style="padding:.48rem .95rem;border:1px solid transparent;background:transparent;border-radius:999px;cursor:pointer;font-weight:600;font-size:.84rem;color:#475569">📚 Media Library</button>
        <button type="button" class="media-tab" data-tab="url" style="padding:.48rem .95rem;border:1px solid transparent;background:transparent;border-radius:999px;cursor:pointer;font-weight:600;font-size:.84rem;color:#475569">🌐 Image URL</button>
        <button type="button" class="media-tab" data-tab="upload" style="padding:.48rem .95rem;border:1px solid transparent;background:transparent;border-radius:999px;cursor:pointer;font-weight:600;font-size:.84rem;color:#475569">📤 Upload New</button>
      </div>

      <!-- Content -->
      <div style="flex:1;overflow-y:auto;padding:1.25rem 1.4rem">
        <!-- Media Library Tab -->
        <div id="libraryTab" class="tab-content">
          <div style="display:flex;gap:.6rem;align-items:center;margin-bottom:1rem;flex-wrap:wrap">
            <input type="search" id="librarySearchInput" placeholder="Search uploaded photos by name..." style="flex:1;min-width:200px;padding:.58rem .85rem;border:1.5px solid #dbe2ee;border-radius:10px;font-size:.86rem;outline:none"/>
            <span id="libraryCount" style="font-size:.78rem;color:#64748b;font-weight:600"></span>
          </div>
          <div id="libraryGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.85rem"></div>
        </div>

        <!-- URL Tab -->
        <div id="urlTab" class="tab-content" style="display:none">
          <label style="display:block;font-size:.86rem;font-weight:600;margin-bottom:.45rem;color:#1e293b">Image URL paste karo</label>
          <input type="url" id="imageUrlInput" placeholder="https://example.com/image.jpg" style="width:100%;padding:.7rem .85rem;border:1.5px solid #dbe2ee;border-radius:10px;font-size:.9rem;margin-bottom:1rem;box-sizing:border-box;outline:none"/>
          <div id="urlPreview" style="display:none;margin-top:.75rem">
            <img id="urlPreviewImg" style="max-width:100%;max-height:320px;border-radius:10px;border:1px solid #e5e7eb;display:block"/>
          </div>
        </div>

        <!-- Upload Tab -->
        <div id="uploadTab" class="tab-content" style="display:none">
          <label style="display:block;font-size:.86rem;font-weight:600;margin-bottom:.5rem;color:#1e293b">Device se upload karo (ImgBB — Free)</label>
          <input type="file" id="imageFileInput" accept="image/*" style="width:100%;padding:.7rem;border:1.5px dashed #93c5fd;background:#f8fafc;border-radius:10px;font-size:.88rem;margin-bottom:1rem;box-sizing:border-box;cursor:pointer"/>
          <div id="uploadProgress" style="display:none;margin-top:.75rem">
            <div style="background:#e5e7eb;border-radius:999px;height:8px;overflow:hidden;margin-bottom:.5rem">
              <div id="uploadProgressBar" style="background:linear-gradient(90deg,#3cc8a7,#5f8eff);height:100%;width:0%;transition:width .3s"></div>
            </div>
            <p id="uploadProgressText" style="font-size:.82rem;color:#475569;text-align:center;margin:0">Uploading...</p>
          </div>
          <div id="uploadPreview" style="display:none;margin-top:1rem">
            <img id="uploadPreviewImg" style="max-width:100%;max-height:320px;border-radius:10px;border:1px solid #e5e7eb;display:block"/>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div style="padding:.9rem 1.4rem;border-top:1px solid #e5e7eb;background:#f8fafc;display:flex;gap:.6rem;align-items:center;justify-content:space-between;flex-wrap:wrap">
        <div id="selectedMediaInfo" style="font-size:.76rem;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:460px">Koi image select nahi hai</div>
        <div style="display:flex;gap:.5rem;margin-left:auto">
          <button id="cancelMediaPicker" type="button" style="padding:.58rem 1.15rem;border:1px solid #d1d5db;background:#fff;border-radius:9px;cursor:pointer;font-weight:600;font-size:.86rem;color:#374151">Cancel</button>
          <button id="selectMediaBtn" type="button" style="padding:.58rem 1.2rem;border:none;background:linear-gradient(115deg,#4f46e5,#06b6d4);color:#fff;border-radius:9px;cursor:pointer;font-weight:600;font-size:.86rem">Insert Image</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  let selectedUrl = "";
  let allMedia = [];
  let unsubscribeLibrary = null;

  const selectedInfoEl = modal.querySelector("#selectedMediaInfo");
  const searchInput = modal.querySelector("#librarySearchInput");
  const countEl = modal.querySelector("#libraryCount");
  const grid = modal.querySelector("#libraryGrid");

  function setSelected(url, labelText = "") {
    selectedUrl = String(url || "").trim();
    if (selectedUrl) {
      selectedInfoEl.textContent = labelText ? `✓ ${labelText} — ${selectedUrl}` : `✓ ${selectedUrl}`;
      selectedInfoEl.style.color = "#047857";
    } else {
      selectedInfoEl.textContent = "Koi image select nahi hai";
      selectedInfoEl.style.color = "#64748b";
    }
  }

  function renderLibraryItems(filter = "") {
    const q = filter.trim().toLowerCase();
    const list = q
      ? allMedia.filter((m) => String(m.name || "").toLowerCase().includes(q) || String(m.url || "").toLowerCase().includes(q))
      : allMedia;

    countEl.textContent = `${list.length} photo${list.length === 1 ? "" : "s"}`;

    if (!allMedia.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2.5rem 1rem;color:#64748b">
        <p style="margin:0;font-weight:600">Media Library me abhi koi photo nahi hai</p>
        <p style="font-size:.8rem;margin:.45rem 0 0"><strong>Upload New</strong> tab se upload karo ya <strong>Media</strong> page par pehle upload karo.</p>
      </div>`;
      return;
    }

    if (!list.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#64748b">No photos match "${esc(filter)}"</div>`;
      return;
    }

    grid.innerHTML = list.map((m) => {
      const isSelected = selectedUrl && selectedUrl === m.url;
      return `
        <div class="library-item" data-url="${esc(m.url)}" data-name="${esc(m.name || "Image")}" style="border:2px solid ${isSelected ? "#4f46e5" : "#e5e7eb"};border-radius:11px;overflow:hidden;cursor:pointer;transition:all .16s;background:#fff;box-shadow:${isSelected ? "0 0 0 3px rgba(79,70,229,0.18)" : "none"}">
          <div style="aspect-ratio:16/10;background:#f1f5f9;overflow:hidden;position:relative">
            <img src="${esc(m.thumbUrl || m.url)}" alt="${esc(m.name || "")}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"/>
          </div>
          <div style="padding:.45rem .55rem;font-size:.74rem;font-weight:600;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(m.name || m.url)}">${esc(m.name || "Uploaded Image")}</div>
        </div>
      `;
    }).join("");
  }

  function activateTab(tabName) {
    modal.querySelectorAll(".media-tab").forEach((t) => {
      const active = t.dataset.tab === tabName;
      t.classList.toggle("active", active);
      t.style.background = active ? "#4f46e5" : "transparent";
      t.style.color = active ? "#fff" : "#475569";
      t.style.borderColor = active ? "#4f46e5" : "transparent";
    });
    modal.querySelectorAll(".tab-content").forEach((c) => {
      c.style.display = "none";
    });
    const target = modal.querySelector(`#${tabName}Tab`);
    if (target) target.style.display = "block";
  }

  activateTab(initialTab);

  // Tab switching
  modal.querySelectorAll(".media-tab").forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  });

  // Load media library from Firestore
  loadMediaLibrary(grid, (items) => {
    allMedia = items;
    renderLibraryItems(searchInput.value);
  }, (unsub) => {
    unsubscribeLibrary = unsub;
  });

  searchInput.addEventListener("input", () => renderLibraryItems(searchInput.value));

  // URL input preview
  const urlInput = modal.querySelector("#imageUrlInput");
  urlInput.addEventListener("input", () => {
    const url = urlInput.value.trim();
    if (url && /^https?:\/\//i.test(url)) {
      setSelected(url, "URL");
      const preview = modal.querySelector("#urlPreview");
      const img = modal.querySelector("#urlPreviewImg");
      img.src = url;
      preview.style.display = "block";
    } else {
      modal.querySelector("#urlPreview").style.display = "none";
      setSelected("");
    }
  });
  urlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      modal.querySelector("#selectMediaBtn").click();
    }
  });

  // File upload (ImgBB)
  const fileInput = modal.querySelector("#imageFileInput");
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;

    const progress = modal.querySelector("#uploadProgress");
    const progressBar = modal.querySelector("#uploadProgressBar");
    const progressText = modal.querySelector("#uploadProgressText");
    const preview = modal.querySelector("#uploadPreview");
    const previewImg = modal.querySelector("#uploadPreviewImg");

    progress.style.display = "block";
    progressBar.style.width = "35%";
    progressText.style.color = "#475569";
    progressText.textContent = "Uploading to ImgBB...";

    try {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: "POST",
        body: form
      });
      const json = await res.json();

      if (!json.success) throw new Error(json.error?.message || "Upload failed");

      progressBar.style.width = "100%";
      progressText.textContent = "Upload complete! Click 'Insert Image' to add.";

      setSelected(json.data.url, file.name);
      previewImg.src = json.data.url;
      preview.style.display = "block";

      setTimeout(() => {
        progress.style.display = "none";
        progressBar.style.width = "0%";
      }, 1200);
    } catch (e) {
      progressText.textContent = "❌ " + e.message;
      progressText.style.color = "#ef4444";
      setTimeout(() => {
        progress.style.display = "none";
        progressBar.style.width = "0%";
        progressText.style.color = "#475569";
      }, 3000);
    }
  });

  // Close modal helper
  const closeModal = () => {
    if (typeof unsubscribeLibrary === "function") {
      try { unsubscribeLibrary(); } catch { /* ignore */ }
      unsubscribeLibrary = null;
    }
    document.removeEventListener("keydown", onEsc);
    modal.remove();
    mediaPickerCallback = null;
  };

  const onEsc = (e) => {
    if (e.key === "Escape") closeModal();
  };
  document.addEventListener("keydown", onEsc);

  modal.querySelector("#closeMediaPicker").addEventListener("click", closeModal);
  modal.querySelector("#cancelMediaPicker").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  // Insert button
  modal.querySelector("#selectMediaBtn").addEventListener("click", () => {
    if (selectedUrl && mediaPickerCallback) {
      const cb = mediaPickerCallback;
      const chosen = selectedUrl;
      closeModal();
      cb(chosen);
    } else {
      alert("Please select an image first.");
    }
  });

  // Single-click selects, double-click selects & inserts immediately
  modal.addEventListener("click", (e) => {
    const item = e.target.closest(".library-item");
    if (!item) return;
    modal.querySelectorAll(".library-item").forEach((i) => {
      i.style.border = "2px solid #e5e7eb";
      i.style.boxShadow = "none";
    });
    item.style.border = "2px solid #4f46e5";
    item.style.boxShadow = "0 0 0 3px rgba(79,70,229,0.18)";
    setSelected(item.dataset.url, item.dataset.name);
  });

  modal.addEventListener("dblclick", (e) => {
    const item = e.target.closest(".library-item");
    if (!item) return;
    setSelected(item.dataset.url, item.dataset.name);
    modal.querySelector("#selectMediaBtn").click();
  });
}

async function loadMediaLibrary(grid, onData, onUnsubscribe) {
  if (!firebaseApp) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#ef4444">Media Library not initialized (Firebase app missing).</div>`;
    return;
  }

  grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#64748b">Loading Media Library...</div>`;

  try {
    const { getFirestore, collection, query, orderBy, onSnapshot } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
    const db = getFirestore(firebaseApp);

    const unsub = onSnapshot(query(collection(db, "media"), orderBy("uploadedAt", "desc")), (snap) => {
      const media = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => Boolean(m.url));
      onData(media);
    }, (err) => {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#ef4444">Error loading media: ${esc(err.message)}</div>`;
    });
    if (typeof onUnsubscribe === "function") onUnsubscribe(unsub);
  } catch (e) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#ef4444">Error loading media: ${esc(e.message)}</div>`;
  }
}

function esc(t) {
  return String(t ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
