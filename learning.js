import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import { getFirestore, collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const firebaseConfig = window.__env || {};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const categoryColors = {
  'Web Development': { start: '#2563eb', end: '#06b6d4' },
  'App Development': { start: '#ec4899', end: '#f97316' },
  'Programming': { start: '#4f46e5', end: '#38bdf8' },
  'Data Science': { start: '#059669', end: '#14b8a6' },
  'DevOps': { start: '#e11d48', end: '#f59e0b' },
  'Database': { start: '#0891b2', end: '#4338ca' },
  'Cloud Computing': { start: '#0284c7', end: '#2dd4bf' },
  'Cybersecurity': { start: '#dc2626', end: '#9333ea' }
};

let categoryRecords = [];
let activeSearchQuery = '';
let activeCategoryFilter = 'all';

function sortDocsByOrder(docs) {
  return [...docs].sort((a, b) => {
    const orderA = Number(a.data()?.order ?? 0);
    const orderB = Number(b.data()?.order ?? 0);
    return orderA - orderB;
  });
}

function normalizeText(value) {
  return String(value ?? '').toLowerCase().trim();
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

function matchesCategorySearch(record, searchQuery) {
  const q = normalizeText(searchQuery);
  if (!q) return true;

  const haystack = [
    record.name,
    record.description,
    ...record.courseNames
  ].map(normalizeText).join(' ');

  return haystack.includes(q);
}

function updateResultCount(shownCount, totalCount) {
  const el = document.getElementById('resultCount');
  if (!el) return;
  if (!totalCount) {
    el.textContent = '';
    return;
  }
  const hasFilter = activeCategoryFilter !== 'all' || Boolean(activeSearchQuery);
  if (hasFilter) {
    el.textContent = `Showing ${shownCount} of ${totalCount} ${totalCount === 1 ? 'path' : 'paths'}`;
  } else {
    el.textContent = `${totalCount} ${totalCount === 1 ? 'learning path' : 'learning paths'}`;
  }
}

function updateClearButtonVisibility() {
  const clearBtn = document.getElementById('learningSearchClear');
  if (!clearBtn) return;
  clearBtn.hidden = !activeSearchQuery;
}

function resetFilters() {
  activeSearchQuery = '';
  activeCategoryFilter = 'all';
  const searchInput = document.getElementById('learningSearchInput');
  if (searchInput) searchInput.value = '';
  updateClearButtonVisibility();
  renderFilterChips();
  renderCategories();
}

function renderFilterChips() {
  const chipsContainer = document.getElementById('categoryFilterChips');
  if (!chipsContainer) return;

  chipsContainer.innerHTML = '';

  const allChip = document.createElement('button');
  allChip.type = 'button';
  allChip.className = `lp-chip${activeCategoryFilter === 'all' ? ' active' : ''}`;
  allChip.dataset.filter = 'all';
  allChip.textContent = 'All Paths';
  allChip.addEventListener('click', () => {
    activeCategoryFilter = 'all';
    renderFilterChips();
    renderCategories();
  });
  chipsContainer.appendChild(allChip);

  categoryRecords.forEach((record) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `lp-chip${activeCategoryFilter === record.id ? ' active' : ''}`;
    chip.dataset.filter = record.id;
    chip.textContent = record.name;
    chip.addEventListener('click', () => {
      activeCategoryFilter = activeCategoryFilter === record.id ? 'all' : record.id;
      renderFilterChips();
      renderCategories();
    });
    chipsContainer.appendChild(chip);
  });
}

function renderEmptyState(grid, { title, message, showReset = false }) {
  grid.innerHTML = `
    <div class="lp-empty">
      <div class="lp-empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${showReset ? '<button type="button" class="lp-empty-btn" id="lpResetFilters">Reset filters</button>' : ''}
    </div>
  `;

  if (showReset) {
    const resetBtn = document.getElementById('lpResetFilters');
    if (resetBtn) resetBtn.addEventListener('click', resetFilters);
  }
}

function buildCourseTagsHtml(courseNames) {
  if (!Array.isArray(courseNames) || !courseNames.length) return '';
  const visible = courseNames.slice(0, 3);
  const remaining = courseNames.length - visible.length;

  const tags = visible
    .map((name) => `<span class="lp-course-tag">${escapeHtml(name)}</span>`)
    .join('');
  const moreTag = remaining > 0
    ? `<span class="lp-course-tag more">+${remaining} more</span>`
    : '';

  return `<div class="lp-course-tags">${tags}${moreTag}</div>`;
}

function renderCategories() {
  const grid = document.getElementById('categoriesGrid');
  if (!grid) return;

  const filtered = categoryRecords.filter((record) => {
    const matchesChip = activeCategoryFilter === 'all' || record.id === activeCategoryFilter;
    return matchesChip && matchesCategorySearch(record, activeSearchQuery);
  });

  updateResultCount(filtered.length, categoryRecords.length);

  if (!filtered.length) {
    renderEmptyState(grid, {
      title: 'No matching learning path',
      message: 'Try a different keyword or reset your filters to view all paths.',
      showReset: true
    });
    return;
  }

  grid.innerHTML = '';
  filtered.forEach((record) => {
    const card = document.createElement('a');
    card.href = `courses.html?category=${encodeURIComponent(record.id)}`;
    card.className = 'category-card lp-cat-card';
    card.style.setProperty('--color-start', record.colors.start);
    card.style.setProperty('--color-end', record.colors.end);

    const safeName = escapeHtml(record.name);
    const safeDesc = escapeHtml(record.description || 'Structured chapters, visual guides, and hands-on practice.');
    const safeIcon = escapeHtml(record.fallbackIcon || record.name.charAt(0).toUpperCase() || 'C');
    const courseLabel = `${record.coursesCount} ${record.coursesCount === 1 ? 'course' : 'courses'}`;
    const iconHtml = record.imageUrl
      ? `<span class="lp-cat-icon has-img${isSvgUrl(record.imageUrl) ? ' is-svg' : ''}" aria-hidden="true"><img src="${escapeHtml(record.imageUrl)}" alt="" loading="lazy" decoding="async" data-fallback="${safeIcon}" onerror="this.parentElement.classList.remove('has-img','is-svg');this.parentElement.textContent=this.dataset.fallback"></span>`
      : `<span class="lp-cat-icon" aria-hidden="true">${safeIcon}</span>`;

    card.innerHTML = `
      <div class="lp-cat-top">
        ${iconHtml}
        <span class="lp-cat-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M7 17L17 7"/><path d="M7 7h10v10"/></svg>
        </span>
      </div>
      <div class="lp-cat-body">
        <h3 class="lp-cat-name">${safeName}</h3>
        <p class="lp-cat-desc">${safeDesc}</p>
      </div>
      ${buildCourseTagsHtml(record.courseNames)}
      <div class="lp-cat-foot">
        <span class="lp-course-count">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
          ${courseLabel}
        </span>
        <span class="lp-explore-label">Explore <span aria-hidden="true">&rarr;</span></span>
      </div>
    `;
    grid.appendChild(card);
  });
}

function setupLearningSearch() {
  const searchForm = document.getElementById('learningSearchForm');
  const searchInput = document.getElementById('learningSearchInput');
  const clearBtn = document.getElementById('learningSearchClear');
  if (!searchForm || !searchInput) return;

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = searchInput.value.trim();
    const target = query ? `courses.html?q=${encodeURIComponent(query)}` : 'courses.html';
    window.location.href = target;
  });

  searchInput.addEventListener('input', () => {
    activeSearchQuery = searchInput.value.trim();
    updateClearButtonVisibility();
    renderCategories();
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      activeSearchQuery = '';
      updateClearButtonVisibility();
      renderCategories();
      searchInput.focus();
    });
  }

  updateClearButtonVisibility();
}

async function loadCategories() {
  const grid = document.getElementById('categoriesGrid');
  if (!grid) return;

  try {
    const snapshot = await getDocs(collection(db, 'learning_categories'));
    const categoryDocs = sortDocsByOrder(snapshot.docs);

    if (!categoryDocs.length) {
      updateResultCount(0, 0);
      renderEmptyState(grid, {
        title: 'No learning paths available yet',
        message: 'Check back soon for newly published categories and courses.'
      });
      return;
    }

    const records = await Promise.all(categoryDocs.map(async (categoryDoc, index) => {
      const cat = categoryDoc.data() || {};
      const coursesSnap = await getDocs(collection(db, `learning_categories/${categoryDoc.id}/courses`));
      const courseDocs = sortDocsByOrder(coursesSnap.docs);
      const courseNames = courseDocs.map((courseDoc) => String(courseDoc.data()?.name || '').trim()).filter(Boolean);

      const rawIcon = String(cat.icon ?? '').trim();
      const rawImg = normalizeImageUrl(cat.imageUrl || cat.thumbnail || '');
      const imageUrl = rawImg || (isHttpUrl(rawIcon) || /^data:image\//i.test(rawIcon) ? normalizeImageUrl(rawIcon) : '');
      const fallbackIcon = (!isHttpUrl(rawIcon) && !/^data:image\//i.test(rawIcon) && rawIcon)
        ? rawIcon
        : (cat.name ? String(cat.name).charAt(0).toUpperCase() : 'C');

      return {
        id: categoryDoc.id,
        order: Number(cat.order ?? index),
        name: cat.name || 'Untitled Category',
        description: cat.description || '',
        icon: fallbackIcon,
        fallbackIcon,
        imageUrl,
        coursesCount: coursesSnap.size,
        courseNames,
        colors: categoryColors[cat.name] || { start: '#2563eb', end: '#0d9488' }
      };
    }));

    categoryRecords = records.sort((a, b) => a.order - b.order);

    const totalCourses = categoryRecords.reduce((sum, record) => sum + record.coursesCount, 0);
    const totalCategoriesEl = document.getElementById('totalCategories');
    const totalCoursesEl = document.getElementById('totalCourses');
    if (totalCategoriesEl) totalCategoriesEl.textContent = String(categoryRecords.length);
    if (totalCoursesEl) totalCoursesEl.textContent = String(totalCourses);

    renderFilterChips();
    renderCategories();
  } catch (error) {
    console.error('Error loading categories:', error);
    updateResultCount(0, 0);
    renderEmptyState(grid, {
      title: 'Could not load learning paths',
      message: error?.message || 'Please check your connection and refresh the page.'
    });
  }
}

const openDrawer = document.getElementById('openDrawer');
const closeDrawer = document.getElementById('closeDrawer');
const drawer = document.getElementById('sideDrawer');
const overlay = document.getElementById('drawerOverlay');

if (openDrawer && drawer && overlay) {
  openDrawer.addEventListener('click', () => {
    drawer.classList.add('open');
    overlay.classList.add('show');
  });
}

if (closeDrawer && drawer && overlay) {
  closeDrawer.addEventListener('click', () => {
    drawer.classList.remove('open');
    overlay.classList.remove('show');
  });
}

if (overlay && drawer) {
  overlay.addEventListener('click', () => {
    drawer.classList.remove('open');
    overlay.classList.remove('show');
  });
}

setupLearningSearch();
loadCategories();

// Initialize reveal animations for footer
import { initRevealAnimations } from './ui.js';
initRevealAnimations();
