import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProfilePhotoUrl,
  isSafeProfilePhotoSrc,
  getEmployeeInitials,
  MAX_PROFILE_PHOTO_BYTES,
} from './profilePhoto.ts';

describe('profilePhoto validation & helpers', () => {
  it('accepts null, undefined, and empty string to clear a photo', () => {
    assert.deepEqual(validateProfilePhotoUrl(null), { ok: true, value: null });
    assert.deepEqual(validateProfilePhotoUrl(undefined), { ok: true, value: null });
    assert.deepEqual(validateProfilePhotoUrl('   '), { ok: true, value: null });
  });

  it('accepts valid JPEG, PNG, and WebP base64 data URIs', () => {
    const sample = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';
    assert.equal(validateProfilePhotoUrl(sample).ok, true);
    assert.equal(validateProfilePhotoUrl('data:image/png;base64,iVBORw0KGgo=').ok, true);
    assert.equal(validateProfilePhotoUrl('data:image/webp;base64,UklGRh4AAABXRUJQ').ok, true);
    assert.equal(isSafeProfilePhotoSrc(sample), true);
  });

  it('accepts valid https and http image URLs', () => {
    const httpsUrl = validateProfilePhotoUrl('https://example.com/photos/emp-1.jpg');
    assert.equal(httpsUrl.ok, true);
    const httpUrl = validateProfilePhotoUrl('http://localhost:3000/assets/emp.png');
    assert.equal(httpUrl.ok, true);
  });

  it('rejects SVG data URIs, javascript:, vbscript:, and HTML data URIs', () => {
    assert.equal(validateProfilePhotoUrl('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
    assert.equal(validateProfilePhotoUrl('data:text/html;base64,PHNjcmlwdD4=').ok, false);
    assert.equal(validateProfilePhotoUrl('javascript:alert(1)').ok, false);
    assert.equal(validateProfilePhotoUrl('vbscript:msgbox(1)').ok, false);
    assert.equal(isSafeProfilePhotoSrc('javascript:alert(1)'), false);
    assert.equal(isSafeProfilePhotoSrc('data:image/svg+xml;base64,PHN2Zz4='), false);
  });

  it('rejects oversized base64 data URIs exceeding 2 MB', () => {
    const hugeChars = Math.ceil(((MAX_PROFILE_PHOTO_BYTES + 1024) * 4) / 3);
    const huge = `data:image/jpeg;base64,${'A'.repeat(hugeChars)}`;
    const result = validateProfilePhotoUrl(huge);
    assert.equal(result.ok, false);
  });

  it('rejects malformed URLs and non-string values', () => {
    assert.equal(validateProfilePhotoUrl('not-a-valid-url').ok, false);
    assert.equal(validateProfilePhotoUrl(12345 as any).ok, false);
    assert.equal(validateProfilePhotoUrl('data:image/jpeg;base64,!!!invalid!!!').ok, false);
  });

  it('formats safe initials when lastName is missing or a dot placeholder', () => {
    assert.equal(getEmployeeInitials('Zaheer', 'Khan'), 'ZK');
    assert.equal(getEmployeeInitials('Imran', '.'), 'IM');
    assert.equal(getEmployeeInitials('Muhammad Ali', ''), 'MA');
    assert.equal(getEmployeeInitials('', '', 'Sara Ahmed'), 'SA');
    assert.equal(getEmployeeInitials('', ''), 'EM');
  });
});
