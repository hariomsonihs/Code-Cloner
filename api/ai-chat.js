const DEFAULT_MODEL = process.env.OPENROUTER_MODEL || 'openrouter/free';
const FALLBACK_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'qwen/qwen-2.5-72b-instruct:free',
  'openrouter/free'
];
const DEFAULT_REFERER = process.env.OPENROUTER_REFERER || 'https://code-cloner.vercel.app';
const DEFAULT_TITLE = process.env.OPENROUTER_APP_TITLE || 'Code Cloner';

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function stripThinkTags(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim();
}

function stripOuterJsonFence(text) {
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function extractJsonObject(text) {
  if (!text) return null;
  const cleaned = stripOuterJsonFence(stripThinkTags(text));
  const direct = safeJsonParse(cleaned);
  if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct;

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  const sliced = cleaned.slice(start, end + 1);
  const parsed = safeJsonParse(sliced);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
}

function clampText(value, max = 3000) {
  return String(value || '').slice(0, max);
}

function uniqueModels(primary) {
  const list = [primary, ...FALLBACK_MODELS].filter(Boolean);
  return [...new Set(list)];
}

async function callOpenRouter({ apiKey, model, messages }) {
  const body = {
    model,
    temperature: 0.35,
    max_tokens: 1200,
    messages
  };

  // Prevent reasoning models from burning the entire token budget in hidden thinking
  if (model === 'openrouter/free' || /r1|reason|think|nemotron|qwen3/i.test(model)) {
    body.reasoning = { enabled: false };
  }

  const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': DEFAULT_REFERER,
      'X-OpenRouter-Title': DEFAULT_TITLE
    },
    body: JSON.stringify(body)
  });

  const json = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return {
      ok: false,
      error: json?.error?.message || `OpenRouter HTTP ${upstream.status}`
    };
  }

  const msg = json?.choices?.[0]?.message || {};
  const rawContent = stripThinkTags(
    typeof msg.content === 'string'
      ? msg.content
      : Array.isArray(msg.content)
        ? msg.content.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
        : ''
  );

  if (!rawContent) {
    return { ok: false, error: 'Model returned empty content' };
  }

  return { ok: true, rawContent };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET' || req.method === 'HEAD') {
    return res.status(200).json({
      ok: true,
      message: 'CodeCloner AI endpoint is live. Use POST with { message, history, context }.'
    });
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, HEAD, POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'OPENROUTER_API_KEY is not configured'
    });
  }

  try {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) || {} : (req.body || {});
    const userMessage = clampText(body.message, 1500);
    const history = Array.isArray(body.history) ? body.history : [];
    const context = body.context || {};

    if (!userMessage.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const sanitizedHistory = history
      .filter((item) => item && (item.role === 'user' || item.role === 'assistant'))
      .slice(-8)
      .map((item) => ({
        role: item.role,
        content: clampText(item.content, 1200)
      }));

    const contextText = JSON.stringify({
      brand: context.brand || 'CodeCloner AI',
      website: context.website || {},
      developer: context.developer || {},
      userContext: context.userContext || {},
      currentPage: context.currentPage || {},
      courses: Array.isArray(context.courses) ? context.courses.slice(0, 12) : [],
      candidates: Array.isArray(context.candidates) ? context.candidates.slice(0, 10) : []
    });

    const systemPrompt = [
      'You are CodeCloner AI, an expert, friendly programming mentor and platform assistant inside Code Cloner.',
      'You have access to the user\'s real profile, enrolled courses, course progress, reading history, bookmarks, available courses, and matching website/app content in the Context JSON.',
      'Always answer accurately using that Context when the user asks about their progress, enrolled courses, stats, available courses, developer details, or site content.',
      'When the user asks for any programming topic, explanation, roadmap, or coding help:',
      '- Give a clear, well-structured answer in Markdown.',
      '- Use ## or ### headings for sections, numbered steps for roadmaps, and bullet points (- item) for lists.',
      '- Include clean fenced code blocks with language tags (```javascript, ```python, ```java, ```kotlin, ```html, ```css, ```sql, etc.).',
      '- Whenever showing a code example, include a separate ```output block right after showing the exact expected output.',
      '- Use inline `code` for keywords/identifiers and **bold** for key concepts.',
      '- Include relevant links from Context `candidates` or `courses` (or pages like articles.html, learning.html, snippets.html, projects.html, resources.html, profile.html).',
      'Return ONLY a single valid JSON object (no extra text outside JSON):',
      '{"intent":"chat|search|content|learning|progress|developer|website","answer":"rich markdown string","searchQuery":"string","links":[{"label":"string","href":"string"}]}',
      'Never output empty answer text or placeholder errors.'
    ].join(' ');

    const messages = [
      { role: 'system', content: systemPrompt },
      ...sanitizedHistory,
      {
        role: 'user',
        content: `Context: ${contextText}\n\nUser query: ${userMessage}`
      }
    ];

    const modelsToTry = uniqueModels(DEFAULT_MODEL);
    let rawContent = '';
    let lastError = 'OpenRouter request failed';

    for (const model of modelsToTry) {
      const result = await callOpenRouter({ apiKey, model, messages });
      if (result.ok) {
        rawContent = result.rawContent;
        break;
      }
      lastError = result.error;
    }

    if (!rawContent) {
      return res.status(502).json({ error: lastError });
    }

    const parsed = extractJsonObject(rawContent);
    if (!parsed) {
      // Recover cleanly if a model returned truncated JSON instead of exposing raw JSON!
      const cleaned = stripOuterJsonFence(rawContent);
      const ansMatch = cleaned.match(/"answer"\s*:\s*"((?:\\.|[^"\\])*)/);
      if (ansMatch && ansMatch[1]) {
        const recoveredAnswer = ansMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\')
          .trim();
        const links = [];
        const linkRegex = /\{\s*"label"\s*:\s*"((?:\\.|[^"\\])*)"\s*,\s*"href"\s*:\s*"((?:\\.|[^"\\])*)"[^}]*\}/g;
        let lm;
        while ((lm = linkRegex.exec(cleaned)) !== null && links.length < 8) {
          const label = lm[1].replace(/\\"/g, '"').trim();
          const href = lm[2].replace(/\\\//g, '/').trim();
          if (label && href) links.push({ label, href });
        }
        return res.status(200).json({
          intent: 'content',
          answer: recoveredAnswer,
          searchQuery: '',
          links
        });
      }

      // Model responded with helpful plain Markdown instead of JSON — still serve it cleanly!
      return res.status(200).json({
        intent: 'chat',
        answer: rawContent,
        searchQuery: '',
        links: []
      });
    }

    const intent = String(parsed.intent || 'chat');
    const answer = String(parsed.answer || '').trim() || rawContent;
    const searchQuery = String(parsed.searchQuery || '').trim();
    const links = Array.isArray(parsed.links)
      ? parsed.links
          .map((item) => ({
            label: String(item?.label || '').trim(),
            href: String(item?.href || '').trim()
          }))
          .filter((item) => item.label && item.href)
          .slice(0, 8)
      : [];

    return res.status(200).json({ intent, answer, searchQuery, links });
  } catch (error) {
    console.error('ai-chat error:', error);
    return res.status(500).json({ error: 'AI request failed' });
  }
}
