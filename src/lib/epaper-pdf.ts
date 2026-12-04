import { getStoryShape, type StoryShapeId } from './story-shapes';
import { PDFDocument, PDFOperator, PDFOperatorNames, PDFName, PDFNumber, PDFHexString, rgb, PrintScaling, beginText, endText, setFontAndSize, setTextMatrix, showText, setFillingRgbColor, setStrokingRgbColor, pushGraphicsState, popGraphicsState, setLineWidth, setTextRenderingMode, TextRenderingMode, type PDFPage, type PDFFont } from 'pdf-lib';
import * as fontkit from 'fontkit';
import type { Font } from 'fontkit';
import { EPAPER_SHEET, EPAPER_LIMITS, editionFontIds, type EpaperStory } from './epaper-generator';
import { STORY_FONTS, type TextDesign } from './story-typography';
import { validHeadlineStyle } from './headline-style';
import { editionBodyBlocks, editionInlineRuns, type EditionRun } from './epaper-rich-text';

export interface EpaperAssets { logo:Uint8Array; bodyFont:Uint8Array; headingFont:Uint8Array; images:Record<string,Uint8Array>; fonts?:Record<string,Uint8Array>; shapes?:Record<string,Uint8Array>; }
type Face={pdf:PDFFont;font:Font};
type Color=[number,number,number];
type Style={font:string;size:number;lineHeight:number;color:Color;weight:number;italic:boolean;underline:boolean;strike:boolean;letterSpacing:number;align:'left'|'center'|'right'|'justify';highlight?:Color;shape?:StoryShapeId;effect?:'none'|'shadow'|'outline'|'glow'};
const color=(value:string):Color=>[parseInt(value.slice(1,3),16)/255,parseInt(value.slice(3,5),16)/255,parseInt(value.slice(5,7),16)/255];
const baseStyle=(font:string,size:number,lineHeight:number):Style=>({font,size,lineHeight,color:[.1,.12,.15],weight:400,italic:false,underline:false,strike:false,letterSpacing:0,align:'left'});
/** Editor font sizes are scaled uniformly for newspaper columns; relative design is retained. */
export const EDITION_DESIGN_SCALE=.5;
class EditionPageOverflow extends Error {}
type EditionLayout={bytes:Uint8Array;pages:number;warnings:string[];usedColumns:number;lastColumnFill:number};
/** Measure before painting, then use the largest readable layout that fits four pages. */
export async function createEpaperPdf(stories:EpaperStory[],date:string,language:'te'|'en',assets:EpaperAssets,onProgress?:(done:number,total:number)=>void):Promise<EditionLayout> {
 const measure=async(scale:number,leading=1)=>{onProgress?.(0,stories.length);try{return await renderEpaperPdf(stories,date,language,assets,undefined,scale,true,leading);}catch(error){if(error instanceof EditionPageOverflow)return undefined;throw error;}};
 let low=.25,high=2;
 const minimum=await measure(low);
 if(!minimum)throw new Error('These stories cannot fit within four readable pages. Select fewer or shorter stories and generate again.');
 const spacious=await measure(high);
 if(spacious)low=high;
 else for(let pass=0;pass<7;pass++){const scale=(low+high)/2;const candidate=await measure(scale);if(candidate)low=scale;else high=scale;}
 let leading=1,leadingHigh=2;
 const airy=await measure(low,leadingHigh);
 if(airy)leading=leadingHigh;
 else for(let pass=0;pass<7;pass++){const trial=(leading+leadingHigh)/2;const candidate=await measure(low,trial);if(candidate)leading=trial;else leadingHigh=trial;}
 const result=await renderEpaperPdf(stories,date,language,assets,onProgress,low,false,leading);
 result.warnings.push('The layout was balanced using the largest text size that fits within four pages. All selected story text is included.');
 return result;
}
async function renderEpaperPdf(stories:EpaperStory[],date:string,language:'te'|'en',assets:EpaperAssets,onProgress:((done:number,total:number)=>void)|undefined,layoutScale:number,measureOnly:boolean,leading:number):Promise<EditionLayout> {
  if(stories.length<EPAPER_LIMITS.minStories||stories.length>EPAPER_LIMITS.maxStories||new Set(stories.map(story=>story.id)).size!==stories.length)throw new Error(`Select ${EPAPER_LIMITS.minStories} to ${EPAPER_LIMITS.maxStories} different stories.`);
  if(stories.reduce((sum,story)=>sum+story.body.length+story.title.length+story.summary.length,0)>EPAPER_LIMITS.maxTextCharacters)throw new Error('This edition contains too much text for a safe browser export. Select shorter stories.');
  const document=await PDFDocument.create();document.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const warnings=new Set<string>(),faces=new Map<string,Face>();
  async function embed(id:string,bytes:Uint8Array){faces.set(id,{pdf:await document.embedFont(bytes),font:fontkit.create(bytes as unknown as Buffer) as Font});}
  await embed('noto-sans',assets.bodyFont);await embed('ramabhadra',assets.headingFont);
  for(const id of editionFontIds(stories)){if(!faces.has(id)){if(!assets.fonts?.[id])throw new Error('A selected story font could not be loaded: '+id);await embed(id,assets.fonts[id]);}}
  const body=faces.get('noto-sans')!,heading=faces.get('ramabhadra')!;
  const width=EPAPER_SHEET.widthCm*10*72/25.4/EPAPER_SHEET.userUnit,height=EPAPER_SHEET.heightCm*10*72/25.4/EPAPER_SHEET.userUnit;
  const margin=30,gap=18,columns=4,columnWidth=(width-2*margin-(columns-1)*gap)/columns,baselineBottom=38;
  const dateLabel=new Date(date+'T12:00:00Z').toLocaleDateString(language==='te'?'te-IN':'en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
  const embedImage=async(bytes:Uint8Array)=>bytes[0]===0xff&&bytes[1]===0xd8?document.embedJpg(bytes):document.embedPng(bytes);
  const shapeImages=new Map<string,Awaited<ReturnType<typeof embedImage>>>();
  for(const story of stories)for(const section of ['headline','summary'] as const){const shape=getStoryShape(story.typography?.[section]?.shape);if(shape&&!shapeImages.has(shape.id)){const bytes=assets.shapes?.[shape.id];if(!bytes)throw new Error('A selected shape could not be loaded. Please retry.');shapeImages.set(shape.id,await embedImage(bytes));}}
  const logo=await embedImage(assets.logo),resources=new Map<PDFPage,Map<PDFFont,PDFName>>();
  function face(style:Style){return faces.get(style.font)||body;}
  const widthCache=new Map<string,number>();
  function glyphWidth(text:string,style:Style){const key=JSON.stringify([style.font,style.size,style.letterSpacing,text]);const cached=widthCache.get(key);if(cached!==undefined)return cached;const shaped=face(style).font.layout(text);const width=shaped.positions.reduce((sum,p)=>sum+p.xAdvance,0)*style.size/face(style).font.unitsPerEm+shaped.positions.filter(p=>p.xAdvance>0).length*style.letterSpacing;widthCache.set(key,width);return width;}
  function drawText(page:PDFPage,text:string,style:Style,x:number,y:number,extraSpace=0){
    if(measureOnly||!text)return;const selected=face(style),shaped=selected.font.layout(text),encoded=selected.pdf.encodeText(text).asString(),scale=style.size/selected.font.unitsPerEm;
    if(encoded.length!==shaped.glyphs.length*4)throw new Error('Unable to shape this edition font.');
    let keys=resources.get(page);if(!keys){keys=new Map();resources.set(page,keys);}let name=keys.get(selected.pdf);if(!name){name=page.node.newFontDictionary('EditionFont',selected.pdf.ref);keys.set(selected.pdf,name);}
    const bold=style.weight>400,stroke=style.effect==='outline';
    const operators=[PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence,[PDFName.of('Span'),'<< /ActualText '+PDFHexString.fromText(text).toString()+' >>']),pushGraphicsState(),setLineWidth(stroke?style.size*.035:bold?style.size*.016*(style.weight-400)/400:0),setStrokingRgbColor(...style.color),beginText(),setFontAndSize(name,style.size),setFillingRgbColor(...style.color),setTextRenderingMode(stroke?TextRenderingMode.Outline:bold?TextRenderingMode.FillAndOutline:TextRenderingMode.Fill)];
    let advance=0;
    shaped.positions.forEach((position,index)=>{operators.push(setTextMatrix(1,0,style.italic?.22:0,1,x+advance+position.xOffset*scale,y+position.yOffset*scale),showText(PDFHexString.of(encoded.slice(index*4,index*4+4))));advance+=position.xAdvance*scale+(position.xAdvance>0?style.letterSpacing:0)+(shaped.glyphs[index].codePoints.includes(32)?extraSpace:0);});
    operators.push(endText(),popGraphicsState(),PDFOperator.of(PDFOperatorNames.EndMarkedContent));page.pushOperators(...operators);
  }
  function styleFor(story:EpaperStory,section:'headline'|'summary'|'body'):Style{
    let style=section==='headline'?baseStyle('ramabhadra',17,23):section==='summary'?baseStyle('ramabhadra',10,15):baseStyle('noto-sans',9.5,14.5);
    const legacy=section==='headline'&&validHeadlineStyle(story.headlineTeStyle)?story.headlineTeStyle:undefined;
    if(legacy){const font=STORY_FONTS.find(item=>item.name===legacy.fontFamily);if(!font)warnings.add('A legacy headline font is unavailable in the PDF; Noto Sans Telugu was used.');style={...style,font:font?.id||'noto-sans',size:legacy.fontSize*EDITION_DESIGN_SCALE,lineHeight:legacy.fontSize*EDITION_DESIGN_SCALE*1.45,color:color(legacy.color),weight:legacy.bold?800:400,italic:legacy.italic,underline:!!legacy.underline,strike:!!legacy.strike,letterSpacing:(legacy.letterSpacing||0)*EDITION_DESIGN_SCALE,highlight:legacy.highlightColor&&legacy.highlightColor!=='transparent'?color(legacy.highlightColor):undefined,effect:legacy.effect};}
    const design:TextDesign|undefined=story.typography?.[section];
    if(design)style={...style,font:design.font,size:design.size*EDITION_DESIGN_SCALE,lineHeight:design.size*EDITION_DESIGN_SCALE*design.lineHeight,color:color(design.color),weight:design.weight,italic:design.italic,underline:design.underline,letterSpacing:design.letterSpacing*EDITION_DESIGN_SCALE,align:design.align,shape:section==='body'?undefined:design.shape};
    if(style.weight>400||style.italic)warnings.add('Font weight and italic emphasis may be synthesized in the vector PDF. Review the preview before printing.');
    if(style.effect==='glow')warnings.add('Headline glow is not available in vector PDF export; the saved font, color and other styles are retained.');
    const factor=Math.max(2.5,style.size*layoutScale)/style.size;
    return {...style,size:style.size*factor,lineHeight:style.lineHeight*factor*leading,letterSpacing:style.letterSpacing*factor};
  }
  const withRun=(style:Style,run:EditionRun):Style=>({...style,weight:run.bold?Math.max(700,style.weight):style.weight,italic:!!run.italic||style.italic});
  type Line=EditionRun[];
  const lineWidth=(runs:Line,style:Style)=>runs.reduce((sum,run)=>sum+glyphWidth(run.text,withRun(style,run)),0);
  function wrap(runs:EditionRun[],style:Style,maxWidth=columnWidth):Line[]{
    const result:Line[]=[];let line:Line=[],used=0;
    const flush=()=>{if(line.length){line[line.length-1]={...line[line.length-1],text:line[line.length-1].text.replace(/\s+$/,'')};if(line[line.length-1].text==='')line.pop();if(line.length)result.push(line);}line=[];used=0;};
    const append=(value:EditionRun,width:number)=>{const previous=line[line.length-1];if(previous&&previous.bold===value.bold&&previous.italic===value.italic&&previous.code===value.code)previous.text+=value.text;else line.push({...value});used+=width;};
    for(const run of runs)for(const token of run.text.match(/\s+|\S+/g)||[]){
      if(!line.length&&/^\s+$/.test(token))continue;
      const size=glyphWidth(token,withRun(style,run));
      if(used+size<=maxWidth-.5){append({...run,text:token},size);continue;}
      flush();if(/^\s+$/.test(token))continue;
      if(size<=maxWidth-.5){append({...run,text:token},size);continue;}
      for(const part of Array.from(new Intl.Segmenter(language,{granularity:'grapheme'}).segment(token))){const value={...run,text:part.segment},amount=glyphWidth(part.segment,withRun(style,run));if(line.length&&used+amount>maxWidth-.5)flush();append(value,amount);}
    }flush();return result;
  }
  let page!:PDFPage,col=0,y=0,columnTop=0;
  const contentStyle=(font:string,size:number,lineHeight:number)=>baseStyle(font,size*layoutScale,lineHeight*layoutScale*leading);
  function newPage(){
    if(document.getPageCount()>=EPAPER_LIMITS.maxPages)throw new EditionPageOverflow();
    page=document.addPage([width,height]);page.node.set(PDFName.of('UserUnit'),PDFNumber.of(EPAPER_SHEET.userUnit));page.setTrimBox(0,0,width,height);
    const dateStyle=baseStyle('noto-sans',25,34),dateY=height-margin-25;drawText(page,dateLabel,dateStyle,(width-glyphWidth(dateLabel,dateStyle))/2,dateY);
    const logoWidth=width-2*margin,logoHeight=logo.height*logoWidth/logo.width,logoY=dateY-18-logoHeight;
    if(!measureOnly)page.drawImage(logo,{x:margin,y:logoY,width:logoWidth,height:logoHeight});
    const dpi=logo.width/(logoWidth*EPAPER_SHEET.userUnit/72);if(dpi<300)warnings.add('Masthead image prints at approximately '+Math.round(dpi)+' DPI at this sheet size. A higher-resolution or vector original is required for 300-DPI image detail.');
    if(!measureOnly)page.drawLine({start:{x:margin,y:logoY-12},end:{x:width-margin,y:logoY-12},thickness:1,color:rgb(.12,.14,.18)});col=0;columnTop=logoY-30;y=columnTop;
    for(let i=1;i<columns;i++){const x=margin+i*(columnWidth+gap)-gap/2;if(!measureOnly)page.drawLine({start:{x,y:columnTop+4},end:{x,y:baselineBottom},thickness:.25,color:rgb(.78,.8,.82)});}
  }
  const nextColumn=()=>{col++;if(col===columns)newPage();else y=columnTop;};
  const ensure=(space:number)=>{if(y-space<baselineBottom)nextColumn();};
  function write(runs:EditionRun[],style:Style,indent=0,rightIndent=0){
    const content=wrap(runs,style,columnWidth-indent-rightIndent);
    for(let index=0;index<content.length;index++){
      const line=content[index];ensure(style.lineHeight);
      const measured=lineWidth(line,style),available=columnWidth-indent-rightIndent,spaces=line.reduce((sum,run)=>sum+(run.text.match(/ /g)||[]).length,0);
      const extra=style.align==='justify'&&index<content.length-1&&spaces?(available-measured)/spaces:0;
      let x=margin+col*(columnWidth+gap)+indent+(style.align==='center'?(available-measured)/2:style.align==='right'?available-measured:0);const baseline=y-style.size;
      if(style.highlight)if(!measureOnly)page.drawRectangle({x,y:baseline-style.size*.15,width:measured,height:style.size*1.25,color:rgb(...style.highlight)});
      for(const run of line){const chosen=withRun(style,run),advance=glyphWidth(run.text,chosen)+(run.text.match(/ /g)||[]).length*extra;
        if(run.code)if(!measureOnly)page.drawRectangle({x,y:baseline-style.size*.15,width:advance,height:style.size*1.25,color:rgb(.94,.95,.97)});
        if(style.effect==='shadow')drawText(page,run.text,{...chosen,color:[.55,.55,.55],effect:'none'},x+.65,baseline-.65,extra);
        drawText(page,run.text,chosen,x,baseline,extra);
        if(chosen.underline)if(!measureOnly)page.drawLine({start:{x,y:baseline-style.size*.13},end:{x:x+advance,y:baseline-style.size*.13},thickness:Math.max(.3,style.size*.04),color:rgb(...style.color)});
        if(chosen.strike)if(!measureOnly)page.drawLine({start:{x,y:baseline+style.size*.3},end:{x:x+advance,y:baseline+style.size*.3},thickness:Math.max(.3,style.size*.04),color:rgb(...style.color)});x+=advance;
      }y-=style.lineHeight;
    }
  }
  function writeSection(runs:EditionRun[],style:Style){
    const shape=getStoryShape(style.shape);if(!shape){write(runs,style);return;}
    const image=shapeImages.get(shape.id)!;const inset=columnWidth*shape.inset,innerWidth=columnWidth-2*inset,maximum=columnTop-baselineBottom;
    let fitted={...style,highlight:undefined},padding=style.size*.75,height=wrap(runs,fitted,innerWidth).length*fitted.lineHeight+2*padding;
    for(let attempt=0;height>maximum&&attempt<40;attempt++){fitted={...fitted,size:fitted.size*.9,lineHeight:fitted.lineHeight*.9,letterSpacing:fitted.letterSpacing*.9};padding=fitted.size*.75;height=wrap(runs,fitted,innerWidth).length*fitted.lineHeight+2*padding;}
    if(height>maximum)throw new Error('The shaped text is too long to fit. Shorten the headline or summary.');
    ensure(height);if(!measureOnly)page.drawImage(image,{x:margin+col*(columnWidth+gap),y:y-height,width:columnWidth,height});y-=padding;write(runs,fitted,inset,inset);y-=padding;
    if(image.width/(columnWidth*EPAPER_SHEET.userUnit/72)<300)warnings.add('Shape backgrounds use the supplied image resolution. Text remains vector-sharp.');
  }
  newPage();
  for(let index=0;index<stories.length;index++){
    const story=stories[index],titleStyle=styleFor(story,'headline'),summaryStyle=styleFor(story,'summary'),bodyStyle=styleFor(story,'body');
    const titleLines=wrap([{text:story.title}],titleStyle);ensure(Math.min(columnTop-baselineBottom,titleLines.length*titleStyle.lineHeight+(assets.images[story.id]?220:100)*layoutScale));
    write([{text:story.category+(story.location?' • '+story.location:'')}],{...contentStyle('noto-sans',8,13),color:[.65,.12,.08]});
    y-=4*layoutScale;writeSection([{text:story.title}],titleStyle);y-=5*layoutScale;write([{text:'By '+story.author}],contentStyle('noto-sans',7.5,11));y-=7*layoutScale;
    if(assets.images[story.id]){
      const image=await embedImage(assets.images[story.id]);const photoHeight=Math.min(130*layoutScale,columnWidth*image.height/image.width),photoWidth=photoHeight*image.width/image.height;
      const dpi=image.width/(photoWidth*EPAPER_SHEET.userUnit/72);if(dpi<300)warnings.add('Some story photos are below 300 DPI at the selected physical print size. Text remains vector-sharp; photos retain available source detail.');
      ensure(photoHeight+18*layoutScale);if(!measureOnly)page.drawImage(image,{x:margin+col*(columnWidth+gap)+(columnWidth-photoWidth)/2,y:y-photoHeight,width:photoWidth,height:photoHeight});y-=photoHeight+7*layoutScale;
      if(story.imageCaption){write([{text:story.imageCaption}],contentStyle('noto-sans',7,10));y-=5*layoutScale;}
    }
    if(story.summary.trim()&&(story.typography?.summary?.shape||story.summary.trim()!==story.body.trim())){writeSection(editionInlineRuns(story.summary),summaryStyle);y-=7*layoutScale;}
    for(const block of editionBodyBlocks(story.body)){
      const style=block.kind==='heading'?{...bodyStyle,font:bodyStyle.font,size:bodyStyle.size*1.2,lineHeight:bodyStyle.lineHeight*1.2,weight:700}:bodyStyle;
      if(block.kind==='heading')ensure(style.lineHeight*3);
      write(block.runs,style,block.kind==='quote'?8*layoutScale:0);y-=5*layoutScale;
    }
    // A trailing separator must never create an otherwise empty extra page.
    if(y-14*layoutScale>=baselineBottom)if(!measureOnly)page.drawLine({start:{x:margin+col*(columnWidth+gap),y:y-3*layoutScale},end:{x:margin+col*(columnWidth+gap)+columnWidth,y:y-3*layoutScale},thickness:.5,color:rgb(.72,.73,.75)});y-=18*layoutScale;
    onProgress?.(index+1,stories.length);await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  const pages=document.getPages();pages.forEach((sheet,index)=>{const label='SUNRISE NEWS | '+date+' | '+(index+1)+' / '+pages.length,style=baseStyle('noto-sans',8,11);drawText(sheet,label,style,(width-glyphWidth(label,style))/2,20);});
  document.setTitle('Sunrise News E-Paper - '+date);document.setCreator('Sunrise Newsroom');document.setSubject('320 cm x 530 cm per sheet; vector text. Image print resolution depends on source pixels and physical size.');document.setKeywords(['E-Paper','320 cm x 530 cm','vector text']);
  document.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  return {bytes:measureOnly?new Uint8Array(0):await document.save(),pages:pages.length,warnings:Array.from(warnings),usedColumns:(pages.length-1)*columns+col+1,lastColumnFill:Math.min(1,Math.max(0,(columnTop-y)/(columnTop-baselineBottom)))};
}
