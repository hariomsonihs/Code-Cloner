/**
 * Offline, zero-dependency auto-detecting syntax highlighter for Code Cloner Web.
 * Works identically inside light DOM AND Shadow DOM (custom HTML/CSS posts).
 * Supports: Kotlin, Java, XML, HTML, CSS, JavaScript, TypeScript, JSON, Python,
 * SQL, Bash/Shell, C, C++, C#, Dart, Go, Rust, PHP, YAML.
 */

const EXT_LANG_MAP = {
  kt: 'kotlin',
  kts: 'kotlin',
  java: 'java',
  xml: 'xml',
  svg: 'xml',
  xsd: 'xml',
  plist: 'xml',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  py: 'python',
  sql: 'sql',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  dart: 'dart',
  go: 'go',
  rs: 'rust',
  php: 'php',
  yml: 'yaml',
  yaml: 'yaml',
  gradle: 'kotlin'
};

const LANG_ALIASES = {
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  kt: 'kotlin',
  kts: 'kotlin',
  kotlin: 'kotlin',
  java: 'java',
  xml: 'xml',
  svg: 'xml',
  html: 'html',
  htm: 'html',
  markup: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  json: 'json',
  py: 'python',
  python: 'python',
  sql: 'sql',
  sh: 'bash',
  bash: 'bash',
  shell: 'bash',
  zsh: 'bash',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cs: 'csharp',
  csharp: 'csharp',
  dart: 'dart',
  go: 'go',
  golang: 'go',
  rs: 'rust',
  rust: 'rust',
  php: 'php',
  yml: 'yaml',
  yaml: 'yaml'
};

const LANG_LABELS = {
  kotlin: 'KOTLIN',
  java: 'JAVA',
  xml: 'XML',
  html: 'HTML',
  css: 'CSS',
  javascript: 'JS',
  typescript: 'TS',
  json: 'JSON',
  python: 'PYTHON',
  sql: 'SQL',
  bash: 'SHELL',
  c: 'C',
  cpp: 'C++',
  csharp: 'C#',
  dart: 'DART',
  go: 'GO',
  rust: 'RUST',
  php: 'PHP',
  yaml: 'YAML',
  plaintext: 'CODE'
};

const KEYWORDS = {
  kotlin: new Set([
    'package', 'import', 'class', 'interface', 'object', 'data', 'sealed', 'enum', 'annotation',
    'fun', 'val', 'var', 'const', 'lateinit', 'by', 'override', 'open', 'abstract', 'final',
    'private', 'protected', 'public', 'internal', 'companion', 'init', 'constructor', 'suspend',
    'inline', 'noinline', 'crossinline', 'reified', 'operator', 'infix', 'tailrec', 'vararg',
    'if', 'else', 'when', 'for', 'while', 'do', 'return', 'break', 'continue', 'throw', 'try',
    'catch', 'finally', 'in', 'is', 'as', 'this', 'super', 'null', 'true', 'false', 'typeof', 'it'
  ]),
  java: new Set([
    'package', 'import', 'public', 'private', 'protected', 'static', 'final', 'abstract', 'class',
    'interface', 'enum', 'extends', 'implements', 'new', 'this', 'super', 'void', 'return', 'if',
    'else', 'switch', 'case', 'default', 'for', 'while', 'do', 'break', 'continue', 'try', 'catch',
    'finally', 'throw', 'throws', 'synchronized', 'volatile', 'transient', 'native', 'instanceof',
    'boolean', 'byte', 'char', 'short', 'int', 'long', 'float', 'double', 'true', 'false', 'null', 'var'
  ]),
  javascript: new Set([
    'import', 'export', 'from', 'default', 'const', 'let', 'var', 'function', 'return', 'if',
    'else', 'switch', 'case', 'for', 'while', 'do', 'break', 'continue', 'try', 'catch', 'finally',
    'throw', 'new', 'this', 'super', 'class', 'extends', 'static', 'async', 'await', 'yield',
    'typeof', 'instanceof', 'in', 'of', 'delete', 'void', 'null', 'undefined', 'true', 'false', 'of'
  ]),
  typescript: new Set([
    'import', 'export', 'from', 'default', 'const', 'let', 'var', 'function', 'return', 'if',
    'else', 'switch', 'case', 'for', 'while', 'do', 'break', 'continue', 'try', 'catch', 'finally',
    'throw', 'new', 'this', 'super', 'class', 'extends', 'implements', 'interface', 'type', 'enum',
    'namespace', 'public', 'private', 'protected', 'readonly', 'abstract', 'static', 'async',
    'await', 'yield', 'as', 'is', 'keyof', 'typeof', 'instanceof', 'in', 'of', 'null', 'undefined',
    'true', 'false', 'never', 'unknown', 'any', 'void', 'string', 'number', 'boolean', 'object'
  ]),
  python: new Set([
    'def', 'class', 'import', 'from', 'as', 'return', 'yield', 'if', 'elif', 'else', 'for', 'while',
    'break', 'continue', 'pass', 'try', 'except', 'finally', 'raise', 'with', 'lambda', 'and', 'or',
    'not', 'in', 'is', 'True', 'False', 'None', 'async', 'await', 'global', 'nonlocal', 'assert', 'del', 'self'
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
    'TABLE', 'DROP', 'ALTER', 'ADD', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'FULL', 'ON',
    'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'LIKE', 'BETWEEN', 'GROUP', 'BY', 'ORDER',
    'ASC', 'DESC', 'LIMIT', 'OFFSET', 'HAVING', 'DISTINCT', 'UNION', 'ALL', 'PRIMARY', 'KEY',
    'FOREIGN', 'REFERENCES', 'INDEX', 'DEFAULT', 'UNIQUE', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
    'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'EXISTS', 'IF', 'INT', 'INTEGER', 'VARCHAR', 'TEXT', 'BOOLEAN'
  ]),
  bash: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case', 'esac',
    'function', 'return', 'exit', 'export', 'local', 'source', 'echo', 'cd', 'ls', 'mkdir', 'rm',
    'cp', 'mv', 'cat', 'grep', 'sed', 'awk', 'curl', 'wget', 'chmod', 'chown', 'sudo', 'git',
    'npm', 'npx', 'node', 'yarn', 'pnpm', 'python', 'python3', 'pip', 'adb', 'gradle', 'gradlew',
    'docker', 'true', 'false'
  ]),
  c: new Set([
    'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum',
    'extern', 'float', 'for', 'goto', 'if', 'int', 'long', 'register', 'return', 'short', 'signed',
    'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned', 'void', 'volatile', 'while',
    'NULL', 'true', 'false', 'include', 'define'
  ]),
  cpp: new Set([
    'auto', 'bool', 'break', 'case', 'catch', 'char', 'class', 'const', 'constexpr', 'continue',
    'default', 'delete', 'do', 'double', 'else', 'enum', 'explicit', 'extern', 'false', 'float',
    'for', 'friend', 'if', 'inline', 'int', 'long', 'namespace', 'new', 'noexcept', 'nullptr',
    'operator', 'override', 'private', 'protected', 'public', 'return', 'short', 'signed', 'sizeof',
    'static', 'struct', 'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename',
    'unsigned', 'using', 'virtual', 'void', 'while', 'std', 'include', 'define'
  ]),
  csharp: new Set([
    'using', 'namespace', 'public', 'private', 'protected', 'internal', 'static', 'readonly',
    'const', 'class', 'struct', 'interface', 'record', 'enum', 'new', 'this', 'base', 'void',
    'return', 'if', 'else', 'switch', 'case', 'default', 'for', 'foreach', 'in', 'while', 'do',
    'break', 'continue', 'try', 'catch', 'finally', 'throw', 'async', 'await', 'var', 'null',
    'true', 'false', 'string', 'int', 'bool', 'double', 'float', 'object', 'override', 'virtual', 'abstract'
  ]),
  dart: new Set([
    'import', 'export', 'library', 'part', 'class', 'extends', 'implements', 'with', 'mixin',
    'abstract', 'final', 'const', 'var', 'late', 'static', 'void', 'dynamic', 'required', 'override',
    'if', 'else', 'switch', 'case', 'default', 'for', 'in', 'while', 'do', 'break', 'continue',
    'return', 'try', 'catch', 'finally', 'throw', 'async', 'await', 'yield', 'new', 'this', 'super',
    'null', 'true', 'false', 'bool', 'int', 'double', 'String', 'List', 'Map', 'Set', 'Widget', 'BuildContext'
  ]),
  go: new Set([
    'package', 'import', 'func', 'var', 'const', 'type', 'struct', 'interface', 'map', 'chan',
    'if', 'else', 'switch', 'case', 'default', 'for', 'range', 'break', 'continue', 'return',
    'go', 'defer', 'select', 'fallthrough', 'nil', 'true', 'false', 'string', 'int', 'int64',
    'float64', 'bool', 'byte', 'rune', 'error', 'make', 'new', 'len', 'cap', 'append'
  ]),
  rust: new Set([
    'fn', 'let', 'mut', 'const', 'pub', 'use', 'mod', 'struct', 'enum', 'trait', 'impl', 'for',
    'in', 'while', 'loop', 'if', 'else', 'match', 'return', 'break', 'continue', 'async', 'await',
    'move', 'ref', 'self', 'Self', 'super', 'crate', 'where', 'as', 'true', 'false', 'Some', 'None',
    'Ok', 'Err', 'Option', 'Result', 'Vec', 'String', 'str', 'i32', 'i64', 'u32', 'u64', 'f64', 'bool'
  ]),
  php: new Set([
    'php', 'echo', 'print', 'function', 'class', 'interface', 'trait', 'extends', 'implements',
    'public', 'private', 'protected', 'static', 'final', 'abstract', 'const', 'new', 'return',
    'if', 'else', 'elseif', 'switch', 'case', 'default', 'for', 'foreach', 'as', 'while', 'do',
    'break', 'continue', 'try', 'catch', 'finally', 'throw', 'namespace', 'use', 'true', 'false',
    'null', 'array', 'match', 'fn'
  ]),
  css: new Set([
    'important', 'media', 'keyframes', 'supports', 'import', 'from', 'to', 'not', 'and', 'only'
  ])
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function getLanguageLabel(lang) {
  const key = LANG_ALIASES[String(lang || '').toLowerCase()] || String(lang || '').toLowerCase();
  return LANG_LABELS[key] || (key ? key.toUpperCase() : 'CODE');
}

function normalizeHint(hint) {
  const raw = String(hint || '').trim().toLowerCase();
  if (!raw) return '';
  const langMatch = raw.match(/(?:^|\s)(?:language|lang)-([a-z0-9+#-]+)/i);
  if (langMatch) {
    const mapped = LANG_ALIASES[langMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  const directAlias = LANG_ALIASES[raw];
  if (directAlias) return directAlias;
  const extMatch = raw.match(/\.([a-z0-9]+)(?:\s|$)/i);
  if (extMatch) {
    const mapped = EXT_LANG_MAP[extMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  return '';
}

export function detectLanguage(code, hint = '') {
  const hinted = normalizeHint(hint);
  if (hinted && hinted !== 'plaintext' && hinted !== 'none' && hinted !== 'text') {
    return hinted;
  }

  const text = String(code || '').trim();
  if (!text) return 'plaintext';

  // PHP
  if (/<\?php\b/i.test(text)) return 'php';

  // HTML vs XML
  if (/^<!doctype\s+html/i.test(text) || /<(html|head|body|script|style|section|article|main|header|footer|div|span|button|input|form|h[1-6]|p|ul|li|table|canvas)\b[^>]*>/i.test(text)) {
    if (!/\bxmlns:android\b|\bandroid:[a-z_]+\s*=|<\?xml\b/i.test(text)) {
      return 'html';
    }
  }
  if (/^\s*<\?xml\b/i.test(text) || /\bxmlns(?::\w+)?\s*=/.test(text) || /\bandroid:[a-z_]+\s*=/.test(text) || /^<[A-Za-z_][\w.:-]*(\s+[\w.:-]+="[^"]*")*\s*\/?>/.test(text)) {
    return 'xml';
  }

  // JSON
  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    if (/"[^"]+"\s*:\s*/.test(text)) {
      try {
        JSON.parse(text);
        return 'json';
      } catch {
        if (!/\b(fun|function|class|const|let|var|public|private)\b/.test(text)) {
          return 'json';
        }
      }
    }
  }

  // Bash / Shell
  if (/^#!\/(usr\/)?bin\/(env\s+)?(ba|z)?sh\b/.test(text) ||
      /^(sudo\s+|git\s+|npm\s+|npx\s+|yarn\s+|pip3?\s+|adb\s+|\.\/gradlew\s+|gradle\s+|docker\s+|mkdir\s+|chmod\s+|curl\s+|cd\s+)/m.test(text)) {
    return 'bash';
  }

  // SQL
  if (/\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i.test(text)) {
    return 'sql';
  }

  // Kotlin (strong markers first, so System.out.println stays Java)
  if (/@Composable\b|\b(fun\s+\w+|val\s+\w+|data\s+class\b|sealed\s+(class|interface)\b|suspend\s+fun\b|companion\s+object\b|lateinit\s+var\b|object\s+\w+\s*[:{])/m.test(text)) {
    return 'kotlin';
  }

  // Dart / Flutter
  if (/\b(StatelessWidget|StatefulWidget|BuildContext|Widget\s+build\s*\(|package:flutter)\b/.test(text)) {
    return 'dart';
  }

  // Rust
  if (/\b(fn\s+\w+\s*\(|let\s+mut\s+|println!\s*\(|impl\b.*\{|Option<|Result<)/.test(text)) {
    return 'rust';
  }

  // Go
  if (/\bpackage\s+main\b|\bfunc\s+\w+\s*\(|\bfmt\.Print|\b:=\b/.test(text)) {
    return 'go';
  }

  // C#
  if (/\busing\s+System\b|\bConsole\.Write(Line)?\b|\bnamespace\s+[\w.]+\s*\{/.test(text)) {
    return 'csharp';
  }

  // C++ / C
  if (/#include\s*<iostream>|\bstd::|\bcout\s*<<|\bnullptr\b|\btemplate\s*</.test(text)) {
    return 'cpp';
  }
  if (/#include\s*<stdio\.h>|#include\s*<stdlib\.h>|\bprintf\s*\(|\bscanf\s*\(|\bmalloc\s*\(/.test(text)) {
    return 'c';
  }

  // Java
  if (/\b(public|private|protected)\s+(static\s+|final\s+|abstract\s+)*(class|interface|enum|void)\b|\bSystem\.out\.print|\bpublic\s+static\s+void\s+main\b|@Override\b|\bextends\s+[A-Z]\w*|\bimplements\s+[A-Z]\w*/.test(text)) {
    return 'java';
  }

  // Standalone println(...) after ruling out Java
  if (/\bprintln\s*\(/.test(text)) {
    return 'kotlin';
  }

  // Python
  if (/^\s*(def\s+\w+\s*\(|class\s+\w+.*:|from\s+[\w.]+\s+import\s+|if\s+__name__\s*==|elif\s+)/m.test(text) || /\bprint\s*\(/.test(text) && !/;$/m.test(text)) {
    return 'python';
  }

  // TypeScript vs JavaScript (check before CSS so `interface User { name: string; }` isn't misread as CSS)
  if (/\b(interface\s+[A-Z]\w*|type\s+[A-Z]\w*\s*=|:\s*(string|number|boolean|any|unknown|void|never)\b|as\s+const\b)/.test(text)) {
    return 'typescript';
  }
  if (/\b(const|let|var|function|export\s+(default|const|function)|import\s+.*\s+from\s+|console\.log|document\.|window\.)\b|=>/.test(text)) {
    return 'javascript';
  }

  // CSS
  if (/(:root|@media|@keyframes)\b/.test(text) || (/^[.#]?[a-zA-Z][\w\s.,:#>~\-+*\[\]="']*\s*\{[\s\S]*:[^{};]+;[\s\S]*\}/m.test(text) && !/\b(function|const|let|var|class|interface|type|export|import|return|public|fun|def)\b/.test(text))) {
    return 'css';
  }

  // YAML
  if (/^[a-zA-Z0-9_-]+:\s+.+$/m.test(text) && !/[{};]/.test(text)) {
    return 'yaml';
  }

  return 'plaintext';
}

function wrapTok(cls, text) {
  return `<span class="cc-tok-${cls}">${escapeHtml(text)}</span>`;
}

function highlightMarkup(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    // Comment <!-- ... -->
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4);
      const stop = end === -1 ? n : end + 3;
      out += wrapTok('comment', code.slice(i, stop));
      i = stop;
      continue;
    }
    // Tag or declaration
    if (code[i] === '<') {
      const isDecl = code.startsWith('<?', i) || code.startsWith('<!', i);
      const gt = code.indexOf('>', i + 1);
      if (gt === -1) {
        out += escapeHtml(code.slice(i));
        break;
      }
      const chunk = code.slice(i, gt + 1);
      if (isDecl) {
        out += wrapTok('ann', chunk);
      } else {
        out += highlightTag(chunk);
      }
      i = gt + 1;
      continue;
    }
    const nextLt = code.indexOf('<', i);
    const stop = nextLt === -1 ? n : nextLt;
    out += escapeHtml(code.slice(i, stop));
    i = stop;
  }
  return out;
}

function highlightTag(tagChunk) {
  // e.g. <LinearLayout xmlns:android="..." android:id="@+id/foo">
  let out = '';
  const m = tagChunk.match(/^(<\/?)([A-Za-z_][\w.:-]*)([\s\S]*?)(\/?>)$/);
  if (!m) return wrapTok('tag', tagChunk);
  out += wrapTok('punct', m[1]);
  out += wrapTok('tag', m[2]);
  const attrs = m[3];
  const close = m[4];
  let idx = 0;
  const attrRe = /([\w.:-]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)|(\s+)|([^\s]+)/g;
  let am;
  while ((am = attrRe.exec(attrs)) !== null) {
    if (am[1]) {
      out += wrapTok('attr', am[1]);
      out += wrapTok('punct', am[2]);
      out += wrapTok('string', am[3]);
    } else {
      out += escapeHtml(am[0]);
    }
    idx = attrRe.lastIndex;
  }
  if (idx < attrs.length) out += escapeHtml(attrs.slice(idx));
  out += wrapTok('punct', close);
  return out;
}

function highlightCss(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    if (code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      out += wrapTok('comment', code.slice(i, stop));
      i = stop;
      continue;
    }
    const ch = code[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < n && code[j] !== ch) {
        if (code[j] === '\\') j++;
        j++;
      }
      const stop = Math.min(n, j + 1);
      out += wrapTok('string', code.slice(i, stop));
      i = stop;
      continue;
    }
    if (ch === '@') {
      const m = code.slice(i).match(/^@[a-zA-Z-]+/);
      if (m) {
        out += wrapTok('keyword', m[0]);
        i += m[0].length;
        continue;
      }
    }
    if (ch === '{') {
      // Property block until matching }
      out += wrapTok('punct', '{');
      i++;
      continue;
    }
    if (ch === '}' || ch === ';' || ch === '(' || ch === ')' || ch === ',') {
      out += wrapTok('punct', ch);
      i++;
      continue;
    }
    // CSS property (--var or word followed by :)
    const propMatch = code.slice(i).match(/^(--?[a-zA-Z][\w-]*)(\s*)(:)/);
    if (propMatch) {
      out += wrapTok('prop', propMatch[1]) + escapeHtml(propMatch[2]) + wrapTok('punct', propMatch[3]);
      i += propMatch[0].length;
      continue;
    }
    // Hex color
    const hexMatch = code.slice(i).match(/^#[0-9a-fA-F]{3,8}\b/);
    if (hexMatch) {
      out += wrapTok('num', hexMatch[0]);
      i += hexMatch[0].length;
      continue;
    }
    // Number with unit
    const numMatch = code.slice(i).match(/^\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms|deg|fr)?\b/);
    if (numMatch) {
      out += wrapTok('num', numMatch[0]);
      i += numMatch[0].length;
      continue;
    }
    // Selector class/id
    const selMatch = code.slice(i).match(/^[.#][a-zA-Z_][\w-]*/);
    if (selMatch) {
      out += wrapTok('type', selMatch[0]);
      i += selMatch[0].length;
      continue;
    }
    // Function name like var( or rgb(
    const fnMatch = code.slice(i).match(/^[a-zA-Z-]+(?=\s*\()/);
    if (fnMatch) {
      out += wrapTok('func', fnMatch[0]);
      i += fnMatch[0].length;
      continue;
    }
    out += escapeHtml(ch);
    i++;
  }
  return out;
}

function highlightJson(code) {
  let out = '';
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(\btrue\b|\bfalse\b|\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\],:])/g;
  let last = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    if (m.index > last) out += escapeHtml(code.slice(last, m.index));
    if (m[1]) {
      if (m[2]) {
        out += wrapTok('prop', m[1]) + wrapTok('punct', m[2]);
      } else {
        out += wrapTok('string', m[1]);
      }
    } else if (m[3]) {
      out += wrapTok('keyword', m[3]);
    } else if (m[4]) {
      out += wrapTok('num', m[4]);
    } else if (m[5]) {
      out += wrapTok('punct', m[5]);
    }
    last = re.lastIndex;
  }
  if (last < code.length) out += escapeHtml(code.slice(last));
  return out;
}

function highlightYaml(code) {
  return code
    .split('\n')
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('#')) return wrapTok('comment', line);
      const m = line.match(/^(\s*-?\s*)([a-zA-Z0-9_.-]+)(\s*:\s*)([\s\S]*)$/);
      if (!m) return escapeHtml(line);
      const val = m[4];
      let valHtml = escapeHtml(val);
      if (/^(true|false|null|~)$/i.test(val.trim())) valHtml = wrapTok('keyword', val);
      else if (/^-?\d+(?:\.\d+)?$/.test(val.trim())) valHtml = wrapTok('num', val);
      else if (/^["'].*["']$/.test(val.trim())) valHtml = wrapTok('string', val);
      else if (val.trim()) valHtml = wrapTok('string', val);
      return escapeHtml(m[1]) + wrapTok('prop', m[2]) + wrapTok('punct', m[3]) + valHtml;
    })
    .join('\n');
}

function highlightGeneric(code, lang) {
  const kwSet = KEYWORDS[lang] || KEYWORDS.javascript;
  const isSql = lang === 'sql';
  const hasHashComment = lang === 'python' || lang === 'bash';
  const hasSlashComment = lang !== 'python' && lang !== 'sql';
  const hasDashComment = lang === 'sql';
  const hasPreprocessor = lang === 'c' || lang === 'cpp';

  let out = '';
  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i];

    // Block comment /* ... */
    if (hasSlashComment && code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      out += wrapTok('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Line comment //
    if (hasSlashComment && code.startsWith('//', i)) {
      const end = code.indexOf('\n', i + 2);
      const stop = end === -1 ? n : end;
      out += wrapTok('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // SQL -- comment
    if (hasDashComment && code.startsWith('--', i)) {
      const end = code.indexOf('\n', i + 2);
      const stop = end === -1 ? n : end;
      out += wrapTok('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Hash comment (#) for Python / Bash, or preprocessor (#include) for C/C++
    if (ch === '#') {
      if (hasHashComment) {
        if (i === 0 && code.startsWith('#!', i)) {
          const end = code.indexOf('\n', i);
          const stop = end === -1 ? n : end;
          out += wrapTok('ann', code.slice(i, stop));
          i = stop;
          continue;
        }
        const end = code.indexOf('\n', i);
        const stop = end === -1 ? n : end;
        out += wrapTok('comment', code.slice(i, stop));
        i = stop;
        continue;
      }
      if (hasPreprocessor) {
        const m = code.slice(i).match(/^#\s*[a-zA-Z]+/);
        if (m) {
          out += wrapTok('ann', m[0]);
          i += m[0].length;
          continue;
        }
      }
    }

    // Python triple-quoted string
    if (lang === 'python' && (code.startsWith('"""', i) || code.startsWith("'''", i))) {
      const q = code.slice(i, i + 3);
      const end = code.indexOf(q, i + 3);
      const stop = end === -1 ? n : end + 3;
      out += wrapTok('string', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Strings: ", ', `
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n && code[j] !== ch) {
        if (code[j] === '\\') j++;
        if (code[j] === '\n' && ch !== '`') break;
        j++;
      }
      const stop = j < n && code[j] === ch ? j + 1 : j;
      out += wrapTok('string', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Annotations (@Override, @Composable, @decorator)
    if (ch === '@') {
      const m = code.slice(i).match(/^@[A-Za-z_][\w.]*/);
      if (m) {
        out += wrapTok('ann', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // PHP / Bash variable ($var)
    if (ch === '$' && (lang === 'php' || lang === 'bash')) {
      const m = code.slice(i).match(/^\$[A-Za-z_]\w*/);
      if (m) {
        out += wrapTok('prop', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // Number
    if ((ch >= '0' && ch <= '9')) {
      const m = code.slice(i).match(/^(?:0x[0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[fFdDlL]?)\b/);
      if (m) {
        out += wrapTok('num', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // Identifier / keyword / type / function
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const m = code.slice(i).match(/^[A-Za-z_]\w*/);
      if (m) {
        const word = m[0];
        const nextIdx = i + word.length;
        let look = nextIdx;
        while (look < n && (code[look] === ' ' || code[look] === '\t')) look++;

        if (kwSet.has(isSql ? word.toUpperCase() : word)) {
          out += wrapTok('keyword', word);
        } else if (code[look] === '(') {
          out += wrapTok('func', word);
        } else if (word[0] >= 'A' && word[0] <= 'Z' && /[a-z]/.test(word)) {
          out += wrapTok('type', word);
        } else {
          out += escapeHtml(word);
        }
        i = nextIdx;
        continue;
      }
    }

    // Operators / punctuation
    if ('{}[]();,.'.includes(ch)) {
      out += wrapTok('punct', ch);
      i++;
      continue;
    }
    if ('+-*/%=<>!&|?:'.includes(ch)) {
      out += wrapTok('op', ch);
      i++;
      continue;
    }

    out += escapeHtml(ch);
    i++;
  }

  return out;
}

export function highlightCodeToHtml(code, lang = 'plaintext') {
  const src = String(code ?? '');
  const normalized = LANG_ALIASES[String(lang || '').toLowerCase()] || 'plaintext';
  if (normalized === 'xml' || normalized === 'html') return highlightMarkup(src);
  if (normalized === 'css') return highlightCss(src);
  if (normalized === 'json') return highlightJson(src);
  if (normalized === 'yaml') return highlightYaml(src);
  if (normalized === 'plaintext') return escapeHtml(src);
  return highlightGeneric(src, normalized);
}

/**
 * VS Code Dark+ theme (default) + crisp GitHub Light fallback (.cc-syntax-light)
 * for any custom HTML <pre> block that uses a light background.
 */
export function getSyntaxThemeCss() {
  return `
    /* Code Cloner Auto Syntax Theme (VS Code Dark+) */
    .cc-tok-comment { color: #6a9955; font-style: italic; }
    .cc-tok-string  { color: #ce9178; }
    .cc-tok-keyword { color: #c586c0; font-weight: 600; }
    .cc-tok-type    { color: #4ec9b0; }
    .cc-tok-func    { color: #dcdcaa; }
    .cc-tok-num     { color: #b5cea8; }
    .cc-tok-tag     { color: #569cd6; }
    .cc-tok-attr    { color: #9cdcfe; }
    .cc-tok-prop    { color: #9cdcfe; }
    .cc-tok-ann     { color: #ffd166; }
    .cc-tok-op      { color: #d4d4d4; }
    .cc-tok-punct   { color: #94a3b8; }

    /* Automatic Light-BG fallback for custom light code blocks */
    .cc-syntax-light .cc-tok-comment { color: #6a737d; font-style: italic; }
    .cc-syntax-light .cc-tok-string  { color: #032f62; }
    .cc-syntax-light .cc-tok-keyword { color: #d73a49; font-weight: 600; }
    .cc-syntax-light .cc-tok-type    { color: #6f42c1; }
    .cc-syntax-light .cc-tok-func    { color: #005cc5; }
    .cc-syntax-light .cc-tok-num     { color: #005cc5; }
    .cc-syntax-light .cc-tok-tag     { color: #22863a; }
    .cc-syntax-light .cc-tok-attr    { color: #6f42c1; }
    .cc-syntax-light .cc-tok-prop    { color: #005cc5; }
    .cc-syntax-light .cc-tok-ann     { color: #b08800; }
    .cc-syntax-light .cc-tok-op      { color: #24292e; }
    .cc-syntax-light .cc-tok-punct   { color: #57606a; }

    pre.cc-syntax-dark {
      background: #0d1117 !important;
      color: #e6edf3 !important;
      border-color: rgba(148, 163, 184, 0.2) !important;
    }
    pre.cc-syntax-dark code {
      background: transparent !important;
      color: inherit !important;
      text-shadow: none !important;
    }
    .cc-lang-badge {
      position: absolute;
      top: 8px;
      left: 12px;
      padding: 2px 7px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      font-family: 'Fira Code', 'Roboto Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #93c5fd;
      background: rgba(59, 130, 246, 0.16);
      border: 1px solid rgba(96, 165, 250, 0.28);
      border-radius: 5px;
      text-transform: uppercase;
      pointer-events: none;
      user-select: none;
      z-index: 2;
      line-height: 1.4;
    }
    .cc-syntax-light .cc-lang-badge {
      color: #3730a3;
      background: rgba(79, 70, 229, 0.09);
      border-color: rgba(79, 70, 229, 0.22);
    }
    pre.cc-has-lang-badge {
      padding-top: 2.3rem !important;
    }
  `;
}

export function ensureSyntaxThemeInDocument() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('cc-syntax-theme-style')) return;
  const style = document.createElement('style');
  style.id = 'cc-syntax-theme-style';
  style.textContent = getSyntaxThemeCss();
  document.head.appendChild(style);
}

function isLightBackground(el) {
  try {
    const bg = getComputedStyle(el).backgroundColor || '';
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return false;
    const alpha = m[4] === undefined ? 1 : parseFloat(m[4]);
    if (alpha < 0.15) return false;
    const lum = (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) / 255;
    return lum > 0.58;
  } catch {
    return false;
  }
}

export function highlightAllCodeBlocks(root, { showLangBadge = true, forceDark = false, hint = '' } = {}) {
  if (!root) return;
  const isShadow = typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot;
  if (!isShadow) ensureSyntaxThemeInDocument();

  const pres = root.querySelectorAll('pre');
  pres.forEach((pre) => {
    if (pre.dataset.ccHighlighted === '1') return;

    let codeEl = pre.querySelector('code');
    const rawCode = (codeEl ? codeEl.textContent : pre.textContent) || '';
    if (!rawCode.trim()) return;

    const langHint = hint || pre.dataset.lang || pre.dataset.file || (codeEl?.className || '') + ' ' + (pre.className || '');
    const detected = detectLanguage(rawCode, langHint);
    if (!codeEl) {
      codeEl = document.createElement('code');
      pre.innerHTML = '';
      pre.appendChild(codeEl);
    }

    codeEl.innerHTML = highlightCodeToHtml(rawCode, detected);
    codeEl.classList.add(`language-${detected}`, 'cc-syntax-code');
    pre.dataset.ccHighlighted = '1';
    pre.dataset.ccLang = detected;

    if (forceDark) {
      pre.classList.add('cc-syntax-dark');
      pre.classList.remove('cc-syntax-light');
    } else if (isLightBackground(pre)) {
      pre.classList.add('cc-syntax-light');
    }

    if (showLangBadge && detected !== 'plaintext') {
      const hostPos = getComputedStyle(pre).position;
      if (!hostPos || hostPos === 'static') pre.style.position = 'relative';
      if (!pre.querySelector('.cc-lang-badge')) {
        const badge = document.createElement('span');
        badge.className = 'cc-lang-badge';
        badge.textContent = getLanguageLabel(detected);
        pre.appendChild(badge);
        pre.classList.add('cc-has-lang-badge');
      }
    }
  });
}
