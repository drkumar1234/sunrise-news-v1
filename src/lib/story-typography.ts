import { getStoryShape, storyShapeStyle, type StoryShapeId } from './story-shapes';
import { SUPPLIED_TELUGU_FONTS } from './supplied-telugu-fonts';
import type { CSSProperties } from 'react';
export const STORY_FONTS = [
 {id:'noto-sans',name:'Noto Sans Telugu',family:'Story Noto Sans Telugu',kind:'Clean / modern'},
 {id:'noto-serif',name:'Noto Serif Telugu',family:'Story Noto Serif Telugu',kind:'Newspaper / serif'},
 {id:'ramabhadra',name:'Ramabhadra',family:'Story Ramabhadra',kind:'Strong headline'},
 {id:'mandali',name:'Mandali',family:'Story Mandali',kind:'Rounded / readable'},
 {id:'suranna',name:'Suranna',family:'Story Suranna',kind:'Traditional / literary'},
 {id:'gurajada',name:'Gurajada',family:'Story Gurajada',kind:'Expressive display'},
 {id:'ntr',name:'NTR',family:'Story NTR',kind:'Compact / editorial'},
 {id:'timmana',name:'Timmana',family:'Story Timmana',kind:'Calligraphic display'},
 ...SUPPLIED_TELUGU_FONTS,
] as const;
export type StoryFont = typeof STORY_FONTS[number]['id'];
export type TextDesign = {font:StoryFont;size:number;weight:400|500|600|700|800|900;italic:boolean;underline:boolean;color:string;align:'left'|'center'|'right'|'justify';lineHeight:number;letterSpacing:number;shape?:StoryShapeId};
export type StoryTypography = Partial<Record<'headline'|'summary'|'body',TextDesign>>;
export const DEFAULT_TEXT_DESIGNS:Record<'headline'|'summary'|'body',TextDesign>={
 headline:{font:'noto-sans',size:42,weight:800,italic:false,underline:false,color:'#0f172a',align:'left',lineHeight:1.45,letterSpacing:0},
 summary:{font:'noto-sans',size:20,weight:500,italic:false,underline:false,color:'#475569',align:'left',lineHeight:1.7,letterSpacing:0},
 body:{font:'noto-sans',size:18,weight:400,italic:false,underline:false,color:'#1e293b',align:'left',lineHeight:1.85,letterSpacing:0},
};
export function parseStoryTypography(value:unknown):StoryTypography {
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid story typography.');
 const result:StoryTypography={};
 for(const [section,raw] of Object.entries(value)){
  if(!['headline','summary','body'].includes(section)||!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid typography section.');
  const style=raw as Record<string,unknown>,fields=Object.keys(DEFAULT_TEXT_DESIGNS.body);
  if(Object.keys(style).some(key=>![...fields,'shape'].includes(key))||fields.some(key=>!(key in style)))throw new Error('Invalid typography fields.');
  if(!STORY_FONTS.some(font=>font.id===style.font)||![400,500,600,700,800,900].includes(style.weight as number)||!['left','center','right','justify'].includes(style.align as string)||typeof style.italic!=='boolean'||typeof style.underline!=='boolean'||typeof style.color!=='string'||!/^#[0-9a-f]{6}$/i.test(style.color))throw new Error('Choose supported text styles.');
  for(const [key,min,max]of [['size',12,96],['lineHeight',1.1,2.6],['letterSpacing',-1,4]] as const){if(typeof style[key]!=='number'||!Number.isFinite(style[key])||(style[key] as number)<min||(style[key] as number)>max)throw new Error('Text size or spacing is outside the supported range.');}
  if(style.shape!==undefined&&(section==='body'||!getStoryShape(style.shape)))throw new Error('Choose one supported shape for the headline or summary.');
  result[section as keyof StoryTypography]={...style} as TextDesign;
 }
 return result;
}
export function storyTextStyle(design?:TextDesign,readerScale=1):CSSProperties {
 if(!design)return {};
 return {...storyShapeStyle(design.shape),fontFamily:'"'+(STORY_FONTS.find(font=>font.id===design.font)||STORY_FONTS[0]).family+'", "Noto Sans Telugu", sans-serif',fontSize:design.size*readerScale+'px',fontWeight:design.weight,fontStyle:design.italic?'italic':'normal',textDecoration:design.underline?'underline':'none',color:design.color,textAlign:design.align,lineHeight:design.lineHeight,letterSpacing:design.letterSpacing+'px',whiteSpace:'pre-wrap',overflowWrap:'anywhere'};
}
