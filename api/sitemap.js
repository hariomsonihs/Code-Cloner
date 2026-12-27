const BASE_URL = "https://code-cloner.vercel.app";

const STATIC_PAGES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/articles.html", changefreq: "daily", priority: "0.9" },
  { path: "/learning.html", changefreq: "daily", priority: "0.9" },
  { path: "/courses.html", changefreq: "daily", priority: "0.85" },
  { path: "/snippets.html", changefreq: "daily", priority: "0.9" },
  { path: "/tips.html", changefreq: "daily", priority: "0.9" },
  { path: "/facts.html", changefreq: "daily", priority: "0.9" },
  { path: "/projects.html", changefreq: "daily", priority: "0.9" },
  { path: "/resources.html", changefreq: "daily", priority: "0.9" },
  { path: "/topics.html", changefreq: "weekly", priority: "0.8" },
  { path: "/exercises.html", changefreq: "weekly", priority: "0.8" },
  { path: "/search.html", changefreq: "weekly", priority: "0.75" },
  { path: "/about.html", changefreq: "weekly", priority: "0.85" },
];

function xmlEsc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function makeSlug(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

function toIsoDate(val) {
  if (!val) return null;
  try {
    const d = typeof val.toDate === "function" ? val.toDate() : new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  } catch {
    return null;
  }
}

async function fetchDynamicUrlsViaAdmin() {
  const urls = [];
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return urls;

  const { initializeApp, getApps, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");

  if (!getApps().length) {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    sa.private_key = sa.private_key.replace(/\\n/g, "\n");
    initializeApp({ credential: cert(sa) });
  }

  const db = getFirestore();
  const collections = ["articles", "tips", "facts", "projects", "resources"];

  const snaps = await Promise.all(
    collections.map((col) => db.collection(col).get().catch(() => null))
  );

  collections.forEach((col, i) => {
    const snap = snaps[i];
    if (!snap) return;
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const title = col === "projects" ? data.name || data.title : data.title;
      const slug = makeSlug(title);
      const slugParam = slug ? `&slug=${slug}` : "";
      urls.push({
        loc: `${BASE_URL}/read.html?type=${col}&id=${encodeURIComponent(docSnap.id)}${slugParam}`,
        lastmod: toIsoDate(data.updatedAt || data.createdAt),
        changefreq: "weekly",
        priority: col === "articles" || col === "projects" ? "0.85" : "0.8",
      });
    });
  });

  // Learning categories, courses, topics, exercises
  try {
    const catsSnap = await db.collection("learning_categories").get();
    for (const catDoc of catsSnap.docs) {
      const catId = encodeURIComponent(catDoc.id);
      urls.push({
        loc: `${BASE_URL}/courses.html?category=${catId}`,
        lastmod: toIsoDate(catDoc.data()?.updatedAt || catDoc.data()?.createdAt),
        changefreq: "weekly",
        priority: "0.8",
      });

      const coursesSnap = await db
        .collection(`learning_categories/${catDoc.id}/courses`)
        .get()
        .catch(() => null);
      if (!coursesSnap) continue;

      for (const courseDoc of coursesSnap.docs) {
        const cId = encodeURIComponent(courseDoc.id);
        urls.push({
          loc: `${BASE_URL}/topics.html?category=${catId}&course=${cId}`,
          lastmod: toIsoDate(courseDoc.data()?.updatedAt || courseDoc.data()?.createdAt),
          changefreq: "weekly",
          priority: "0.75",
        });
        urls.push({
          loc: `${BASE_URL}/exercises.html?category=${catId}&course=${cId}`,
          lastmod: toIsoDate(courseDoc.data()?.updatedAt || courseDoc.data()?.createdAt),
          changefreq: "weekly",
          priority: "0.75",
        });
      }
    }
  } catch {
    // Ignore learning hierarchy errors so main content URLs still emit
  }

  return urls;
}

export default async function handler(req, res) {
  let dynamicUrls = [];
  try {
    dynamicUrls = await fetchDynamicUrlsViaAdmin();
  } catch (err) {
    console.warn("Dynamic sitemap fallback:", err.message);
  }

  const allEntries = [
    ...STATIC_PAGES.map((p) => ({
      loc: `${BASE_URL}${p.path}`,
      lastmod: null,
      changefreq: p.changefreq,
      priority: p.priority,
    })),
    ...dynamicUrls,
  ];

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    allEntries
      .map(
        (u) =>
          `  <url>\n` +
          `    <loc>${xmlEsc(u.loc)}</loc>\n` +
          (u.lastmod ? `    <lastmod>${xmlEsc(u.lastmod)}</lastmod>\n` : "") +
          `    <changefreq>${u.changefreq}</changefreq>\n` +
          `    <priority>${u.priority}</priority>\n` +
          `  </url>`
      )
      .join("\n") +
    `\n</urlset>\n`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
}
