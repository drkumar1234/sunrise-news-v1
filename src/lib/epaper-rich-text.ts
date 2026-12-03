import { formatInline } from './content-safety';
import { formatStoryBody } from './story-body';

export interface EditionRun { text: string; bold?: boolean; italic?: boolean; code?: boolean; }
export interface EditionBlock { kind: 'paragraph' | 'heading' | 'quote' | 'list'; runs: EditionRun[]; }
const decode = (value: string) => value.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]!);

/** Consume the same escaped markup used by the public story renderer. */
function runsFromSafeHtml(html: string): EditionRun[] {
  const runs: EditionRun[] = [];
  let bold = 0, italic = 0, code = 0;
  for (const token of html.match(/<[^>]*>|[^<]+/g) || []) {
    if (token.startsWith('<')) {
      const match = /^<(\/)?(strong|em|code)\b/.exec(token);
      if (!match) continue;
      const change = match[1] ? -1 : 1;
      if (match[2] === 'strong') bold += change;
      if (match[2] === 'em') italic += change;
      if (match[2] === 'code') code += change;
    } else runs.push({ text: decode(token), bold: bold > 0, italic: italic > 0, code: code > 0 });
  }
  return runs;
}
export function editionInlineRuns(text: string) { return runsFromSafeHtml(formatInline(text)); }
export function editionBodyBlocks(text: string): EditionBlock[] {
  const html = formatStoryBody(text);
  const blocks: EditionBlock[] = [];
  let list = '', index = 0;
  const pattern = /<\/?(?:ul|ol)>|<(p|h2|h3|li|blockquote)>([\s\S]*?)<\/\1>/g;
  for (const match of Array.from(html.matchAll(pattern))) {
    if (!match[1]) { list = match[0].startsWith('</') ? '' : match[0].slice(1, -1); index = 0; continue; }
    const tag = match[1];
    const runs = runsFromSafeHtml(match[2]);
    if (tag === 'li') runs.unshift({ text: list === 'ol' ? `${++index}. ` : '• ' });
    blocks.push({ kind: tag === 'h2' || tag === 'h3' ? 'heading' : tag === 'blockquote' ? 'quote' : tag === 'li' ? 'list' : 'paragraph', runs });
  }
  return blocks;
}
