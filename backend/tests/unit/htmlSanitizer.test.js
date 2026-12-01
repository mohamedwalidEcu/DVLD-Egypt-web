import { describe, expect, it } from 'vitest';
import { sanitizeRichHtml } from '../../src/shared/utils/htmlSanitizer.js';

describe('HTML Rich-Text Sanitizer', () => {
  it('strips script tags, iframes, event handlers, and javascript URLs while preserving safe markup', () => {
    const dirty =
      '<p>Hello <strong>World</strong><script>alert(1)</script><iframe src="https://evil.com"></iframe></p>' +
      '<ul><li><a href="javascript:alert(2)" onclick="steal()">Bad Link</a></li>' +
      '<li><a href="https://dvld.gov.eg/info" onmouseover="x()">Official Link</a></li></ul>';

    const clean = sanitizeRichHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('alert(1)');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onmouseover');
    expect(clean).toContain('<p>Hello <strong>World</strong></p>');
    expect(clean).toContain('<a href="https://dvld.gov.eg/info" rel="noopener noreferrer">Official Link</a>');
  });
});
