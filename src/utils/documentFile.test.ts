import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inferMimeTypeFromFileName,
  sanitizeDocumentFileName,
  validateDocumentFileDataUrl,
  parseStoredFileDataUrl,
  getPublicDocumentFileUrl,
  isInlinePreviewableImageMime,
  isInlinePreviewablePdfMime,
  formatDocumentFileSize,
} from './documentFile.ts';

// Minimal valid magic-byte buffers
const VALID_JPEG_BASE64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');
const VALID_PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]).toString('base64');
const VALID_PDF_BASE64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64');
const FAKE_HTML_BASE64 = Buffer.from('<script>alert(1)</script>').toString('base64');
const FAKE_SVG_BASE64 = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');

test('infers safe MIME types accurately including empty browser MIME', () => {
  assert.equal(inferMimeTypeFromFileName('Scan003333.jpg', ''), 'image/jpeg');
  assert.equal(inferMimeTypeFromFileName('Scan003333.jpg', 'application/octet-stream'), 'image/jpeg');
  assert.equal(inferMimeTypeFromFileName('cnic.PNG', 'image/png'), 'image/png');
  assert.equal(inferMimeTypeFromFileName('contract.pdf', 'application/pdf'), 'application/pdf');
  assert.equal(inferMimeTypeFromFileName('evil.svg', 'image/svg+xml'), null);
  assert.equal(inferMimeTypeFromFileName('fake.jpg', 'text/html'), null);
});

test('sanitizes filenames and strips path traversal sequences', () => {
  assert.equal(sanitizeDocumentFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeDocumentFileName('C:\\scans\\Scan003333.jpg'), 'Scan003333.jpg');
  assert.equal(sanitizeDocumentFileName('CNIC "Front"\r\n.jpg'), 'CNIC Front.jpg');
  assert.equal(sanitizeDocumentFileName('', 'CNIC Front', 'image/jpeg'), 'CNIC_Front.jpg');
});

test('accepts valid JPEG, PNG, and PDF data URLs', () => {
  const jpg = validateDocumentFileDataUrl(`data:image/jpeg;base64,${VALID_JPEG_BASE64}`, 'Scan003333.jpg', 'image/jpeg');
  assert.equal(jpg.ok, true);
  if (jpg.ok) {
    assert.equal(jpg.mimeType, 'image/jpeg');
    assert.equal(jpg.fileName, 'Scan003333.jpg');
    assert.ok(jpg.fileSizeBytes > 0);
  }

  const png = validateDocumentFileDataUrl(`data:image/png;base64,${VALID_PNG_BASE64}`, 'front.png', 'image/png');
  assert.equal(png.ok, true);

  const pdf = validateDocumentFileDataUrl(`data:application/pdf;base64,${VALID_PDF_BASE64}`, 'cnic.pdf', 'application/pdf');
  assert.equal(pdf.ok, true);
});

test('rejects SVG, HTML, and spoofed JPEG/PDF magic bytes', () => {
  const svg = validateDocumentFileDataUrl(`data:image/svg+xml;base64,${FAKE_SVG_BASE64}`, 'scan.svg', 'image/svg+xml');
  assert.equal(svg.ok, false);

  const html = validateDocumentFileDataUrl(`data:text/html;base64,${FAKE_HTML_BASE64}`, 'index.html', 'text/html');
  assert.equal(html.ok, false);

  const spoofedJpg = validateDocumentFileDataUrl(`data:image/jpeg;base64,${FAKE_HTML_BASE64}`, 'fake.jpg', 'image/jpeg');
  assert.equal(spoofedJpg.ok, false);

  const spoofedPdf = validateDocumentFileDataUrl(`data:application/pdf;base64,${FAKE_HTML_BASE64}`, 'fake.pdf', 'application/pdf');
  assert.equal(spoofedPdf.ok, false);
});

test('parseStoredFileDataUrl decodes valid stored files and rejects legacy paths', () => {
  assert.equal(parseStoredFileDataUrl('/documents/Scan003333.jpg'), null);
  assert.equal(parseStoredFileDataUrl(null), null);

  const parsed = parseStoredFileDataUrl(`data:image/jpeg;base64,${VALID_JPEG_BASE64}`);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/jpeg');
  assert.equal(parsed.buffer[0], 0xff);
});

test('getPublicDocumentFileUrl strips data URLs and flags legacy placeholders as missing', () => {
  const stored = getPublicDocumentFileUrl('doc-123', { hasStoredFile: true });
  assert.deepEqual(stored, { fileUrl: '/api/documents/doc-123/file', hasStoredFile: true });

  const versioned = getPublicDocumentFileUrl('doc-123', {
    rawFileUrl: `data:image/jpeg;base64,${VALID_JPEG_BASE64}`,
    versionNumber: 2,
  });
  assert.deepEqual(versioned, { fileUrl: '/api/documents/doc-123/file?version=2', hasStoredFile: true });

  const legacy = getPublicDocumentFileUrl('doc-123', { rawFileUrl: '/documents/Scan003333.jpg' });
  assert.deepEqual(legacy, { fileUrl: null, hasStoredFile: false });

  const letter = getPublicDocumentFileUrl('doc-123', { rawFileUrl: '/api/documents/letters/LTR-001' });
  assert.deepEqual(letter, { fileUrl: '/api/documents/letters/LTR-001', hasStoredFile: true });
});

test('previewable MIME checks and file size formatting', () => {
  assert.equal(isInlinePreviewableImageMime('image/jpeg'), true);
  assert.equal(isInlinePreviewableImageMime('image/svg+xml'), false);
  assert.equal(isInlinePreviewablePdfMime('application/pdf'), true);
  assert.equal(isInlinePreviewablePdfMime('image/png'), false);
  assert.equal(formatDocumentFileSize(287 * 1024), '287 KB');
  assert.equal(formatDocumentFileSize(2.5 * 1024 * 1024), '2.50 MB');
});
