export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB decoded
export const MAX_RAW_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB before client resize
export const ACCEPTED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ACCEPT_PHOTO_INPUT = 'image/jpeg,image/png,image/webp';

const RASTER_DATA_URI_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export type PhotoValidationResult =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

/**
 * Estimates decoded byte length of a base64 string without allocating a Buffer.
 */
function estimateBase64Bytes(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return 0;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

/**
 * Strictly validates an employee profile photo URL or raster base64 data URI.
 * Blocks SVG data URIs, javascript:/vbscript:/file: schemes, and oversized payloads.
 */
export function validateProfilePhotoUrl(raw: unknown): PhotoValidationResult {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Profile photo must be a valid image URL or base64 image.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }

  if (trimmed.toLowerCase().startsWith('data:')) {
    const match = RASTER_DATA_URI_RE.exec(trimmed);
    if (!match) {
      return {
        ok: false,
        error: 'Only JPEG, PNG, or WebP image uploads are allowed (SVG is not supported).',
      };
    }
    const base64Part = match[2];
    const bytes = estimateBase64Bytes(base64Part);
    if (bytes <= 0) {
      return { ok: false, error: 'Uploaded image data is empty or invalid.' };
    }
    if (bytes > MAX_PROFILE_PHOTO_BYTES) {
      return { ok: false, error: 'Profile photo exceeds the maximum allowed size of 2 MB.' };
    }
    return { ok: true, value: trimmed };
  }

  if (trimmed.length > 2048) {
    return { ok: false, error: 'Profile photo URL is too long.' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Profile photo URL must use http:// or https://.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Profile photo must be a valid http(s) URL or uploaded image.' };
  }
}

/**
 * Safe render-time guard for <img src={...}> bindings.
 */
export function isSafeProfilePhotoSrc(raw?: string | null): boolean {
  if (!raw || !raw.trim()) return false;
  const result = validateProfilePhotoUrl(raw);
  return result.ok && Boolean(result.value);
}

/**
 * Builds clean 1-2 character uppercase initials, safely handling empty or '.' last names.
 */
export function getEmployeeInitials(
  firstName?: string | null,
  lastName?: string | null,
  fullName?: string | null
): string {
  const f = (firstName || '').trim();
  const lRaw = (lastName || '').trim();
  const l = lRaw === '.' ? '' : lRaw;

  if (f && l) return `${f[0]}${l[0]}`.toUpperCase();
  if (f) {
    const parts = f.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return f.slice(0, 2).toUpperCase();
  }
  const fullParts = (fullName || '').trim().split(/\s+/).filter((p) => p && p !== '.');
  if (fullParts.length >= 2) return `${fullParts[0][0]}${fullParts[1][0]}`.toUpperCase();
  if (fullParts.length === 1) return fullParts[0].slice(0, 2).toUpperCase();
  return 'EM';
}

/**
 * Browser helper: validates an uploaded image file and resizes/normalizes it to
 * a crisp JPEG data URL (max 512px longest side) compatible with both web UI and PDF export.
 */
export async function processProfilePhotoFile(file: File, maxDimension = 512): Promise<string> {
  if (!ACCEPTED_PHOTO_MIME_TYPES.includes(file.type as (typeof ACCEPTED_PHOTO_MIME_TYPES)[number])) {
    throw new Error('Please select a JPG, PNG, or WebP image file.');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Image file is too large. Please choose a file under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('The selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;
  if (targetW <= 0 || targetH <= 0) {
    throw new Error('Image dimensions could not be determined.');
  }

  if (targetW > maxDimension || targetH > maxDimension) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not process the image in this browser.');
  }

  // Paint white background so transparent PNGs render cleanly in JPEG & PDF exports
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let jpegUrl = canvas.toDataURL('image/jpeg', 0.85);
  let check = validateProfilePhotoUrl(jpegUrl);
  if (!check.ok) {
    // Fallback to stronger compression if still somehow over limit
    jpegUrl = canvas.toDataURL('image/jpeg', 0.65);
    check = validateProfilePhotoUrl(jpegUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }
  }

  return check.value as string;
}
