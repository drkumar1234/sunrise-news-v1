import { STORY_FONTS } from './story-typography';

const fontCache = new Map<string, Promise<string>>();
/** Embed only the fonts actually selected, using cached same-origin assets. */
export async function clipFontCss(families: string[]): Promise<string> {
  return (await Promise.all(Array.from(new Set(['Story Noto Sans Telugu', ...families])).map(async family => {
    const font = STORY_FONTS.find(item => item.family === family);
    if (!font) return '';
    const path = 'file' in font ? font.file : `/fonts/story/${font.id}.ttf`;
    let resource = fontCache.get(path);
    if (!resource) {
      resource = fetch(path).then(response => { if (!response.ok) throw new Error('Font unavailable'); return response.blob(); }).then(blob => new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Font unavailable')); reader.readAsDataURL(blob);
      }));
      fontCache.set(path, resource);
      resource.catch(() => fontCache.delete(path));
    }
    const weight=font.id==='noto-sans'||font.id==='noto-serif'?'100 900':font.id==='chathura-bold'?'700':'400';
    return `@font-face{font-family:"${font.family}";src:url("${await resource}");font-weight:${weight};font-style:normal;}`;
  }))).join('\n');
}
