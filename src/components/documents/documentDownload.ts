import { sanitizeDocumentFileName } from '../../utils/documentFile.ts';

export type AuthFetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface FetchDocumentBlobResult {
  blob: Blob;
  objectUrl: string;
  contentType: string;
}

/**
 * Fetches an authenticated document file (or specific version) as a Blob.
 * Throws a user-friendly Error if the file is missing (e.g., legacy placeholder record).
 */
export async function fetchDocumentBlob(
  authFetch: AuthFetchFn,
  documentId: string,
  options?: { versionNumber?: number; download?: boolean }
): Promise<FetchDocumentBlobResult> {
  const params = new URLSearchParams();
  if (options?.versionNumber) params.set('version', String(options.versionNumber));
  if (options?.download) params.set('download', '1');
  const query = params.toString();
  const url = `/api/documents/${encodeURIComponent(documentId)}/file${query ? `?${query}` : ''}`;

  const res = await authFetch(url);
  if (!res.ok) {
    let message = 'Unable to load the document file.';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Fallback to default message
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const blob = await res.blob();
  const contentType = res.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  const objectUrl = URL.createObjectURL(blob);
  return { blob, objectUrl, contentType };
}

/**
 * Triggers a browser file download using an authenticated fetch (Bearer/cookie auth).
 */
export async function downloadDocumentFile(
  authFetch: AuthFetchFn,
  documentId: string,
  fileName?: string | null,
  options?: { versionNumber?: number; fallbackUrl?: string | null }
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    // Generated letters live under /api/documents/letters/:ref
    if (options?.fallbackUrl && options.fallbackUrl.startsWith('/api/documents/letters/')) {
      const sep = options.fallbackUrl.includes('?') ? '&' : '?';
      const res = await authFetch(`${options.fallbackUrl}${sep}download=1`);
      if (!res.ok) {
        return { ok: false, error: 'Failed to download letter file.' };
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      triggerAnchorDownload(url, sanitizeDocumentFileName(fileName, 'official_letter.html'));
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true };
    }

    const { objectUrl } = await fetchDocumentBlob(authFetch, documentId, {
      versionNumber: options?.versionNumber,
      download: true,
    });
    const safeName = sanitizeDocumentFileName(fileName, 'document');
    triggerAnchorDownload(objectUrl, safeName);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Unable to download this document file.',
    };
  }
}

export function triggerAnchorDownload(objectUrl: string, fileName: string): void {
  const link = window.document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.style.display = 'none';
  window.document.body.appendChild(link);
  link.click();
  window.document.body.removeChild(link);
}
