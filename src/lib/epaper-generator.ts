import { STORY_FONTS } from './story-typography';
import { validHeadlineStyle } from './headline-style';
import type { StoryTypography } from './story-typography';
import type { HeadlineStyle } from './headline-style';
import type { Article, Author, Category, Language } from '../types';

export const EPAPER_LIMITS = { minStories:10, maxStories:60, maxPages:4, maxTextCharacters:1_000_000 } as const;
export const EPAPER_SHEET = { widthCm:320, heightCm:530, userUnit:10, dpi:300 } as const;
export interface EpaperStory { id:string; title:string; summary:string; body:string; author:string; category:string; location:string; image:string; imageCaption:string; typography?:StoryTypography; headlineTeStyle?:HeadlineStyle; }
export interface EpaperCandidate { id:string; headline:string; headlineTe?:string; category:string; date:string; }
export function editionSelection(value:Record<string,unknown>):{ids:string[];date:string;language:Language} {
  const ids=value.ids;
  if(!Array.isArray(ids)||ids.length<EPAPER_LIMITS.minStories||ids.length>EPAPER_LIMITS.maxStories||ids.some(id=>typeof id!=='string'||!id||id.length>200)||new Set(ids).size!==ids.length)throw new Error(`Select ${EPAPER_LIMITS.minStories} to ${EPAPER_LIMITS.maxStories} different published stories.`);
  const date=value.date;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new Error('Choose a valid edition date.');
  if(value.language!=='te'&&value.language!=='en')throw new Error('Choose Telugu or English.');
  return {ids:ids as string[],date,language:value.language};
}
export function editionStories(all:Article[],ids:string[],language:Language,authors:Author[],categories:Category[]):EpaperStory[] {
  const published=new Map(all.filter(article=>article.status==='published').map(article=>[article.id,article]));
  return ids.map(id=>{
    const article=published.get(id);if(!article)throw new Error('A selected story is no longer published. Refresh the list and select again.');
    const author=authors.find(item=>item.id===article.authorId),category=categories.find(item=>item.id===article.categoryId);
    return {id,title:language==='te'&&article.headlineTe?article.headlineTe:article.headline,summary:language==='te'&&article.summaryTe?article.summaryTe:article.summary,body:language==='te'&&article.bodyTe?article.bodyTe:article.body,author:language==='te'&&author?.nameTe?author.nameTe:author?.name||'Sunrise News',category:language==='te'?category?.nameTe||'వార్తలు':category?.nameEn||'News',location:language==='te'&&article.locationTe?article.locationTe:article.location,image:article.featuredImage,imageCaption:article.imageCaption,typography:article.typography,headlineTeStyle:language==='te'?article.headlineTeStyle:undefined};
  });
}

export function editionFontIds(stories:EpaperStory[]):string[]{
  const ids=new Set<string>();
  for(const story of stories){for(const design of Object.values(story.typography||{}))if(design)ids.add(design.font);
    if(validHeadlineStyle(story.headlineTeStyle)){const font=STORY_FONTS.find(item=>item.name===story.headlineTeStyle!.fontFamily);if(font)ids.add(font.id);}}
  return Array.from(ids);
}
