import { createEpaperPdf, type EpaperAssets } from './epaper-pdf';
import type { EpaperStory } from './epaper-generator';

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<{ stories: EpaperStory[]; date: string; language: 'te' | 'en'; assets: EpaperAssets }>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};
worker.onmessage = event => {
  const { stories, date, language, assets } = event.data;
  createEpaperPdf(stories, date, language, assets, (done, total) => worker.postMessage({ type: 'progress', done, total }))
    .then(result => { const bytes = new Uint8Array(result.bytes); worker.postMessage({ type: 'complete', bytes, pages: result.pages, warnings: result.warnings }, [bytes.buffer]); })
    .catch(error => worker.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'Unable to generate the E-Paper.' }));
};
