import { formatInline } from './content-safety';
/** A single escaped renderer for editor preview, publication and clipping. */
export function formatStoryBody(text:string):string {
 let html='',list='';
 const close=()=>{if(list){html+='</'+list+'>';list='';}};
 for(const line of text.split('\n')){
  const trimmed=line.trim();if(!trimmed){close();continue;}
  const bullet=/^[-*]\s+/.test(trimmed),numbered=/^\d+\.\s+/.test(trimmed);
  if(bullet||numbered){const tag=bullet?'ul':'ol';if(list!==tag){close();html+='<'+tag+'>';list=tag;}html+='<li>'+formatInline(trimmed.replace(bullet?/^[-*]\s+/:/^\d+\.\s+/,''))+'</li>';continue;}
  close();const heading=/^(#{2,3})\s+(.+)$/.exec(trimmed);
  if(heading){const tag=heading[1].length===2?'h2':'h3';html+='<'+tag+'>'+formatInline(heading[2])+'</'+tag+'>';}
  else if(trimmed.startsWith('> '))html+='<blockquote>'+formatInline(trimmed.slice(2))+'</blockquote>';
  else html+='<p>'+formatInline(line)+'</p>';
 }close();return html;
}
