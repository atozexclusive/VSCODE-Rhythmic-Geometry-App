/** Finalize MediaRecorder's fragmented MP4 headers for native iOS file playback. */
export async function finalizeOrbitMp4(blob: Blob, seconds: number): Promise<Blob> {
  if (!(seconds > 0) || !Number.isFinite(seconds)) throw new Error('Invalid Orbit recording duration.');
  if (!blob.size) throw new Error('Orbit recording was empty.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  let movieScale = 0;
  const boxes = (start:number,end:number,visit:(type:string,payload:number,end:number)=>void) => {
    for(let cursor=start;cursor+8<=end;) {
      let size=view.getUint32(cursor);let header=8;
      if(size===1){if(cursor+16>end)throw new Error('Truncated MP4 box.');size=Number(view.getBigUint64(cursor+8));header=16;}
      if(size===0)size=end-cursor;
      if(size<header || cursor+size>end)throw new Error('Invalid MP4 box length.');
      const type=String.fromCharCode(...bytes.subarray(cursor+4,cursor+8));
      visit(type,cursor+header,cursor+size);cursor+=size;
    }
  };
  const writeDuration=(offset:number,wide:boolean,scale:number,end:number)=>{
    if(!scale || offset+(wide?8:4)>end)throw new Error('Invalid MP4 duration header.');
    const ticks=Math.round(seconds*scale);
    if(wide)view.setBigUint64(offset,BigInt(ticks));
    else {if(ticks>=0xffffffff)throw new Error('MP4 duration exceeds its timebase.');view.setUint32(offset,ticks);}
  };
  const walk=(start:number,end:number)=>boxes(start,end,(type,p,e)=>{
    if(type==='mvhd' || type==='mdhd') {
      const wide=bytes[p]===1;const scaleOffset=p+(wide?20:12);
      if(scaleOffset+8>e)throw new Error('Truncated MP4 timing header.');
      const scale=view.getUint32(scaleOffset);
      if(type==='mvhd')movieScale=scale;
      writeDuration(scaleOffset+4,wide,scale,e);
    } else if(type==='tkhd')writeDuration(p+(bytes[p]===1?28:20),bytes[p]===1,movieScale,e);
    else if(type==='mehd')writeDuration(p+4,bytes[p]===1,movieScale,e);
    else if(['moov','trak','mdia','mvex'].includes(type))walk(p,e);
  });
  walk(0,bytes.length);
  if(!movieScale)throw new Error('Orbit MP4 is missing its movie header.');
  return new Blob([bytes],{type:'video/mp4'});
}

/** A timeout must fail, never download a partially finalized recording. */
export function recordOrbitClip(recorder:MediaRecorder,seconds:number,onStarted:()=>void):Promise<void>{
 return new Promise((resolve,reject)=>{
  let done=false;let stopTimer:ReturnType<typeof setTimeout>;
  const finish=(error?:Error)=>{if(done)return;done=true;clearTimeout(stopTimer);clearTimeout(timeout);error?reject(error):resolve();};
  const timeout=setTimeout(()=>{finish(new Error('Orbit encoder did not finalize.'));if(recorder.state!=='inactive')recorder.stop();},seconds*1000+15000);
  recorder.onstart=()=>{
   stopTimer=setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},seconds*1000);
   try{onStarted();}catch(error){finish(error as Error);if(recorder.state!=='inactive')recorder.stop();}
  };
  recorder.onstop=()=>finish();recorder.onerror=()=>finish(new Error('Orbit recording failed.'));
  try{recorder.start();}catch(error){finish(error as Error);}
 });
}
