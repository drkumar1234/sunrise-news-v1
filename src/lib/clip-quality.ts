/** Target a 300-dpi A4-width clipping while bounding browser canvas memory. */
export function clipPixelRatio(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Invalid clipping dimensions.');
  return Math.min(Math.max(2, 2480 / width), Math.sqrt(24000000 / (width * height)), 16000 / Math.max(width, height));
}
