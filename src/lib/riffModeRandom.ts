import {RIFF_CYCLE_COLORS,type RiffCycleStudy,type RiffCycleSoundPalette} from './riffCycleStudy';
import {applyMorphBlock,morphGroupCounts,selectRiffMorphGrouping} from './riffMorph';
import {canAdoptModulation,chooseModulationSteps,chooseModulationSubdivision,currentModulationStepCount} from './riffModulation';
export type ModeRandomAction='random'|'random-plus'|'remix';
const pick=<T,>(items:readonly T[],rng:()=>number)=>items[Math.min(items.length-1,Math.floor(rng()*items.length))];
function randomizeModePattern(study:RiffCycleStudy,action:ModeRandomAction,rng= Math.random):RiffCycleStudy {
 if(study.modulation){
  if(action==='remix'){
   const active=study.riff.activeSteps.map((_,i)=>i===0 || rng()>.35);
   return {...study,riff:{...study.riff,activeSteps:active,accents:study.riff.accents.map((_,i)=>active[i]&&(i===0||rng()>.8))},modulation:{...study.modulation,entry:study.modulation.entry ? {...study.modulation.entry,riff:study.modulation.entry.riff ?? study.riff}:undefined}};
  }
  const subdivisions=action==='random-plus'?[8,12,16,20,32]:[16];
  const candidates:RiffCycleStudy[]=[];
  for(const sub of subdivisions){
   const base=chooseModulationSubdivision(study,sub);
   for(const count of action==='random-plus'?[2,3,5,7,9,11]:[2,3,5,6]){
    const next=chooseModulationSteps(base,count);
    if(canAdoptModulation(next) && (count!==currentModulationStepCount(study) || sub!==(study.modulation.groupingSubdivision ?? study.reference.subdivision)))candidates.push(next);
   }
  }
  return candidates.length ? pick(candidates,rng) : study;
 }
 if(study.morph){
  if(action==='random'){
   const k=pick([3,4,5,6,7].filter(count=>count!==study.morph!.anchors.length),rng);
   const n=k*2+pick([1,2,3,4,5,6,8],rng);
   // Favor open groups even with five, six or seven accent anchors.
   const allowSingle=rng()<.12;
   const groups=Array(k).fill(n>=k*2?2:1) as number[];
   if(allowSingle)groups[Math.floor(rng()*k)]=1;
   const used=groups.reduce((a,b)=>a+b,0);
   for(let i=used;i<n;i++)groups[Math.floor(rng()*k)]++;
   const next=selectRiffMorphGrouping(study,groups);
   return {...next,playing:study.playing};
  }
  const groups=morphGroupCounts(study);
  if(action==='remix'){
   const next=groups.map(n=>Math.max(1,n+pick([-1,0,1],rng)));
   const result=applyMorphBlock(study,next);
   return {...result,morph:{...result.morph!,auto:result.morph!.auto?{...result.morph!.auto,enabled:false}:undefined}};
  }
  const seed=randomizeModePattern(study,'random',rng);
  const seedGroups=morphGroupCounts(seed);
  let initial=seedGroups.map(n=>Math.max(2,n+pick([-2,-1,1,2,3],rng)));
  if(initial.every((n,i)=>n===seedGroups[i]))initial[0]++;
  while(initial.reduce((a,b)=>a+b,0)>90){
   const index=initial.indexOf(Math.max(...initial));initial[index]--;
  }
  const total=initial.reduce((a,b)=>a+b,0);
  const blocks=['A','B','C'].map((id,index)=>({id,groups:initial.map(n=>Math.max(1,n+(total+index*initial.length<=96 ? index : -index)))}));
  const next=applyMorphBlock(seed,initial);
  return {...next,morph:{...next.morph!,auto:{enabled:true,min:0,max:2,loops:1,blocks,activeEntry:0,order:[{blockId:'A',repeats:1},{blockId:'B',repeats:2},{blockId:'C',repeats:1},{blockId:'B',repeats:1}]}}};
 }
 return study;
}
export function randomizeRiffMode(study:RiffCycleStudy,action:ModeRandomAction,rng=Math.random):RiffCycleStudy {
 if(!study.morph && !study.modulation)return study;
 const generated=randomizeModePattern(study,action,rng);
 const next=generated.morph && !generated.modulation ? {...generated,reference:{...generated.reference,bpm:Math.max(30,Math.min(300,generated.reference.bpm))}} : generated;
 const colors=RIFF_CYCLE_COLORS.filter(color=>color!==study.riff.color);
 const color=pick(colors,rng);
 if(action==='random')return {...next,riff:{...next.riff,color}};
 const palettes: RiffCycleSoundPalette[]=['architectural','deep-architectural','dry-synth','low-pulse','muted-djent'];
 const palette=pick(palettes.filter(p=>p!==study.soundSettings.palette),rng);
 return {...next,riff:{...next.riff,color},soundSettings:{...next.soundSettings,palette}};
}
export function modeRandomTitles(modulation:boolean,morph:boolean){
 return modulation ? {random:'Suggest a clean pulse relationship', 'random-plus':'Explore adventurous pulse relationships',remix:'Vary the riff · keep the pulse relationship'} : morph ? {random:'Choose a new accent grouping','random-plus':'Build related grouping blocks',remix:'Vary subdivisions · keep accent timing'} : undefined;
}
