const ALLOWED_HTML_TAGS = new Set([
  'P',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'H2',
  'H3',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'A',
]);

/**
 * Defense-in-depth client DOM sanitizer matching backend allow-list before rendering HTML.
 */
export function sanitizeNewsHtmlClient(html = '') {
  if (!html || typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return String(html || '');
  }

  const doc = new DOMParser().parseFromString(String(html), 'text/html');

  function cleanNode(node) {
    const children = [...node.childNodes];
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!ALLOWED_HTML_TAGS.has(child.tagName)) {
          child.remove();
          continue;
        }
        for (const attr of [...child.attributes]) {
          if (child.tagName === 'A' && attr.name === 'href') {
            const href = attr.value.trim();
            if (!/^(https?:\/\/|\/)/i.test(href) || /^\s*javascript:/i.test(href)) {
              child.removeAttribute('href');
            } else {
              child.setAttribute('rel', 'noopener noreferrer');
              if (href.startsWith('http')) {
                child.setAttribute('target', '_blank');
              }
            }
          } else if (child.tagName !== 'A' || attr.name !== 'rel') {
            child.removeAttribute(attr.name);
          }
        }
        cleanNode(child);
      }
    }
  }

  cleanNode(doc.body);
  return doc.body.innerHTML;
}
