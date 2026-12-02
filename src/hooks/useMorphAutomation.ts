import {useEffect,useRef,type MutableRefObject} from 'react';
import type {RiffCycleStudy} from '../lib/riffCycleStudy';
import {morphAutomationLevel,setRiffMorphLevel} from '../lib/riffMorph';
import {transformationProgress} from '../lib/riffTransformTiming';
export function useMorphAutomation(study:RiffCycleStudy,active:boolean,playback:MutableRefObject<{referenceProgress:number}>,onChange:(study:RiffCycleStudy)=>void){
 const latest=useRef(study);latest.current=study;
 const a=study.morph?.auto;
 useEffect(()=>{
  if(!active || !a?.enabled)return;
  let frame=0,lastCycle=-1,startCycle:number|null=null;
  const tick=()=>{
   const current=latest.current,m=current.morph;
   if(m && current.playing && m.auto?.enabled){
    const cycle=Math.floor(transformationProgress(current,playback.current.referenceProgress)/m.original.stepCount);
    if(startCycle===null || cycle<lastCycle){startCycle=cycle+1;lastCycle=cycle;}
    if(cycle!==lastCycle){
     lastCycle=cycle;
     const level=morphAutomationLevel(cycle-startCycle,a.min,a.max,a.loops);
     if(level!==m.level)onChange(setRiffMorphLevel(current,level));
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[active,a?.enabled,a?.min,a?.max,a?.loops,onChange,playback]);
}
