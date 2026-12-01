import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '../../backend/src/shared/errors/errorCodes.js';

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, nextKey));
    } else {
      keys.push(nextKey);
    }
  }
  return keys.sort();
}

describe('i18n AR/EN Parity & Backend Error Code Coverage', () => {
  const localesDir = path.resolve(process.cwd(), 'src/i18n/locales');
  const arDir = path.join(localesDir, 'ar');
  const enDir = path.join(localesDir, 'en');

  it('has identical translation file names and keys in ar and en', () => {
    const arFiles = fs.readdirSync(arDir).sort();
    const enFiles = fs.readdirSync(enDir).sort();
    expect(arFiles).toEqual(enFiles);

    for (const file of arFiles) {
      const arJson = JSON.parse(fs.readFileSync(path.join(arDir, file), 'utf-8'));
      const enJson = JSON.parse(fs.readFileSync(path.join(enDir, file), 'utf-8'));
      expect(flattenKeys(arJson)).toEqual(flattenKeys(enJson));
    }
  });

  it('translates every backend ERROR_CODES entry in both Arabic and English', () => {
    const arErrors = JSON.parse(fs.readFileSync(path.join(arDir, 'errors.json'), 'utf-8'));
    const enErrors = JSON.parse(fs.readFileSync(path.join(enDir, 'errors.json'), 'utf-8'));

    for (const code of Object.values(ERROR_CODES)) {
      expect(arErrors[code], `Missing AR translation for error code ${code}`).toBeTruthy();
      expect(enErrors[code], `Missing EN translation for error code ${code}`).toBeTruthy();
    }
  });
});
