import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walkDir(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      results.push(...walkDir(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('Phase 7 Contract Guards: Pure JavaScript & EGP-Only UI', () => {
  const frontendSrc = path.resolve(process.cwd(), 'src');
  const backendSrc = path.resolve(process.cwd(), '../backend/src');

  it('contains zero TypeScript (.ts/.tsx) files in frontend and backend source trees', () => {
    const allFiles = [...walkDir(frontendSrc), ...walkDir(backendSrc)];
    const tsFiles = allFiles.filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
    expect(tsFiles).toEqual([]);
  });

  it('contains zero hardcoded USD ($) price literals inside JSX/UI templates', () => {
    const uiFiles = walkDir(frontendSrc).filter((f) => f.endsWith('.jsx'));
    const usdViolations = [];
    // Matches literal dollar price amounts such as $10 or $ 25.00 in UI markup (ignores template `${...}` and regex `$`)
    const usdPricePattern = /(?:^|[\s>'"`])\$(?:\s?\d)/;

    for (const file of uiFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      if (usdPricePattern.test(content)) {
        usdViolations.push(path.relative(frontendSrc, file));
      }
    }
    expect(usdViolations).toEqual([]);
  });
});
