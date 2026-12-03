import { PDFDocument, PDFName, PDFNumber, PDFHexString, rgb, PrintScaling, beginText, endText, setFontAndSize, setTextMatrix, showText, setFillingRgbColor, type PDFPage, type PDFFont } from 'pdf-lib';
import * as fontkit from 'fontkit';
import type { Font } from 'fontkit';
import { EPAPER_SHEET, type EpaperStory } from './epaper-generator';

export interface EpaperAssets { logo:Uint8Array; bodyFont:Uint8Array; headingFont:Uint8Array; images:Record<string,Uint8Array>; }
type Face={pdf:PDFFont;font:Font};
const clean=(text:string)=>text.replace(/\[([^\]]+)\]\([^\s)]+\)/g,'$1').replace(/\*\*|__|`/g,'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');

/** Native vector glyphs with Indic shaping offsets; never rasterize Telugu text. */
export async function createEpaperPdf(stories:EpaperStory[],date:string,language:'te'|'en',assets:EpaperAssets,onProgress?:(done:number,total:number)=>void):Promise<{bytes:Uint8Array;pages:number}> {
  if(stories.length<10||stories.length>15||new Set(stories.map(story=>story.id)).size!==stories.length)throw new Error('Select 10 to 15 different stories.');
  const document=await PDFDocument.create();
  // Use full fonts: current Fontkit shaping with pdf-lib's stable embedding interface.
  document.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const body:Face={pdf:await document.embedFont(assets.bodyFont),font:fontkit.create(assets.bodyFont as unknown as Buffer) as Font};
  const heading:Face={pdf:await document.embedFont(assets.headingFont),font:fontkit.create(assets.headingFont as unknown as Buffer) as Font};
  const width=EPAPER_SHEET.widthCm*10*72/25.4/EPAPER_SHEET.userUnit;
  const height=EPAPER_SHEET.heightCm*10*72/25.4/EPAPER_SHEET.userUnit;
  const margin=30,gap=18,columns=4,columnWidth=(width-2*margin-(columns-1)*gap)/columns;
  const baselineBottom=38;
  const dateLabel=new Date(date+'T12:00:00Z').toLocaleDateString(language==='te'?'te-IN':'en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
  const embedImage=async(bytes:Uint8Array)=>bytes[0]===0xff&&bytes[1]===0xd8?document.embedJpg(bytes):document.embedPng(bytes);
  const logo=await embedImage(assets.logo);
  const resources=new Map<PDFPage,Map<PDFFont,PDFName>>();
  const run=(text:string,face:Face)=>face.font.layout(text);
  const textWidth=(text:string,face:Face,size:number)=>run(text,face).positions.reduce((sum,pos)=>sum+pos.xAdvance,0)*size/face.font.unitsPerEm;
  function drawText(page:PDFPage,text:string,face:Face,size:number,x:number,y:number,color:[number,number,number]=[.1,.12,.15]){
    if(!text)return;
    const shaped=run(text,face),encoded=face.pdf.encodeText(text).asString(),scale=size/face.font.unitsPerEm;
    if(encoded.length!==shaped.glyphs.length*4)throw new Error('Unable to shape this edition font.');
    let keys=resources.get(page);if(!keys){keys=new Map();resources.set(page,keys);}
    let name=keys.get(face.pdf);if(!name){name=page.node.newFontDictionary('EditionFont',face.pdf.ref);keys.set(face.pdf,name);}
    const operators=[beginText(),setFontAndSize(name,size),setFillingRgbColor(...color)];
    let advance=0;
    shaped.positions.forEach((position,index)=>{
      operators.push(setTextMatrix(1,0,0,1,x+advance+position.xOffset*scale,y+position.yOffset*scale),showText(PDFHexString.of(encoded.slice(index*4,index*4+4))));
      advance+=position.xAdvance*scale;
    });
    operators.push(endText());page.pushOperators(...operators);
  }
  function lines(text:string,face:Face,size:number,maxWidth=columnWidth):string[]{
    const result:string[]=[];let line='';
    for(const word of clean(text).trim().split(/\s+/)){
      if(!word)continue;
      if(textWidth(line?line+' '+word:word,face,size)<=maxWidth){line=line?line+' '+word:word;continue;}
      if(line){result.push(line);line='';}
      if(textWidth(word,face,size)<=maxWidth){line=word;continue;}
      const segments=Array.from(new Intl.Segmenter(language,{granularity:'grapheme'}).segment(word),part=>part.segment);
      for(const part of segments){if(line&&textWidth(line+part,face,size)>maxWidth){result.push(line);line='';}line+=part;}
    }
    if(line)result.push(line);return result;
  }
  let page!:PDFPage,col=0,y=0,columnTop=0;
  function newPage(){
    page=document.addPage([width,height]);page.node.set(PDFName.of('UserUnit'),PDFNumber.of(EPAPER_SHEET.userUnit));page.setTrimBox(0,0,width,height);
    const dateSize=25,dateY=height-margin-dateSize;
    drawText(page,dateLabel,body,dateSize,(width-textWidth(dateLabel,body,dateSize))/2,dateY);
    const logoWidth=width-2*margin,logoHeight=logo.height*logoWidth/logo.width;
    const logoY=dateY-18-logoHeight;
    page.drawImage(logo,{x:margin,y:logoY,width:logoWidth,height:logoHeight});
    page.drawLine({start:{x:margin,y:logoY-12},end:{x:width-margin,y:logoY-12},thickness:1,color:rgb(.12,.14,.18)});
    col=0;columnTop=logoY-30;y=columnTop;
    for(let i=1;i<columns;i++){const x=margin+i*(columnWidth+gap)-gap/2;page.drawLine({start:{x,y:columnTop+4},end:{x,y:baselineBottom},thickness:.25,color:rgb(.78,.8,.82)});}
  }
  const nextColumn=()=>{col++;if(col===columns)newPage();else y=columnTop;};
  const ensure=(space:number)=>{if(y-space<baselineBottom)nextColumn();};
  const writeLines=(content:string[],face:Face,size:number,lineHeight:number,color?:[number,number,number])=>{
    for(const line of content){ensure(lineHeight);drawText(page,line,face,size,margin+col*(columnWidth+gap),y-size,color);y-=lineHeight;}
  };
  newPage();
  for(let index=0;index<stories.length;index++){
    const story=stories[index],titleLines=lines(story.title,heading,17);
    ensure(Math.min(columnTop-baselineBottom,titleLines.length*23+(assets.images[story.id]?220:100)));
    writeLines(lines(story.category+(story.location?' • '+story.location:''),body,8),body,8,13,[.65,.12,.08]);
    y-=4;writeLines(titleLines,heading,17,23);y-=5;
    writeLines(lines('By '+story.author,body,7.5),body,7.5,11);y-=7;
    if(assets.images[story.id]){
      const image=await embedImage(assets.images[story.id]);
      const photoHeight=Math.min(130,columnWidth*image.height/image.width),photoWidth=photoHeight*image.width/image.height;
      ensure(photoHeight+18);page.drawImage(image,{x:margin+col*(columnWidth+gap)+(columnWidth-photoWidth)/2,y:y-photoHeight,width:photoWidth,height:photoHeight});y-=photoHeight+7;
      if(story.imageCaption){writeLines(lines(story.imageCaption,body,7),body,7,10);y-=5;}
    }
    if(story.summary.trim()&&story.summary.trim()!==story.body.trim()){writeLines(lines(story.summary,heading,10),heading,10,15);y-=7;}
    for(const paragraph of story.body.split(/\r?\n/).map(value=>value.trim()).filter(Boolean)){
      if(/^```/.test(paragraph))continue;
      const isHeading=/^#{1,3}\s+/.test(paragraph),text=paragraph.replace(/^#{1,3}\s+|^>\s+/,'');
      const face=isHeading?heading:body,size=isHeading?11:9.5,lineHeight=isHeading?16:14.5;
      if(isHeading)ensure(lineHeight*3);
      writeLines(lines(text,face,size),face,size,lineHeight);y-=5;
    }
    ensure(14);page.drawLine({start:{x:margin+col*(columnWidth+gap),y:y-3},end:{x:margin+col*(columnWidth+gap)+columnWidth,y:y-3},thickness:.5,color:rgb(.72,.73,.75)});y-=18;
    onProgress?.(index+1,stories.length);
    await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  const pages=document.getPages();
  pages.forEach((sheet,index)=>{const label=`SUNRISE NEWS | ${date} | ${index+1} / ${pages.length}`;drawText(sheet,label,body,8,(width-textWidth(label,body,8))/2,20);});
  document.setTitle(`Sunrise News E-Paper - ${date}`);document.setCreator('Sunrise Newsroom');document.setSubject('320 cm x 530 cm per sheet; vector text; 300 DPI print target. Photos retain source resolution.');document.setKeywords(['E-Paper','320 cm x 530 cm','300 DPI','vector text']);
  document.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  return {bytes:await document.save(),pages:pages.length};
}
