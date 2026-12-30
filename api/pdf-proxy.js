const MAX_PDF_BYTES = 4_200_000; // Stay safely under Vercel serverless response limit (~4.5 MB)
const MAX_REDIRECTS = 8;
const FETCH_TIMEOUT_MS = 25_000;

function extractDriveFileId(rawUrl) {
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

function isDisallowedHost(hostname) {
  const host = String(hostname || '').toLowerCase().trim();
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::1' || host === '[::1]') return true;

  // Block private/link-local IPv4 ranges (basic SSRF defense)
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return !isDisallowedHost(parsed.hostname);
  } catch {
    return false;
  }
}

function candidateUrls(rawUrl) {
  const url = String(rawUrl || '').trim();
  const driveId = extractDriveFileId(url);
  if (driveId) {
    const lower = url.toLowerCase();
    const list = [];
    if (lower.includes('docs.google.com/document/')) {
      list.push(`https://docs.google.com/document/d/${driveId}/export?format=pdf`);
    } else if (lower.includes('docs.google.com/presentation/')) {
      list.push(`https://docs.google.com/presentation/d/${driveId}/export/pdf`);
    }
    list.push(`https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`);
    list.push(`https://drive.google.com/uc?export=download&id=${driveId}&confirm=t`);
    list.push(`https://drive.google.com/uc?export=download&id=${driveId}`);
    return [...new Set(list)];
  }
  return [url];
}

function extractDriveConfirmUrl(html, fileId) {
  const actionMatch = html.match(/action="([^"]*usercontent\.google\.com\/download[^"]*)"/i);
  if (actionMatch && actionMatch[1]) {
    const base = actionMatch[1].replace(/&amp;/g, '&');
    const idVal = html.match(/name="id"\s+value="([^"]+)"/i)?.[1] || fileId;
    const confirmVal = html.match(/name="confirm"\s+value="([^"]+)"/i)?.[1] || 't';
    const uuidVal = html.match(/name="uuid"\s+value="([^"]+)"/i)?.[1];
    const params = [];
    if (idVal) params.push(`id=${encodeURIComponent(idVal)}`);
    params.push('export=download');
    params.push(`confirm=${encodeURIComponent(confirmVal)}`);
    if (uuidVal) params.push(`uuid=${encodeURIComponent(uuidVal)}`);
    return `${base}${base.includes('?') ? '&' : '?'}${params.join('&')}`;
  }

  const hrefMatch = html.match(/href="([^"]*confirm=[^"]+)"/i);
  if (hrefMatch && hrefMatch[1]) {
    let found = hrefMatch[1].replace(/&amp;/g, '&');
    if (found.startsWith('/')) found = `https://drive.google.com${found}`;
    return found;
  }

  const token = html.match(/confirm=([0-9A-Za-z_]+)/)?.[1];
  if (token && fileId) {
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=${encodeURIComponent(token)}`;
  }

  return '';
}

function mergeCookies(jar, setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders)) return;
  for (const header of setCookieHeaders) {
    const firstPart = String(header || '').split(';')[0];
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      jar.set(firstPart.slice(0, eqIdx).trim(), firstPart.slice(eqIdx + 1).trim());
    }
  }
}

function cookieHeader(jar) {
  if (!jar.size) return '';
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function bufferHasPdfHeader(buf) {
  if (!buf || buf.length < 5) return false;
  const slice = buf.subarray(0, Math.min(buf.length, 1024)).toString('latin1');
  return slice.includes('%PDF-');
}

async function fetchPdfAttempt(startUrl, fileId, jar) {
  let currentUrl = startUrl;
  for (let i = 0; i < MAX_REDIRECTS; i++) {
    if (!isSafeHttpUrl(currentUrl)) {
      return { ok: false, status: 400, error: 'Blocked unsafe redirect URL.' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response;
    try {
      const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/pdf,application/octet-stream,*/*'
      };
      const cookies = cookieHeader(jar);
      if (cookies) headers.Cookie = cookies;

      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const setCookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
    mergeCookies(jar, setCookies);

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        return { ok: false, status: 502, error: 'Broken redirect from PDF host.' };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: response.status === 403 || response.status === 401
          ? 'Access denied. Set Google Drive sharing to "Anyone with the link" (Viewer).'
          : `Source returned HTTP ${response.status}.`
      };
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_PDF_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PDF_TOO_LARGE',
        error: 'This PDF is larger than 4 MB. Opening preview fallback.'
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > MAX_PDF_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PDF_TOO_LARGE',
        error: 'This PDF is larger than 4 MB. Opening preview fallback.'
      };
    }

    const buf = Buffer.from(arrayBuf);
    if (bufferHasPdfHeader(buf)) {
      return { ok: true, buffer: buf };
    }

    if (contentType.includes('text/html') || buf.subarray(0, 512).toString('latin1').toLowerCase().includes('<html')) {
      const html = buf.toString('utf8');
      const confirmUrl = extractDriveConfirmUrl(html, fileId);
      if (confirmUrl && confirmUrl !== currentUrl) {
        return { ok: false, retryUrl: confirmUrl };
      }
      return {
        ok: false,
        status: 422,
        error: 'Google Drive returned a web page instead of a PDF. Make sure sharing is set to "Anyone with the link" (Viewer).'
      };
    }

    return { ok: false, status: 422, error: 'Linked file is not a valid PDF document.' };
  }

  return { ok: false, status: 502, error: 'Too many redirects while fetching PDF.' };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawUrl = String(req.query?.url || '').trim();
  if (!rawUrl || !isSafeHttpUrl(rawUrl)) {
    return res.status(400).json({ error: 'Please provide a valid public https:// PDF or Google Drive link.' });
  }

  const fileId = extractDriveFileId(rawUrl);
  const candidates = candidateUrls(rawUrl);
  const jar = new Map();
  let lastError = { status: 502, error: 'Unable to fetch PDF from source.' };

  for (const candidate of candidates) {
    try {
      const first = await fetchPdfAttempt(candidate, fileId, jar);
      if (first.ok) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).send(first.buffer);
      }

      if (first.retryUrl) {
        const second = await fetchPdfAttempt(first.retryUrl, fileId, jar);
        if (second.ok) {
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', 'inline');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.status(200).send(second.buffer);
        }
        lastError = second;
      } else {
        lastError = first;
        if (first.code === 'PDF_TOO_LARGE') break;
      }
    } catch (error) {
      lastError = {
        status: error?.name === 'AbortError' ? 504 : 502,
        error: error?.name === 'AbortError' ? 'Timed out fetching PDF.' : 'Failed to connect to PDF source.'
      };
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(lastError.status || 502).json({
    error: lastError.error || 'Unable to load PDF.',
    code: lastError.code || 'PDF_FETCH_FAILED'
  });
}
