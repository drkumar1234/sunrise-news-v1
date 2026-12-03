export const EDITION_ASSET_LIMITS = { photoBytes: 4 * 1024 * 1024, totalPhotoBytes: 32 * 1024 * 1024, photoPixels: 2_000_000, sourcePixels: 32_000_000, longestEdge: 2400, timeoutMs: 20000 } as const;

export function editionPhotoDimensions(bytes: Uint8Array): { width: number; height: number; kind: 'jpeg' | 'png' | 'webp' } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, length: number) => String.fromCharCode(...Array.from(bytes.slice(start, start + length)));
  if (bytes.length >= 24 && ascii(1, 3) === 'PNG') return { width: view.getUint32(16), height: view.getUint32(20), kind: 'png' };
  if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const type = ascii(12, 4), u24 = (offset: number) => bytes[offset] | bytes[offset + 1] << 8 | bytes[offset + 2] << 16;
    if (type === 'VP8X') return { width: u24(24) + 1, height: u24(27) + 1, kind: 'webp' };
    if (type === 'VP8L' && bytes[20] === 0x2f) return { width: 1 + (view.getUint32(21, true) & 0x3fff), height: 1 + ((view.getUint32(21, true) >>> 14) & 0x3fff), kind: 'webp' };
    if (type === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, kind: 'webp' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset++] !== 0xff) continue;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) return { width: view.getUint16(offset + 5), height: view.getUint16(offset + 3), kind: 'jpeg' };
      offset += length;
    }
  }
  throw new Error('Photo dimensions could not be verified.');
}
export function editionPhotoTarget(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width * height > EDITION_ASSET_LIMITS.sourcePixels) throw new Error('Photo exceeds the supported 32-megapixel source limit.');
  const ratio = Math.min(1, EDITION_ASSET_LIMITS.longestEdge / Math.max(width, height), Math.sqrt(EDITION_ASSET_LIMITS.photoPixels / (width * height)));
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}
export async function editionAssetBytes(url: string, signal: AbortSignal, maximum = EDITION_ASSET_LIMITS.photoBytes): Promise<Uint8Array> {
  signal.throwIfAborted();
  const timeout = AbortSignal.timeout(EDITION_ASSET_LIMITS.timeoutMs);
  const combined = AbortSignal.any([signal, timeout]);
  const response = await fetch(url, { credentials: 'same-origin', signal: combined });
  if (!response.ok) throw new Error('An edition asset could not be loaded.');
  if (Number(response.headers.get('content-length')) > maximum) { await response.body?.cancel(); throw new Error('An edition asset exceeds the download size limit.'); }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('An edition asset has no readable data.');
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) { const item = await reader.read(); if (item.done) break; length += item.value.length; if (length > maximum) throw new Error('An edition asset exceeds the download size limit.'); chunks.push(item.value); }
  } catch (error) { await reader.cancel().catch(() => undefined); throw error; }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
export function editionDeadline<T>(promise: Promise<T>, signal: AbortSignal, onLateValue?: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: unknown, value?: T) => {
      if (settled) return; settled = true; clearTimeout(timer); signal.removeEventListener('abort', abort);
      if (error) reject(error); else resolve(value!);
    };
    const abort = () => finish(signal.reason || new DOMException('Cancelled.', 'AbortError'));
    const timer = setTimeout(() => finish(new Error('Photo processing timed out.')), EDITION_ASSET_LIMITS.timeoutMs);
    signal.addEventListener('abort', abort, { once: true });
    promise.then(value => { if (settled) onLateValue?.(value); else finish(undefined, value); }, error => finish(error));
    if (signal.aborted) abort();
  });
}
export async function editionPhotoBytes(url: string, signal: AbortSignal): Promise<{ bytes: Uint8Array; resized: boolean }> {
  const bytes = await editionAssetBytes(url, signal);
  const source = editionPhotoDimensions(bytes), target = editionPhotoTarget(source.width, source.height);
  const resized = target.width !== source.width || target.height !== source.height;
  if (!resized && source.kind !== 'webp') return { bytes, resized: false };
  signal.throwIfAborted();
  if (typeof createImageBitmap !== 'function') throw new Error('This browser cannot safely resize this photo.');
  const bitmapPromise = createImageBitmap(new Blob([new Uint8Array(bytes)]), { resizeWidth: target.width, resizeHeight: target.height, resizeQuality: 'high' });
  const bitmap = await editionDeadline(bitmapPromise, signal, value => value.close());
  try {
    signal.throwIfAborted();
    const canvas = document.createElement('canvas'); canvas.width = target.width; canvas.height = target.height;
    try {
      const context = canvas.getContext('2d'); if (!context) throw new Error('Photo conversion unavailable.');
      context.fillStyle = 'white'; context.fillRect(0, 0, target.width, target.height); context.drawImage(bitmap, 0, 0, target.width, target.height);
      const blob = await editionDeadline(new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Photo conversion failed.')), 'image/jpeg', .94)), signal);
      signal.throwIfAborted(); return { bytes: new Uint8Array(await blob.arrayBuffer()), resized };
    } finally { canvas.width = 1; canvas.height = 1; }
  } finally { bitmap.close(); }
}
