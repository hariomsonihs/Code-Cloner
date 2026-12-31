import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, getDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { getAuth, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';

const firebaseConfig = window.__env || {};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

let editingId = null;

function parseOrder(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(String(value ?? '').trim());
}

function normalizeImageUrl(rawUrl) {
  const raw = String(rawUrl ?? '').trim();
  if (!raw) return '';
  if (/^data:image\//i.test(raw)) return raw;
  let url = raw.startsWith('//') ? `https:${raw}` : raw;
  if (/github\.com\/.+\/blob\//i.test(url)) {
    url = url.replace('https://github.com/', 'https://raw.githubusercontent.com/').replace('/blob/', '/');
  }
  return url;
}

function isSvgUrl(url) {
  const s = String(url ?? '').toLowerCase();
  return s.includes('image/svg') || /\.svg(\?|$|#)/.test(s);
}

function getCategoryImageUrl(cat) {
  const direct = normalizeImageUrl(cat?.imageUrl || cat?.thumbnail || '');
  if (direct) return direct;
  const iconVal = String(cat?.icon ?? '').trim();
  if (isHttpUrl(iconVal) || /^data:image\//i.test(iconVal)) {
    return normalizeImageUrl(iconVal);
  }
  return '';
}

function getFallbackEmoji(cat) {
  const iconVal = String(cat?.icon ?? '').trim();
  if (iconVal && !isHttpUrl(iconVal) && !/^data:image\//i.test(iconVal)) return iconVal;
  const name = String(cat?.name ?? '').trim();
  return name ? name.charAt(0).toUpperCase() : '📚';
}

function updateImagePreview() {
  const box = document.getElementById('imagePreviewBox');
  const hint = document.getElementById('imagePreviewHint');
  const urlInput = document.getElementById('imageUrl');
  const iconInput = document.getElementById('icon');
  if (!box || !hint) return;

  const rawUrl = String(urlInput?.value ?? '').trim();
  const rawIcon = String(iconInput?.value ?? '').trim();
  const effectiveUrl = normalizeImageUrl(rawUrl || (isHttpUrl(rawIcon) ? rawIcon : ''));
  const fallback = (!isHttpUrl(rawIcon) && rawIcon) ? rawIcon : '📚';

  box.classList.remove('is-svg');
  if (!effectiveUrl) {
    box.textContent = fallback;
    hint.textContent = 'Paste an image link above or use an emoji icon. Live preview updates automatically.';
    return;
  }

  if (isSvgUrl(effectiveUrl)) box.classList.add('is-svg');
  box.innerHTML = '';
  const img = document.createElement('img');
  img.src = effectiveUrl;
  img.alt = 'Preview';
  img.onload = () => {
    hint.textContent = isSvgUrl(effectiveUrl)
      ? 'Vector SVG ready — auto-fits cleanly with padding on laptop, phone, web & app.'
      : 'Image loaded — auto-fits cleanly on laptop, phone, web & app.';
  };
  img.onerror = () => {
    box.classList.remove('is-svg');
    box.textContent = fallback;
    hint.textContent = 'Could not load image from this URL. Check the link (falling back to icon).';
  };
  box.appendChild(img);
}

function sortDocsByOrder(docs) {
  return [...docs].sort((a, b) => {
    const orderA = parseOrder(a.data()?.order);
    const orderB = parseOrder(b.data()?.order);
    return orderA - orderB;
  });
}

initShellUI();

// Check authentication
onAuthStateChanged(auth, (user) => {
  document.body.classList.add('ready');
  if (!user) {
    alert('Please login first!');
    window.location.href = 'index.html';
  } else {
    const emailEl = document.getElementById('userEmail');
    const avatarEl = document.getElementById('userAvatar');
    if (emailEl) emailEl.textContent = user.email;
    if (avatarEl) avatarEl.textContent = (user.email || 'A')[0].toUpperCase();
    loadCategories();
  }
});

document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  await signOut(auth);
  window.location.href = 'index.html';
});

document.getElementById('imageUrl')?.addEventListener('input', updateImagePreview);
document.getElementById('icon')?.addEventListener('input', updateImagePreview);

function initShellUI() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const hamburger = document.getElementById('hamburger');

  hamburger?.addEventListener('click', () => {
    sidebar?.classList.toggle('open');
    overlay?.classList.toggle('show');
  });
  overlay?.addEventListener('click', () => {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('show');
  });
}

async function loadCategories() {
  const tbody = document.getElementById('tableBody');
  console.log('Loading categories...');
  
  try {
    const snapshot = await getDocs(collection(db, 'learning_categories'));
    const categoryDocs = sortDocsByOrder(snapshot.docs);
    
    console.log('Categories found:', categoryDocs.length);
    
    if (!categoryDocs.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:#666">No categories yet. Click "+ Add Category" to create one!</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    for (const docSnap of categoryDocs) {
      const cat = docSnap.data();
      console.log('Category:', cat.name);
      
      // Count courses
      let coursesCount = 0;
      try {
        const coursesSnap = await getDocs(collection(db, `learning_categories/${docSnap.id}/courses`));
        coursesCount = coursesSnap.size;
      } catch (err) {
        console.log('Error counting courses:', err);
      }

      const imageUrl = getCategoryImageUrl(cat);
      const fallback = escapeHtml(getFallbackEmoji(cat));
      const thumbHtml = imageUrl
        ? `<span class="cat-thumb${isSvgUrl(imageUrl) ? ' is-svg' : ''}"><img src="${escapeHtml(imageUrl)}" alt="" loading="lazy" decoding="async" onerror="this.parentElement.classList.remove('is-svg');this.parentElement.textContent=this.dataset.fallback" data-fallback="${fallback}"></span>`
        : `<span class="cat-thumb">${fallback}</span>`;

      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${thumbHtml}</td>
        <td><strong>${escapeHtml(cat.name || 'Untitled')}</strong></td>
        <td>${escapeHtml(cat.description || '-')}</td>
        <td>${parseOrder(cat.order)}</td>
        <td>${coursesCount}</td>
        <td>
          <button class="btn btn-sm btn-soft edit-btn" data-id="${docSnap.id}">Edit</button>
          <button class="btn btn-sm btn-danger delete-btn" data-id="${docSnap.id}">Delete</button>
        </td>
      `;
      tbody.appendChild(row);
    }

    // Attach event listeners
    document.querySelectorAll('.edit-btn').forEach(btn => {
      btn.addEventListener('click', () => editCategory(btn.dataset.id));
    });
    document.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', () => deleteCategory(btn.dataset.id));
    });

  } catch (error) {
    console.error('Error loading categories:', error);
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:red">Error: ' + escapeHtml(error.message) + '</td></tr>';
  }
}

async function editCategory(id) {
  editingId = id;
  
  try {
    const docSnap = await getDoc(doc(db, 'learning_categories', id));
    const cat = docSnap.exists() ? docSnap.data() : null;
    
    if (cat) {
      document.getElementById('modalTitle').textContent = 'Edit Category';
      const iconRaw = String(cat.icon || '').trim();
      const imageUrlRaw = String(cat.imageUrl || cat.thumbnail || '').trim();
      document.getElementById('icon').value = isHttpUrl(iconRaw) ? '' : iconRaw;
      document.getElementById('imageUrl').value = imageUrlRaw || (isHttpUrl(iconRaw) ? iconRaw : '');
      document.getElementById('name').value = cat.name || '';
      document.getElementById('description').value = cat.description || '';
      document.getElementById('order').value = cat.order || 0;
      updateImagePreview();
      document.getElementById('modal').style.display = 'flex';
    }
  } catch (error) {
    console.error('Error loading category:', error);
    alert('Error loading category: ' + error.message);
  }
}

async function deleteCategory(id) {
  if (confirm('Delete this category? All courses and exercises will be deleted!')) {
    try {
      await deleteDoc(doc(db, 'learning_categories', id));
      alert('Category deleted!');
      loadCategories();
    } catch (error) {
      console.error('Error deleting:', error);
      alert('Error deleting category: ' + error.message);
    }
  }
}

document.getElementById('addBtn').addEventListener('click', () => {
  editingId = null;
  document.getElementById('modalTitle').textContent = 'Add Category';
  document.getElementById('categoryForm').reset();
  updateImagePreview();
  document.getElementById('modal').style.display = 'flex';
});

document.getElementById('closeModal').addEventListener('click', () => {
  document.getElementById('modal').style.display = 'none';
});

document.getElementById('cancelBtn').addEventListener('click', () => {
  document.getElementById('modal').style.display = 'none';
});

document.getElementById('categoryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.textContent = 'Saving...';
  saveBtn.disabled = true;

  const rawIcon = document.getElementById('icon').value.trim();
  const rawImageUrl = normalizeImageUrl(document.getElementById('imageUrl').value);
  const effectiveImageUrl = rawImageUrl || (isHttpUrl(rawIcon) ? normalizeImageUrl(rawIcon) : '');
  const effectiveIcon = isHttpUrl(rawIcon) ? '' : (rawIcon || (effectiveImageUrl ? '' : '📚'));

  const data = {
    icon: effectiveIcon || '📚',
    imageUrl: effectiveImageUrl,
    name: document.getElementById('name').value.trim(),
    description: document.getElementById('description').value.trim(),
    order: parseOrder(document.getElementById('order').value),
    updatedAt: serverTimestamp()
  };

  try {
    if (editingId) {
      await updateDoc(doc(db, 'learning_categories', editingId), data);
      alert('Category updated!');
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'learning_categories'), data);
      alert('Category added!');
    }
    document.getElementById('modal').style.display = 'none';
    loadCategories();
  } catch (error) {
    console.error('Error saving:', error);
    alert('Error saving category: ' + error.message);
  } finally {
    saveBtn.textContent = 'Save Category';
    saveBtn.disabled = false;
  }
});
