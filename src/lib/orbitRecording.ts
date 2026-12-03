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
  // Fragment timestamps/sample durations also participate in native player length.
  // Fixing mvhd alone does not fix an unknown final trun sample duration.
  const tracks = new Map<number,{scale:number;video:boolean}>();
  const scanTrack=(start:number,end:number)=>{
    let id=0,scale=0,video=false;
    const scan=(a:number,b:number)=>boxes(a,b,(type,p,e)=>{
      if(type==='tkhd')id=view.getUint32(p+(bytes[p]===1?20:12));
      if(type==='mdhd')scale=view.getUint32(p+(bytes[p]===1?20:12));
      if(type==='hdlr')video=String.fromCharCode(...bytes.subarray(p+8,p+12))==='vide';
      if(type==='mdia')scan(p,e);
    });
    scan(start,end);if(id&&scale)tracks.set(id,{scale,video});
  };
  boxes(0,bytes.length,(type,p,e)=>{if(type==='moov')boxes(p,e,(type,p,e)=>{if(type==='trak')scanTrack(p,e);});});
  const origins=new Map<number,number>();
  const flags=(p:number)=>view.getUint32(p)&0xffffff;
  const fixDuration=(offset:number,track:{scale:number;video:boolean})=>{
    const duration=view.getUint32(offset);
    if(duration>Math.ceil(seconds*track.scale))view.setUint32(offset,Math.max(1,Math.round(track.video?track.scale/60:1024)));
  };
  boxes(0,bytes.length,(type,p,e)=>{
    if(type!=='moof')return;
    boxes(p,e,(type,p,e)=>{
      if(type!=='traf')return;
      let id=0;
      boxes(p,e,(type,p)=>{if(type==='tfhd')id=view.getUint32(p+4);});
      const track=tracks.get(id);if(!track)return;
      boxes(p,e,(type,p,e)=>{
        const f=flags(p);
        if(type==='tfhd'){
          let offset=p+8;if(f&1)offset+=8;if(f&2)offset+=4;
          if(f&8){if(offset+4>e)throw new Error('Truncated fragment duration.');fixDuration(offset,track);}
        }
        if(type==='tfdt'){
          const wide=bytes[p]===1;const offset=p+4;
          const time=wide?Number(view.getBigUint64(offset)):view.getUint32(offset);
          if(!origins.has(id))origins.set(id,time>seconds*track.scale?time:0);
          const normalized=Math.max(0,time-origins.get(id)!);
          if(wide)view.setBigUint64(offset,BigInt(normalized));else view.setUint32(offset,normalized);
        }
        if(type==='trun'){
          const count=view.getUint32(p+4);let offset=p+8;
          if(f&1)offset+=4;if(f&4)offset+=4;
          const stride=((f&0x100?1:0)+(f&0x200?1:0)+(f&0x400?1:0)+(f&0x800?1:0))*4;
          if(count*stride>e-offset)throw new Error('Truncated fragment samples.');
          if(f&0x100)for(let i=0;i<count;i++)fixDuration(offset+i*stride,track);
        }
      });
    });
  });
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
