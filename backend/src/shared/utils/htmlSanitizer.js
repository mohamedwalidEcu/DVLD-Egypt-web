const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
]);

const VOID_TAGS = new Set(['br']);

function escapeHtmlText(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(rawHref) {
  const trimmed = String(rawHref || '').trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed) && !/^\s*javascript:/i.test(trimmed)) {
    return escapeHtmlText(trimmed);
  }
  return null;
}

/**
 * Strictly sanitizes rich-text HTML using an explicit tag allow-list,
 * stripping dangerous tags (<script>, <style>, <iframe>, <svg>), event handlers, and unsafe URLs.
 */
export function sanitizeRichHtml(input = '') {
  if (!input || typeof input !== 'string') return '';

  // Remove complete dangerous blocks including inner content
  const withoutDangerousBlocks = input
    .replace(/<\s*(script|style|iframe|object|embed|svg|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Tokenize tags vs plain text
  const result = [];
  const tokenRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match;

  while ((match = tokenRegex.exec(withoutDangerousBlocks)) !== null) {
    const [, rawTag, rawAttrs, textNode] = match;
    if (textNode !== undefined) {
      result.push(textNode.replace(/>/g, '&gt;'));
      continue;
    }

    const fullToken = match[0];
    const isClosing = fullToken.startsWith('</');
    const tag = rawTag.toLowerCase();

    if (!ALLOWED_TAGS.has(tag)) {
      continue;
    }

    if (isClosing) {
      if (!VOID_TAGS.has(tag)) {
        result.push(`</${tag}>`);
      }
      continue;
    }

    if (tag === 'a') {
      const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(rawAttrs || '');
      const safeHref = hrefMatch ? sanitizeHref(hrefMatch[1] || hrefMatch[2] || hrefMatch[3]) : null;
      if (safeHref) {
        result.push(`<a href="${safeHref}" rel="noopener noreferrer">`);
      } else {
        result.push('<a>');
      }
    } else if (VOID_TAGS.has(tag)) {
      result.push('<br />');
    } else {
      result.push(`<${tag}>`);
    }
  }

  return result.join('').trim();
}
