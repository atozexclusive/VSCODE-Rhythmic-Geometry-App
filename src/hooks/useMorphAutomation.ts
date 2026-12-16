import {useEffect,useRef,type MutableRefObject} from 'react';
import type {RiffCycleStudy} from '../lib/riffCycleStudy';
import {applyMorphBlock,morphBlockEntryAt,morphAutomationLevel,setRiffMorphLevel} from '../lib/riffMorph';
import {transformationProgress} from '../lib/riffTransformTiming';
export function useMorphAutomation(study:RiffCycleStudy,active:boolean,playback:MutableRefObject<{referenceProgress:number}>,onChange:(study:RiffCycleStudy)=>void){
 const fills = useRef(new Set<HTMLElement>());
 const latest=useRef(study);latest.current=study;
 const a=study.morph?.auto;
 useEffect(()=>{
  if(!active || !a)return;
  const paint = (fraction: number) => {
    for (const node of fills.current) node.style.transform = 'scaleX(' + Math.min(1,Math.max(0,fraction)) + ')';
  };
  if(a.auditionEntry !== undefined) {
    let frame = 0;
    const finish = () => {
      const current = latest.current;
      const morph = current.morph;
      if (!morph?.auto || morph.auto.auditionEntry === undefined) return;
      if (current.playing && playback.current.referenceProgress < morph.original.stepCount) {
        paint(playback.current.referenceProgress / morph.original.stepCount);
        frame = requestAnimationFrame(finish);
        return;
      }
      const auto = {...morph.auto, auditionEntry:undefined, activeEntry:0};
      const first = auto.blocks?.find(b => b.id === auto.order?.[0]?.blockId);
      const next = auto.enabled && first ? applyMorphBlock(current,first.groups) : current;
      playback.current.referenceProgress = 0;
      onChange({...next,playing:false,morph:{...next.morph!,auto}});
    };
    frame = requestAnimationFrame(finish);
    return () => cancelAnimationFrame(frame);
  }
  if(!a.enabled)return;
  const initial=latest.current;
  const initialProgress=transformationProgress(initial,playback.current.referenceProgress);
  const period=initial.morph!.original.stepCount;
  let frame=0,lastCycle=-1;
  let startCycle=initial.playing ? Math.ceil(initialProgress/period-1e-8) : Math.floor(initialProgress/period);
  let entryStart = 0, entryLength = 1;
  const tick=()=>{
   const current=latest.current,m=current.morph;
   if(m && current.playing && m.auto?.enabled){
    const position=transformationProgress(current,playback.current.referenceProgress)/m.original.stepCount;
    const cycle=Math.floor(position);
    if(cycle<lastCycle)startCycle=cycle;
    if(cycle!==lastCycle && cycle>=startCycle){
     lastCycle=cycle;
     if(a.blocks?.length && a.order?.length){
       const entry=morphBlockEntryAt(a.order,cycle-startCycle);
       const length = a.order.reduce((n,row)=>n+row.repeats,0);
       entryStart = cycle - (cycle-startCycle)%length + a.order.slice(0,entry).reduce((n,row)=>n+row.repeats,0);
       entryLength = a.order[entry].repeats;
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
    if (a.order?.length && cycle >= startCycle) paint((position-entryStart)/entryLength);
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[active,a?.auditionEntry,a?.enabled,a?.min,a?.max,a?.loops,a?.sequence,a?.blocks,a?.order,onChange,playback]);
 return fills.current;
}
