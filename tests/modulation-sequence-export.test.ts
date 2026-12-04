import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRiffCycleStudy,getReferenceStepsPerSecond} from '../src/lib/riffCycleStudy.ts';
import {chooseModulationSteps,modulationPlaybackStage,modulationClickEvents,modulationSubdivisionEvents} from '../src/lib/riffModulation.ts';
import {createModulationTransition} from '../src/lib/riffModulationTransition.ts';
import {fitModulationSequence,modulationExportStudyAt,modulationSequenceWindows} from '../src/lib/modulationSequenceExport.ts';
for(const seconds of [8,15,30,60,120]) test(`${seconds}s clip preserves seven complete musical stages without changing musical tempos`,()=>{
 const base=createRiffCycleStudy();
 const study=chooseModulationSteps({...base,riffSequenceEnabled:false,landingEditEnabled:false,overlay:{...base.overlay,enabled:false}},3);
 const plan=createModulationTransition(study,16)!;
 const before=JSON.stringify(plan);
 const sequence=fitModulationSequence(plan,seconds);
 assert.equal(sequence.boundaries[7]/sequence.rate,sequence.seconds);
 assert.equal(sequence.seconds,plan.stageBoundaries[7]/sequence.rate);
 assert.deepEqual(sequence.stages.map(s=>s.reference.bpm),plan.stages.map(s=>s.reference.bpm));
 assert.deepEqual([0,1,2,3,4,5,6].map(i=>modulationPlaybackStage(modulationExportStudyAt(sequence,sequence.boundaries[i]+.001))),['original','original','preview','implied','implied','established','established']);
 for(const stage of sequence.stages)assert.equal(getReferenceStepsPerSecond(stage.reference),sequence.rate);
 assert.equal(sequence.stages[5].modulation!.transitionOrigin,sequence.boundaries[5]);
 const events=sequence.stages.flatMap((stage,index)=>modulationClickEvents(stage,sequence.boundaries[index]-1e-6,sequence.boundaries[index+1]-1e-6));
 assert.ok(events.every(e=>e.time>=0&&e.time<sequence.boundaries[7]));
 assert.equal(JSON.stringify(plan),before);
});


test('clock ticks crossing handoffs include every beat exactly once, without waiting for UI state',()=>{
 const base=createRiffCycleStudy();
 const study=chooseModulationSteps({...base,riffSequenceEnabled:false,landingEditEnabled:false,overlay:{...base.overlay,enabled:false}},3);
 const plan=createModulationTransition(study,16,[1,2,1,3,1,2,4])!;
 const sequence=fitModulationSequence(plan);
 const end=sequence.boundaries[sequence.boundaries.length-1];
 const events=(after:number,through:number)=>modulationSequenceWindows(sequence,after,through).flatMap(window=>[
  ...modulationClickEvents(window.study,window.after,window.through).map(e=>({time:e.time,kind:e.voice})),
  ...modulationSubdivisionEvents(window.study,window.after,window.through).map(time=>({time,kind:'subdivision'})),
 ]).sort((a,b)=>a.time-b.time||a.kind.localeCompare(b.kind));
 const expected=events(-1e-6,end);
 for(const jump of [.13,3.17,17.3]) {
  const actual=[];
  let previous=-1e-6;
  for(let progress=0;previous<end;progress=Math.min(end,progress+jump)) {
   actual.push(...events(previous,progress));
   previous=progress;
   if(progress===end)break;
  }
  actual.sort((a,b)=>a.time-b.time||a.kind.localeCompare(b.kind));
  assert.deepEqual(actual,expected,`no missing or duplicate beats for ${jump}-step frames`);
 }
 for(let i=1;i<sequence.stages.length;i++) {
  const boundary=sequence.boundaries[i];
  const windows=modulationSequenceWindows(sequence,boundary-.05,boundary+.05);
  assert.equal(windows.length,2);
  const newBeat=modulationClickEvents(windows[1].study,windows[1].after,windows[1].through);
  assert.ok(newBeat.some(event=>Math.abs(event.time-boundary)<1e-8));
 }
});
