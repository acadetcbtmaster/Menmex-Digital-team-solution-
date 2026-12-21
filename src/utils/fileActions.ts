export function inferMimeFromFileName(fileName?: string | null): string {
  const lower = String(fileName || '').toLowerCase().split('?')[0].trim();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.log')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return '';
}

export function normalizePreviewMime(mime?: string | null, fileName?: string | null): string {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  if (clean && clean !== 'application/octet-stream' && clean !== 'binary/octet-stream') {
    return clean;
  }
  return inferMimeFromFileName(fileName) || clean || 'application/octet-stream';
}

export async function ensureTypedBlob(
  rawBlob: Blob,
  mimeHint?: string | null,
  fileName?: string | null
): Promise<{ blob: Blob; mime: string }> {
  let mime = normalizePreviewMime(rawBlob.type || mimeHint, fileName);

  // Sniff magic bytes when MIME is unknown or generic octet-stream
  if (mime === 'application/octet-stream' || !mime) {
    try {
      const header = new Uint8Array(await rawBlob.slice(0, 12).arrayBuffer());
      if (header.length >= 5 && String.fromCharCode(...header.slice(0, 5)) === '%PDF-') {
        mime = 'application/pdf';
      } else if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
        mime = 'image/jpeg';
      } else if (
        header.length >= 8 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47
      ) {
        mime = 'image/png';
      } else if (
        header.length >= 12 &&
        String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
        String.fromCharCode(...header.slice(8, 12)) === 'WEBP'
      ) {
        mime = 'image/webp';
      }
    } catch {
      // keep existing mime
    }
  }

  // If MIME hint says PDF/image and blob type differs or is empty, re-wrap with accurate type
  const finalMime = normalizePreviewMime(
    mime === 'application/octet-stream' ? mimeHint : mime,
    fileName
  );
  const typedBlob =
    rawBlob.type === finalMime ? rawBlob : new Blob([rawBlob], { type: finalMime });

  return { blob: typedBlob, mime: finalMime };
}

export function triggerBlobDownload(
  rawBlob: Blob,
  fileName: string,
  mimeHint?: string | null
): void {
  const safeName = String(fileName || 'download').replace(/["\r\n/\\]/g, '_').trim() || 'download';
  const normalizedMime = normalizePreviewMime(rawBlob.type || mimeHint, safeName);
  const blob =
    rawBlob.type === normalizedMime ? rawBlob : new Blob([rawBlob], { type: normalizedMime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
  }, 100);
  // Delay revocation so Chromium, Safari, and mobile WebViews complete the file save
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30000);
}

export function downloadFromObjectUrl(url: string, fileName: string): void {
  const safeName = String(fileName || 'download').replace(/["\r\n/\\]/g, '_').trim() || 'download';
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
  }, 100);
}
