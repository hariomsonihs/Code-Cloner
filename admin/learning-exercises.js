import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, getDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getAuth, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { addImageUploadToQuill } from './quill-image.js';
import { initMediaPicker, openMediaPicker } from './media-picker.js';
import { initHtmlCssEditor } from './html-css-editor.js';

const firebaseConfig = window.__env || {};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

let editingId = null;
let selectedCategory = null;
let selectedCourse = null;
let quill;
let htmlCssEditor;

const editorFonts = ['outfit', 'poppins', 'playfair', 'roboto-mono', 'dancing', 'pacifico', 'caveat', 'bebas', 'raleway', 'times'];

function parseOrder(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function sortDocsByOrder(docs) {
  return [...docs].sort((a, b) => parseOrder(a.data()?.order) - parseOrder(b.data()?.order));
}

function getExerciseCollectionPath() {
  return `learning_categories/${selectedCategory}/courses/${selectedCourse}/exercises`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractDriveFileId(url) {
  const value = String(url || '').trim();
  if (!value) return '';
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /docs\.google\.com\/(?:file|document|presentation)\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.usercontent\.google\.com\/download\?.*?[?&]id=([a-zA-Z0-9_-]+)/i,
    /[?&]id=([a-zA-Z0-9_-]{20,})/i
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match && match[1]) return match[1];
  }
  return '';
}

function setDisplayMode(target, mode) {
  const safeMode = mode === 'pdf' ? 'pdf' : 'content';
  const hiddenId = target === 'app' ? 'appDisplayMode' : 'webDisplayMode';
  const toggleId = target === 'app' ? 'appDisplayToggle' : 'webDisplayToggle';
  const hidden = document.getElementById(hiddenId);
  if (hidden) hidden.value = safeMode;
  document.querySelectorAll(`#${toggleId} button`).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === safeMode);
  });
  updatePdfStatusUI();
}

function getDisplayMode(target) {
  const hiddenId = target === 'app' ? 'appDisplayMode' : 'webDisplayMode';
  return (document.getElementById(hiddenId)?.value || (target === 'app' ? 'pdf' : 'content')) === 'pdf' ? 'pdf' : 'content';
}

function hasRichTextContent(html) {
  return String(html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
}

function updatePdfStatusUI() {
  const input = document.getElementById('pdfUrl');
  const statusEl = document.getElementById('pdfStatus');
  const testBtn = document.getElementById('testPdfBtn');
  const clearBtn = document.getElementById('clearPdfBtn');
  if (!input || !statusEl) return;

  const raw = input.value.trim();
  const appMode = getDisplayMode('app');
  const webMode = getDisplayMode('web');
  const appLabel = appMode === 'pdf' ? 'PDF' : 'Editor Content';
  const webLabel = webMode === 'pdf' ? 'PDF' : 'Editor Content';

  if (!raw) {
    statusEl.className = (appMode === 'pdf' || webMode === 'pdf') ? 'pdf-status warn' : 'pdf-status';
    statusEl.textContent = (appMode === 'pdf' || webMode === 'pdf')
      ? `⚠ PDF selected (App: ${appLabel}, Web: ${webLabel}), lekin PDF link khali hai — fallback me Editor Content dikhega.`
      : '';
    if (testBtn) testBtn.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'none';
    return;
  }

  if (testBtn) testBtn.style.display = '';
  if (clearBtn) clearBtn.style.display = '';

  const driveId = extractDriveFileId(raw);
  if (driveId) {
    statusEl.className = 'pdf-status ok';
    statusEl.textContent = `✓ Google Drive PDF detected (ID: ${driveId.slice(0, 12)}…) — App: ${appLabel} • Web: ${webLabel}.`;
  } else if (/^https?:\/\//i.test(raw)) {
    statusEl.className = 'pdf-status ok';
    statusEl.textContent = `✓ PDF URL ready — App: ${appLabel} • Web: ${webLabel}.`;
  } else {
    statusEl.className = 'pdf-status warn';
    statusEl.textContent = '⚠ Please enter a full https:// Google Drive or direct PDF link.';
  }
}

function setTableMessage(message, color = 'var(--muted)') {
  document.getElementById('tableBody').innerHTML = `
    <tr>
      <td colspan="5" style="text-align:center;padding:2rem;color:${color}">${message}</td>
    </tr>
  `;
}

function setupEditor() {
  const Font = Quill.import('formats/font');
  Font.whitelist = editorFonts;
  Quill.register(Font, true);

  quill = new Quill('#editor', {
    theme: 'snow',
    placeholder: 'Write full exercise content here...',
    modules: {
      toolbar: [
        [{ font: editorFonts }],
        [{ header: [1, 2, 3, 4, 5, 6, false] }],
        [{ size: ['small', false, 'large', 'huge'] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ color: [] }, { background: [] }],
        [{ align: [] }],
        [{ list: 'ordered' }, { list: 'bullet' }],
        [{ indent: '-1' }, { indent: '+1' }],
        ['blockquote', 'code-block'],
        [{ script: 'sub' }, { script: 'super' }],
        ['link', 'image'],
        ['clean']
      ],
      history: { delay: 1000, maxStack: 100, userOnly: true }
    }
  });

  addImageUploadToQuill(quill, app);
  initMediaPicker(app);
  htmlCssEditor = initHtmlCssEditor('htmlCssMount', { label: 'exercise' });

  document.getElementById('insertMediaBtn')?.addEventListener('click', () => {
    openMediaPicker((url) => insertImageInEditor(url));
  });
}

function insertImageInEditor(url) {
  if (!url || !quill) return;
  const range = quill.getSelection(true) || { index: quill.getLength(), length: 0 };
  quill.insertEmbed(range.index, 'image', url, 'user');
  quill.setSelection(range.index + 1, 0, 'silent');
}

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
  const select = document.getElementById('categoryFilter');

  try {
    const snapshot = await getDocs(collection(db, 'learning_categories'));
    const categoryDocs = sortDocsByOrder(snapshot.docs);

    select.innerHTML = '<option value=\"\">Select a category</option>';
    categoryDocs.forEach((docSnap) => {
      const category = docSnap.data();
      const option = document.createElement('option');
      option.value = docSnap.id;
      option.textContent = `${category.icon || ''} ${category.name}`;
      select.appendChild(option);
    });
  } catch (error) {
    console.error('Error loading categories:', error);
  }
}

async function loadCoursesForCategory(categoryId) {
  const courseSelect = document.getElementById('courseFilter');

  if (!categoryId) {
    courseSelect.disabled = true;
    courseSelect.innerHTML = '<option value=\"\">Select category first</option>';
    setTableMessage('Select a course');
    return;
  }

  courseSelect.disabled = false;
  courseSelect.innerHTML = '<option value=\"\">Loading...</option>';

  try {
    const snapshot = await getDocs(collection(db, `learning_categories/${categoryId}/courses`));
    const courseDocs = sortDocsByOrder(snapshot.docs);

    courseSelect.innerHTML = '<option value=\"\">Select a course</option>';
    courseDocs.forEach((docSnap) => {
      const course = docSnap.data();
      const option = document.createElement('option');
      option.value = docSnap.id;
      option.textContent = `${course.icon || ''} ${course.name}`;
      courseSelect.appendChild(option);
    });
  } catch (error) {
    console.error('Error loading courses:', error);
    courseSelect.innerHTML = '<option value=\"\">Failed to load courses</option>';
  }
}

async function syncCourseExerciseCount() {
  if (!selectedCategory || !selectedCourse) return;

  try {
    const snapshot = await getDocs(collection(db, getExerciseCollectionPath()));
    await updateDoc(doc(db, `learning_categories/${selectedCategory}/courses`, selectedCourse), {
      exercisesCount: snapshot.size,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error syncing exercise count:', error);
  }
}

async function loadExercises() {
  if (!selectedCategory || !selectedCourse) {
    setTableMessage('Select a course');
    return;
  }

  const tbody = document.getElementById('tableBody');

  try {
    const snapshot = await getDocs(collection(db, getExerciseCollectionPath()));
    const exerciseDocs = sortDocsByOrder(snapshot.docs);

    if (!exerciseDocs.length) {
      const legacyCount = await countLegacyExercises();
      if (legacyCount > 0) {
        setTableMessage(`No direct exercises yet. ${legacyCount} legacy topic exercise(s) found in old structure.`, '#a16900');
      } else {
        setTableMessage('No exercises yet');
      }
      return;
    }

    tbody.innerHTML = '';
    exerciseDocs.forEach((docSnap) => {
      const exercise = docSnap.data();
      const createdAt = exercise.createdAt?.toDate?.();
      const createdDate = createdAt ? createdAt.toLocaleDateString() : '-';

      const row = document.createElement('tr');
      const hasPdf = Boolean((exercise.pdfUrl || '').trim());
      const hasUrl = Boolean((exercise.customUrl || '').trim());
      const hasCustom = Boolean((exercise.customHtml || '').trim());
      const hasWritten = hasRichTextContent(exercise.content) || hasUrl || hasCustom;
      const appMode = exercise.appDisplayMode === 'content' ? 'content' : (exercise.appDisplayMode === 'pdf' ? 'pdf' : (hasPdf ? 'pdf' : 'content'));
      const webMode = exercise.webDisplayMode === 'pdf' ? 'pdf' : (exercise.webDisplayMode === 'content' ? 'content' : (hasPdf && !hasWritten ? 'pdf' : 'content'));
      const modeBadges = hasPdf
        ? `<span class="mode-badge ${appMode}" title="Mobile App shows ${appMode === 'pdf' ? 'PDF' : 'Editor Content'}">APP: ${appMode.toUpperCase()}</span><span class="mode-badge ${webMode}" title="Website shows ${webMode === 'pdf' ? 'PDF' : 'Editor Content'}">WEB: ${webMode.toUpperCase()}</span>`
        : '';
      const isEditorOverride = (hasUrl || hasCustom) && exercise.contentDisplayMode === 'editor';
      const customBadges = `${hasUrl ? `<span class="hc-table-badge url${isEditorOverride ? ' off' : ''}" title="Hosted Web Page URL">LIVE URL</span>` : ''}${hasCustom ? `<span class="hc-table-badge${isEditorOverride ? ' off' : ''}" title="Custom HTML/CSS design">HTML/CSS</span>` : ''}${isEditorOverride ? '<span class="hc-table-badge editor" title="Showing Rich Editor content">EDITOR</span>' : ''}`;
      row.innerHTML = `
        <td><strong>${escapeHtml(exercise.title || 'Untitled Exercise')}</strong>${hasPdf ? '<span class="pdf-table-badge" title="PDF attached">PDF</span>' : ''}${modeBadges}${customBadges}</td>
        <td>${parseOrder(exercise.order)}</td>
        <td>${exercise.views || 0}</td>
        <td>${createdDate}</td>
        <td>
          <button class=\"btn btn-sm btn-soft edit-btn\" data-id=\"${docSnap.id}\">Edit</button>
          <button class=\"btn btn-sm btn-danger delete-btn\" data-id=\"${docSnap.id}\">Delete</button>
        </td>
      `;
      tbody.appendChild(row);
    });

    document.querySelectorAll('.edit-btn').forEach((button) => {
      button.addEventListener('click', () => editExercise(button.dataset.id));
    });

    document.querySelectorAll('.delete-btn').forEach((button) => {
      button.addEventListener('click', () => deleteExercise(button.dataset.id));
    });
  } catch (error) {
    console.error('Error loading exercises:', error);
    setTableMessage('Error loading data', 'red');
  }
}

async function countLegacyExercises() {
  if (!selectedCategory || !selectedCourse) return 0;

  try {
    const topicsSnapshot = await getDocs(
      collection(db, `learning_categories/${selectedCategory}/courses/${selectedCourse}/topics`)
    );

    let total = 0;
    for (const topicDoc of topicsSnapshot.docs) {
      const exerciseSnapshot = await getDocs(
        collection(db, `learning_categories/${selectedCategory}/courses/${selectedCourse}/topics/${topicDoc.id}/exercises`)
      );
      total += exerciseSnapshot.size;
    }
    return total;
  } catch (error) {
    console.error('Error counting legacy exercises:', error);
    return 0;
  }
}

async function editExercise(id) {
  editingId = id;

  try {
    const exerciseDoc = await getDoc(doc(db, getExerciseCollectionPath(), id));
    if (!exerciseDoc.exists()) return;

    const exercise = exerciseDoc.data();
    document.getElementById('modalTitle').textContent = 'Edit Exercise';
    document.getElementById('title').value = exercise.title || '';
    document.getElementById('pdfUrl').value = exercise.pdfUrl || '';
    document.getElementById('order').value = parseOrder(exercise.order);
    quill.root.innerHTML = exercise.content || '';
    htmlCssEditor?.setValue({
      contentDisplayMode: exercise.contentDisplayMode || '',
      customUrl: exercise.customUrl || '',
      customHtml: exercise.customHtml || '',
      customCss: exercise.customCss || ''
    });
    const hasPdf = Boolean((exercise.pdfUrl || '').trim());
    const hasWritten = hasRichTextContent(exercise.content) || Boolean((exercise.customUrl || '').trim()) || Boolean((exercise.customHtml || '').trim());
    const savedAppMode = exercise.appDisplayMode === 'content' || exercise.appDisplayMode === 'pdf'
      ? exercise.appDisplayMode
      : (hasPdf ? 'pdf' : 'content');
    const savedWebMode = exercise.webDisplayMode === 'content' || exercise.webDisplayMode === 'pdf'
      ? exercise.webDisplayMode
      : (hasPdf && !hasWritten ? 'pdf' : 'content');
    setDisplayMode('app', savedAppMode);
    setDisplayMode('web', savedWebMode);
    document.getElementById('modal').style.display = 'flex';
  } catch (error) {
    console.error('Error loading exercise:', error);
  }
}

async function deleteExercise(id) {
  if (!confirm('Delete this exercise?')) return;

  try {
    await deleteDoc(doc(db, getExerciseCollectionPath(), id));
    await syncCourseExerciseCount();
    alert('Exercise deleted.');
    loadExercises();
  } catch (error) {
    console.error('Error deleting exercise:', error);
    alert('Error deleting exercise');
  }
}

function openAddModal() {
  if (!selectedCategory || !selectedCourse) {
    alert('Please select a category and course first.');
    return;
  }

  editingId = null;
  document.getElementById('modalTitle').textContent = 'Add Exercise';
  document.getElementById('exerciseForm').reset();
  document.getElementById('pdfUrl').value = '';
  quill.root.innerHTML = '';
  htmlCssEditor?.reset();
  setDisplayMode('app', 'pdf');
  setDisplayMode('web', 'content');
  document.getElementById('modal').style.display = 'flex';
}

function closeModal() {
  document.getElementById('modal').style.display = 'none';
}

async function saveExercise(event) {
  event.preventDefault();

  const pdfUrl = (document.getElementById('pdfUrl')?.value || '').trim();
  if (pdfUrl && !/^https?:\/\//i.test(pdfUrl)) {
    alert('Please enter a valid https:// Google Drive or PDF link (or leave it empty).');
    document.getElementById('pdfUrl')?.focus();
    return;
  }

  if (htmlCssEditor && !htmlCssEditor.validate()) {
    return;
  }
  const hc = htmlCssEditor ? htmlCssEditor.getValue() : { contentDisplayMode: 'editor', customUrl: '', customHtml: '', customCss: '' };

  const appDisplayMode = getDisplayMode('app');
  const webDisplayMode = getDisplayMode('web');

  const payload = {
    title: document.getElementById('title').value.trim(),
    content: quill.root.innerHTML,
    contentDisplayMode: hc.contentDisplayMode,
    customUrl: hc.customUrl,
    customHtml: hc.customHtml,
    customCss: hc.customCss,
    pdfUrl,
    appDisplayMode,
    webDisplayMode,
    order: parseOrder(document.getElementById('order').value),
    updatedAt: serverTimestamp()
  };

  try {
    if (editingId) {
      await updateDoc(doc(db, getExerciseCollectionPath(), editingId), payload);
      alert('Exercise updated.');
    } else {
      payload.views = 0;
      payload.createdAt = serverTimestamp();
      await addDoc(collection(db, getExerciseCollectionPath()), payload);
      alert('Exercise added.');
    }

    await syncCourseExerciseCount();
    closeModal();
    loadExercises();
  } catch (error) {
    console.error('Error saving exercise:', error);
    alert('Error saving exercise');
  }
}

function bindEvents() {
  document.getElementById('categoryFilter').addEventListener('change', async (event) => {
    selectedCategory = event.target.value || null;
    selectedCourse = null;
    document.getElementById('courseFilter').value = '';
    await loadCoursesForCategory(selectedCategory);
  });

  document.getElementById('courseFilter').addEventListener('change', (event) => {
    selectedCourse = event.target.value || null;
    if (!selectedCourse) {
      setTableMessage('Select a course');
      return;
    }
    loadExercises();
  });

  document.getElementById('addBtn').addEventListener('click', openAddModal);
  document.getElementById('closeModal').addEventListener('click', closeModal);
  document.getElementById('cancelBtn').addEventListener('click', closeModal);
  document.getElementById('exerciseForm').addEventListener('submit', saveExercise);

  document.getElementById('pdfUrl')?.addEventListener('input', updatePdfStatusUI);
  document.querySelectorAll('#appDisplayToggle button').forEach((btn) => {
    btn.addEventListener('click', () => setDisplayMode('app', btn.dataset.mode));
  });
  document.querySelectorAll('#webDisplayToggle button').forEach((btn) => {
    btn.addEventListener('click', () => setDisplayMode('web', btn.dataset.mode));
  });
  document.getElementById('clearPdfBtn')?.addEventListener('click', () => {
    const input = document.getElementById('pdfUrl');
    if (input) {
      input.value = '';
      updatePdfStatusUI();
      input.focus();
    }
  });
  document.getElementById('testPdfBtn')?.addEventListener('click', () => {
    const raw = (document.getElementById('pdfUrl')?.value || '').trim();
    if (/^https?:\/\//i.test(raw)) {
      window.open(raw, '_blank', 'noopener,noreferrer');
    }
  });
}

function initAuth() {
  onAuthStateChanged(auth, (user) => {
    document.body.classList.add('ready');

    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    const emailEl = document.getElementById('userEmail');
    const avatarEl = document.getElementById('userAvatar');

    if (emailEl) emailEl.textContent = user.email;
    if (avatarEl) avatarEl.textContent = (user.email || 'A')[0].toUpperCase();

    loadCategories();
  });

  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    await signOut(auth);
    window.location.href = 'index.html';
  });
}

initShellUI();
setupEditor();
bindEvents();
initAuth();
