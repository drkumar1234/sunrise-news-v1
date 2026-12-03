/** Target output width; very long clips are bounded to protect browser memory. */
export function clipPixelRatio(width: number, height: number, targetWidth=3840, cropWidth=100, maxPixels=64000000): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0 || ![2480,3840].includes(targetWidth)) throw new Error('Invalid clipping dimensions.');
  if (!Number.isFinite(maxPixels) || maxPixels<=0) throw new Error('Invalid pixel budget.');
  return Math.min(Math.max(2,targetWidth/(width*cropWidth/100)),Math.sqrt(maxPixels/(width*height)),16000/Math.max(width,height));
}
/** Write real 300-DPI PNG pHYs metadata, without resampling or changing image pixels. */
export function pngAt300Dpi(png: Uint8Array): Uint8Array {
  const view=new DataView(png.buffer,png.byteOffset,png.byteLength);
  if(png.length<33||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a)throw new Error('Invalid PNG');
  const chunk=new Uint8Array(21),v=new DataView(chunk.buffer);v.setUint32(0,9);chunk.set([112,72,89,115],4);v.setUint32(8,11811);v.setUint32(12,11811);chunk[16]=1;
  let crc=0xffffffff;for(const byte of Array.from(chunk.subarray(4,17))){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}v.setUint32(17,(crc^0xffffffff)>>>0);
  const parts=[png.subarray(0,33),chunk];let offset=33;
  while(offset<png.length){const length=view.getUint32(offset)+12;if(offset+length>png.length)throw new Error('Invalid PNG chunk');if(view.getUint32(offset+4)!==0x70485973)parts.push(png.subarray(offset,offset+length));offset+=length;}
  const result=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0));let cursor=0;for(const part of parts){result.set(part,cursor);cursor+=part.length;}return result;
}
