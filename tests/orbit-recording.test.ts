import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finalizeOrbitMp4,recordOrbitClip} from '../src/lib/orbitRecording.ts';
const box=(type:string,payload:Uint8Array)=>{const bytes=new Uint8Array(payload.length+8);new DataView(bytes.buffer).setUint32(0,bytes.length);bytes.set([...type].map(c=>c.charCodeAt(0)),4);bytes.set(payload,8);return bytes;};
const concat=(...arrays:Uint8Array[])=>{const bytes=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let i=0;for(const a of arrays){bytes.set(a,i);i+=a.length;}return bytes;};
const timing=(wide:boolean,scale:number)=>{const bytes=new Uint8Array(48);const view=new DataView(bytes.buffer);bytes[0]=wide?1:0;view.setUint32(wide?20:12,scale);if(wide)view.setBigUint64(24,0xffffffffffffffffn);else view.setUint32(16,0xffffffff);return bytes;};
for(const wide of [false,true])test(`finalizes unknown MP4 durations (${wide?'64':'32'} bit) without changing media payload`,async()=>{
 const track=new Uint8Array(48);track[0]=wide?1:0;
 const movie=box('mvhd',timing(wide,300));const tkhd=box('tkhd',track);const media=box('mdia',box('mdhd',timing(wide,48000)));
 const payload=new Uint8Array([9,2,7,1]);
 const bytes=concat(box('moov',concat(movie,box('trak',concat(tkhd,media)))),box('mdat',payload));
 const fixed=new Uint8Array(await (await finalizeOrbitMp4(new Blob([bytes]),8)).arrayBuffer());const view=new DataView(fixed.buffer);
 const durationOffset=wide?24:16;
 assert.equal(wide?Number(view.getBigUint64(16+durationOffset)):view.getUint32(16+durationOffset),2400);
 assert.deepEqual(fixed.slice(-4),payload);
 assert.equal(fixed.length,bytes.length);
 assert.notDeepEqual(fixed,bytes);
});
test('rejects empty encoder output',async()=>{await assert.rejects(finalizeOrbitMp4(new Blob(),8),/empty/);});
test('starts without periodic chunks and waits for final stop',async()=>{
 let startArgs:any[]=[];let resolveStop!:()=>void;const old=globalThis.setTimeout;
 const timers:Function[]=[];
 globalThis.setTimeout=((fn:Function)=>{timers.push(fn);return 1;}) as any;
 try{
 const recorder={state:'recording',start(...args:any[]){startArgs=args;this.onstart();},stop(){this.state='inactive';resolveStop=()=>this.onstop();}} as any;
 let finished=false;
 const promise=recordOrbitClip(recorder,8,()=>{}).then(()=>{finished=true;});
 assert.deepEqual(startArgs,[]);
 timers[1]();await Promise.resolve();assert.equal(finished,false);
 resolveStop();await promise;assert.equal(finished,true);
 }finally{globalThis.setTimeout=old;}
});
test('repairs an unknown final fragment duration and rebases an uptime timestamp',async()=>{
 const tk=new Uint8Array(48);new DataView(tk.buffer).setUint32(12,1);
 const handler=new Uint8Array(16);handler.set([... 'vide'].map(c=>c.charCodeAt(0)),8);
 const trun=new Uint8Array(20);const run=new DataView(trun.buffer);run.setUint32(0,0x100);run.setUint32(4,3);run.setUint32(8,10);run.setUint32(12,10);run.setUint32(16,0xffffffff);
 const tfhd=new Uint8Array(8);new DataView(tfhd.buffer).setUint32(4,1);
 const tfdt=new Uint8Array(8);new DataView(tfdt.buffer).setUint32(4,4294960000);
 const input=concat(box('moov',concat(box('mvhd',timing(false,600)),box('trak',concat(box('tkhd',tk),box('mdia',concat(box('mdhd',timing(false,600)),box('hdlr',handler))))))),box('moof',box('traf',concat(box('tfhd',tfhd),box('tfdt',tfdt),box('trun',trun)))),box('mdat',new Uint8Array([1,2,3])));
 const result=new Uint8Array(await (await finalizeOrbitMp4(new Blob([input]),8)).arrayBuffer());
 const text=new TextDecoder('latin1').decode(result);const view=new DataView(result.buffer);
 assert.equal(view.getUint32(text.indexOf('trun')+4+16),10);
 assert.equal(view.getUint32(text.indexOf('tfdt')+4+4),0);
 assert.deepEqual(result.slice(-3),new Uint8Array([1,2,3]));
});
