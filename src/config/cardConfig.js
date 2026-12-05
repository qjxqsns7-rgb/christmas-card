import { DEFAULT_CARD_CONFIG, THEMES } from './themes.js';

function sanitizeText(value, maxLen, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/\r\n/g, '\n').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function sanitizeTheme(themeId) {
  return Object.prototype.hasOwnProperty.call(THEMES, themeId) ? themeId : DEFAULT_CARD_CONFIG.theme;
}

export function normalizeCardConfig(raw = {}) {
  return {
    to: sanitizeText(raw.to, 40, DEFAULT_CARD_CONFIG.to),
    msg: sanitizeText(raw.msg, 360, DEFAULT_CARD_CONFIG.msg),
    from: sanitizeText(raw.from, 40, DEFAULT_CARD_CONFIG.from),
    theme: sanitizeTheme(raw.theme),
    shared: Boolean(raw.shared),
  };
}

/**
 * UTF-8 safe Base64URL encode/decode so Chinese characters share cleanly in URLs.
 */
export function encodeConfigToToken(config) {
  const payload = {
    t: config.to,
    m: config.msg,
    f: config.from,
    th: config.theme,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeTokenToConfig(token) {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return normalizeCardConfig({
      to: parsed.t ?? parsed.to,
      msg: parsed.m ?? parsed.msg,
      from: parsed.f ?? parsed.from,
      theme: parsed.th ?? parsed.theme,
      shared: true,
    });
  } catch {
    return null;
  }
}

export function loadInitialCardConfig() {
  // 1. Check URL query ?c=... or hash #c=... or explicit ?to=...&from=...&msg=...&theme=...
  try {
    const url = new URL(window.location.href);
    const search = url.searchParams;
    const hashRaw = url.hash ? url.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashRaw);

    const token = search.get('c') || hashParams.get('c');
    if (token) {
      const decoded = decodeTokenToConfig(token);
      if (decoded) return decoded;
    }

    if (search.has('to') || search.has('msg') || search.has('from') || search.has('theme')) {
      return normalizeCardConfig({
        to: search.get('to') || undefined,
        msg: search.get('msg') || undefined,
        from: search.get('from') || undefined,
        theme: search.get('theme') || undefined,
        shared: true,
      });
    }
  } catch {
    // Ignore malformed URLs in restricted environments
  }

  // 2. Check embedded <script id="card-preset" type="application/json">
  const presetEl = document.getElementById('card-preset');
  if (presetEl && presetEl.textContent) {
    try {
      const embedded = JSON.parse(presetEl.textContent);
      return normalizeCardConfig(embedded);
    } catch {
      // Fallback cleanly
    }
  }

  // 3. Default configuration
  return normalizeCardConfig(DEFAULT_CARD_CONFIG);
}

export function buildShareUrl(config) {
  const normalized = normalizeCardConfig(config);
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('c', encodeConfigToToken(normalized));
  return url.toString();
}

export function buildExportHtml(pristineHtml, config) {
  const normalized = normalizeCardConfig({ ...config, shared: true });
  const safeJson = JSON.stringify(normalized).replace(/</g, '\\u003c');
  const closeScript = '<' + '/script>';
  const closeTitle = '<' + '/title>';
  const markerRegex = new RegExp('<script[^>]*id="card-preset"[^>]*>[\\s\\S]*?' + closeScript);
  const replacement = '<script id="card-preset" type="application/json">' + safeJson + closeScript;
  if (!markerRegex.test(pristineHtml)) {
    throw new Error('Could not locate card-preset marker in HTML template.');
  }
  const safeTitle = `Merry Christmas · 送给 ${normalized.to.replace(/[<>&"]/g, '')} 的3D粒子圣诞树贺卡`;
  const titleRegex = new RegExp('<title>[\\s\\S]*?' + closeTitle);
  return pristineHtml
    .replace(markerRegex, () => replacement)
    .replace(titleRegex, () => '<title>' + safeTitle + closeTitle);
}
