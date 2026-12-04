import type { CSSProperties } from 'react';
export const STORY_SHAPES = [
 {id:'shape-01',name:'Green outline',inset:.08,color:'#0f172a'},
 {id:'shape-02',name:'Green gradient',inset:.08,color:'#ffffff'},
 {id:'shape-03',name:'Green frame',inset:.09,color:'#0f172a'},
 {id:'shape-04',name:'Green capsule',inset:.14,color:'#ffffff'},
 {id:'shape-05',name:'Gold angled banner',inset:.14,color:'#0f172a'},
 {id:'shape-06',name:'Red outline banner',inset:.13,color:'#0f172a'},
 {id:'shape-07',name:'Purple capsule',inset:.14,color:'#ffffff'},
 {id:'shape-08',name:'Purple ribbon',inset:.12,color:'#ffffff'},
 {id:'shape-09',name:'Gold dotted capsule',inset:.12,color:'#0f172a'},
 {id:'shape-10',name:'Wine dotted capsule',inset:.12,color:'#ffffff'},
 {id:'shape-11',name:'Red dotted capsule',inset:.12,color:'#ffffff'},
 {id:'shape-12',name:'Pink ribbon',inset:.08,color:'#ffffff'},
 {id:'shape-13',name:'Lime ribbon',inset:.08,color:'#0f172a'},
 {id:'shape-14',name:'Orange brush',inset:.16,color:'#0f172a'},
 {id:'shape-15',name:'Red brush',inset:.16,color:'#ffffff'},
 {id:'shape-16',name:'Teal brush',inset:.18,color:'#ffffff'},
] as const;
export type StoryShapeId = typeof STORY_SHAPES[number]['id'];
export function getStoryShape(id:unknown) { return STORY_SHAPES.find(shape=>shape.id===id); }
export function storyShapeSource(id:unknown):string|undefined {
 const shape=getStoryShape(id);return shape?'/shapes/story-'+shape.id.slice(-2)+'.jpg':undefined;
}
/** The box grows with wrapped text. Insets keep every line clear of decorative edges. */
export function storyShapeStyle(id:unknown):CSSProperties {
 const shape=getStoryShape(id);if(!shape)return {};
 return {backgroundImage:'url("'+storyShapeSource(id)+'")',backgroundSize:'100% 100%',backgroundRepeat:'no-repeat',backgroundPosition:'center',padding:'.75em '+shape.inset*100+'%',boxSizing:'border-box',width:'100%',maxWidth:'100%',minWidth:0,WebkitPrintColorAdjust:'exact',printColorAdjust:'exact',breakInside:'avoid'};
}
