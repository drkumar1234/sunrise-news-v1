import React from 'react';
import { formatStoryBody } from '@/lib/story-body';
import { storyTextStyle, type TextDesign } from '@/lib/story-typography';
export function StoryBodyText({text,design,readerScale=1}:{text:string;design?:TextDesign;readerScale?:number}){return <div data-testid="story-body-text" className="story-body-text" style={design ? storyTextStyle(design,readerScale) : {fontSize:18*readerScale+'px'}} dangerouslySetInnerHTML={{__html:formatStoryBody(text)}}/>;}
