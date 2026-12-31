/**
 * Shared validation, MIME allowlisting, magic-byte inspection, and filename
 * sanitization helpers for employee documents. Pure & Node-safe (no DOM APIs).
 */

export const MAX_DOCUMENT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw file limit

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export type AllowedDocumentMimeType = (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export const INLINE_PREVIEW_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

const EXTENSION_TO_MIME: Record<string, AllowedDocumentMimeType> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const MIME_TO_DEFAULT_EXT: Record<AllowedDocumentMimeType, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_DOCUMENT_MIME_TYPES);
const INLINE_PREVIEW_SET = new Set<string>(INLINE_PREVIEW_MIME_TYPES);
const BASE64_REGEX = /^[A-Za-z0-9+/]*={0,2}$/;
const DATA_URL_REGEX = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/;

export const DOCUMENT_ACCEPT_ATTR = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';

export function isAllowedDocumentMimeType(mime?: string | null): mime is AllowedDocumentMimeType {
  if (!mime) return false;
  return ALLOWED_MIME_SET.has(mime.trim().toLowerCase());
}

export function isInlinePreviewableImageMime(mime?: string | null): boolean {
  if (!mime) return false;
  const normalized = mime.trim().toLowerCase();
  return normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp';
}

export function isInlinePreviewablePdfMime(mime?: string | null): boolean {
  if (!mime) return false;
  return mime.trim().toLowerCase() === 'application/pdf';
}

export function isInlinePreviewableMime(mime?: string | null): boolean {
  if (!mime) return false;
  return INLINE_PREVIEW_SET.has(mime.trim().toLowerCase());
}

export function inferMimeTypeFromFileName(
  fileName?: string | null,
  declaredMime?: string | null
): AllowedDocumentMimeType | null {
  const cleanDeclared = (declaredMime || '').trim().toLowerCase();
  if (cleanDeclared === 'image/jpg') {
    return 'image/jpeg';
  }
  if (cleanDeclared && ALLOWED_MIME_SET.has(cleanDeclared)) {
    return cleanDeclared as AllowedDocumentMimeType;
  }

  // Never allow dangerous declared types to sneak through by extension fallback
  if (
    cleanDeclared &&
    cleanDeclared !== 'application/octet-stream' &&
    cleanDeclared !== 'binary/octet-stream'
  ) {
    return null;
  }

  if (fileName) {
    const base = fileName.split(/[\\/]/).pop() || '';
    const dotIdx = base.lastIndexOf('.');
    if (dotIdx > -1) {
      const ext = base.slice(dotIdx + 1).trim().toLowerCase();
      if (ext in EXTENSION_TO_MIME) {
        return EXTENSION_TO_MIME[ext];
      }
    }
  }

  return null;
}

export function sanitizeDocumentFileName(
  fileName?: string | null,
  fallbackBase = 'document',
  mimeType?: AllowedDocumentMimeType | null
): string {
  const rawBase = (fileName || '').replace(/[\r\n\0]/g, '').split(/[\\/]/).pop() || '';
  const cleaned = rawBase
    .replace(/["<>|:*?]/g, '')
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim();

  if (cleaned) {
    return cleaned.slice(0, 180);
  }

  const safeFallback =
    fallbackBase
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 120) || 'document';
  const ext = mimeType ? MIME_TO_DEFAULT_EXT[mimeType] : '';
  return safeFallback.includes('.') ? safeFallback : `${safeFallback}${ext}`;
}

export function formatDocumentFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isStoredFileDataUrl(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  return value.startsWith('data:') && value.includes(';base64,');
}

function matchesMagicBytes(buffer: Buffer, mimeType: AllowedDocumentMimeType): boolean {
  if (buffer.length < 4) return false;
  switch (mimeType) {
    case 'application/pdf':
      // %PDF-
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    case 'image/jpeg':
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      // RIFF....WEBP
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      // ZIP header: PK\x03\x04
      return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
    case 'application/msword':
      // OLE CFB header: D0 CF 11 E0
      return (
        buffer.length >= 4 &&
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0
      );
    default:
      return false;
  }
}

export interface ValidatedDocumentFile {
  ok: true;
  dataUrl: string;
  mimeType: AllowedDocumentMimeType;
  fileName: string;
  fileSizeBytes: number;
  buffer: Buffer;
}

export interface InvalidDocumentFile {
  ok: false;
  error: string;
}

export type DocumentFileValidationResult = ValidatedDocumentFile | InvalidDocumentFile;

export function validateDocumentFileDataUrl(
  rawDataUrl: unknown,
  fileName?: string | null,
  declaredMime?: string | null
): DocumentFileValidationResult {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    return { ok: false, error: 'Document file content is required.' };
  }

  const trimmed = rawDataUrl.trim();
  const match = DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Invalid uploaded file format. Please select a valid PDF, JPG, PNG, WebP, DOC, or DOCX file.' };
  }

  const dataUrlMime = match[1].trim().toLowerCase();
  const cleanBase64 = match[2].replace(/\s+/g, '');

  const resolvedMime =
    inferMimeTypeFromFileName(fileName, dataUrlMime) ||
    (dataUrlMime === 'application/octet-stream' ? inferMimeTypeFromFileName(fileName, declaredMime) : null);

  if (!resolvedMime || !isAllowedDocumentMimeType(resolvedMime)) {
    return {
      ok: false,
      error: 'Unsupported or unsafe file type. Allowed formats: PDF, JPG, PNG, WebP, DOC, and DOCX.',
    };
  }

  if (!cleanBase64 || !BASE64_REGEX.test(cleanBase64)) {
    return { ok: false, error: 'Uploaded file data is corrupted or invalid base64.' };
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }

  if (buffer.length > MAX_DOCUMENT_FILE_BYTES) {
    return {
      ok: false,
      error: `File size (${formatDocumentFileSize(buffer.length)}) exceeds the 15 MB maximum limit.`,
    };
  }

  if (!matchesMagicBytes(buffer, resolvedMime)) {
    return {
      ok: false,
      error: 'The uploaded file contents do not match its declared file type. Please upload a valid PDF, image, or Word document.',
    };
  }

  const safeName = sanitizeDocumentFileName(fileName, 'document', resolvedMime);
  const normalizedDataUrl = `data:${resolvedMime};base64,${cleanBase64}`;

  return {
    ok: true,
    dataUrl: normalizedDataUrl,
    mimeType: resolvedMime,
    fileName: safeName,
    fileSizeBytes: buffer.length,
    buffer,
  };
}

export function parseStoredFileDataUrl(
  value?: string | null
): { mimeType: AllowedDocumentMimeType; buffer: Buffer } | null {
  if (!isStoredFileDataUrl(value)) return null;
  const match = DATA_URL_REGEX.exec(value as string);
  if (!match) return null;

  const mime = inferMimeTypeFromFileName(null, match[1]);
  if (!mime || !isAllowedDocumentMimeType(mime)) return null;

  const cleanBase64 = match[2].replace(/\s+/g, '');
  if (!cleanBase64 || !BASE64_REGEX.test(cleanBase64)) return null;

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_FILE_BYTES) return null;
  if (!matchesMagicBytes(buffer, mime)) return null;

  return { mimeType: mime, buffer };
}

export function getPublicDocumentFileUrl(
  documentId: string,
  options: { rawFileUrl?: string | null; hasStoredFile?: boolean; versionNumber?: number }
): { fileUrl: string | null; hasStoredFile: boolean } {
  const { rawFileUrl, versionNumber } = options;

  // Preserve generated letter HTML endpoint URLs
  if (typeof rawFileUrl === 'string' && rawFileUrl.startsWith('/api/documents/letters/')) {
    return { fileUrl: rawFileUrl, hasStoredFile: true };
  }

  const stored = options.hasStoredFile ?? isStoredFileDataUrl(rawFileUrl);
  if (stored) {
    const suffix = versionNumber ? `?version=${encodeURIComponent(String(versionNumber))}` : '';
    return {
      fileUrl: `/api/documents/${encodeURIComponent(documentId)}/file${suffix}`,
      hasStoredFile: true,
    };
  }

  return {
    fileUrl: null,
    hasStoredFile: false,
  };
}
