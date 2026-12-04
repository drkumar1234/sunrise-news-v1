import type { EpaperAssets } from './epaper-pdf';
import type { EpaperStory } from './epaper-generator';

export async function createEditionInWorker(stories: EpaperStory[], date: string, language: 'te' | 'en', assets: EpaperAssets, signal: AbortSignal, onProgress: (done: number, total: number) => void): Promise<{ bytes: Uint8Array; pages: number; warnings: string[] }> {
  signal.throwIfAborted();
  if (typeof Worker === 'undefined') throw new Error('This browser does not support E-Paper generation. Please use a current browser.');
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./epaper.worker.ts', import.meta.url), { type: 'module', name: 'sunrise-epaper' });
    let settled = false;
    const finish = (error?: Error | DOMException, value?: { bytes: Uint8Array; pages: number; warnings: string[] }) => {
      if (settled) return; settled = true;
      clearTimeout(timeout); signal.removeEventListener('abort', cancel); worker.terminate();
      if (error) reject(error); else resolve(value!);
    };
    const cancel = () => finish(new DOMException('E-Paper generation cancelled.', 'AbortError'));
    const timeout = setTimeout(() => finish(new Error('E-Paper generation took too long. Try fewer or shorter stories.')), 180000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = () => finish(new Error('The E-Paper worker could not finish. Please retry with fewer large photos.'));
    worker.onmessage = event => {
      const data = event.data;
      if (data.type === 'progress') onProgress(data.done, data.total);
      else if (data.type === 'error') finish(new Error(data.message));
      else if (data.type === 'complete') finish(undefined, { bytes: data.bytes, pages: data.pages, warnings: data.warnings || [] });
    };
    const resources = [assets.logo, assets.bodyFont, assets.headingFont, ...Object.values(assets.images), ...Object.values(assets.fonts || {}), ...Object.values(assets.shapes || {})];
    const transfer = Array.from(new Set(resources.map(bytes => bytes.buffer))).filter((buffer): buffer is ArrayBuffer => buffer instanceof ArrayBuffer);
    try { worker.postMessage({ stories, date, language, assets }, transfer); }
    catch { finish(new Error('The E-Paper assets could not be transferred safely. Please retry.')); }
  });
}
