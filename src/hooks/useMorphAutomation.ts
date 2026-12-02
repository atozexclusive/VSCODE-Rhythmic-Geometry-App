import {useEffect,useRef,type MutableRefObject} from 'react';
import type {RiffCycleStudy} from '../lib/riffCycleStudy';
import {applyMorphBlock,morphBlockEntryAt,morphAutomationLevel,setRiffMorphLevel} from '../lib/riffMorph';
import {transformationProgress} from '../lib/riffTransformTiming';
export function useMorphAutomation(study:RiffCycleStudy,active:boolean,playback:MutableRefObject<{referenceProgress:number}>,onChange:(study:RiffCycleStudy)=>void){
 const latest=useRef(study);latest.current=study;
 const a=study.morph?.auto;
 useEffect(()=>{
  if(!active || !a?.enabled)return;
  const initial=latest.current;
  const initialProgress=transformationProgress(initial,playback.current.referenceProgress);
  const period=initial.morph!.original.stepCount;
  let frame=0,lastCycle=-1;
  let startCycle=initial.playing ? Math.ceil(initialProgress/period-1e-8) : Math.floor(initialProgress/period);
  const tick=()=>{
   const current=latest.current,m=current.morph;
   if(m && current.playing && m.auto?.enabled){
    const cycle=Math.floor(transformationProgress(current,playback.current.referenceProgress)/m.original.stepCount);
    if(cycle<lastCycle)startCycle=cycle;
    if(cycle!==lastCycle && cycle>=startCycle){
     lastCycle=cycle;
     if(a.blocks?.length && a.order?.length){
       const entry=morphBlockEntryAt(a.order,cycle-startCycle);
       const block=a.blocks.find(block=>block.id===a.order![entry].blockId);
       if(block){
         const next=applyMorphBlock(current,block.groups);
         onChange({...next,morph:{...next.morph!,auto:{...next.morph!.auto!,activeEntry:entry}}});
       }
     } else {
     const sequence=a.sequence;
     const level=sequence?.length ? sequence[Math.floor((cycle-startCycle)/Math.max(1,a.loops))%sequence.length] : morphAutomationLevel(cycle-startCycle,a.min,a.max,a.loops);
     if(level!==m.level)onChange(setRiffMorphLevel(current,level));
     }
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[active,a?.enabled,a?.min,a?.max,a?.loops,a?.sequence,a?.blocks,a?.order,onChange,playback]);
}
