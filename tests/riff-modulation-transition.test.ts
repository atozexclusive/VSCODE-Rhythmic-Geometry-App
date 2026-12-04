import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRiffCycleStudy, getReferenceStepsPerSecond } from '../src/lib/riffCycleStudy.ts';
import { adoptModulation, chooseModulationSteps, chooseModulationSubdivision, currentModulationGrid, currentModulationStepCount, fitModulationRiff, modulationBpm, modulationBeatCaption, modulationClickEvents, modulationSubdivisionEvents, modulationSubdivisionBloom, modulationPlaybackStage, modulationRelationship } from '../src/lib/riffModulation.ts';
import { createModulationTransition, modulationTransitionStage, modulationTransitionRepetitions, preserveTransitionRiffSettings } from '../src/lib/riffModulationTransition.ts';
import { getRiffPlaybackVoiceEvents } from '../src/lib/riffCycleAudio.ts';
import { implyModulation, establishModulationTempo } from '../src/lib/riffModulation.ts';
import { transformationProgress, transformedRiffEvents } from '../src/lib/riffTransformTiming.ts';

function proposal() {
  const base = createRiffCycleStudy();
  return chooseModulationSteps({ ...base, reference: { ...base.reference, bpm: 120 },
    riff: { ...base.riff, stepCount: 7, activeSteps: [true,false,true,true,false,true,true], accents: [true,false,false,true,false,false,false], resetMode: 'per-bar' },
    riffSequenceEnabled: false, landingEditEnabled: false, overlay: { ...base.overlay, enabled: false } },3);
}

test('transition performs seven audible stages without changing the riff pattern', () => {
  const start = proposal();
  const saved = JSON.stringify(start);
  const plan = createModulationTransition(start,8)!;
  assert.deepEqual(plan.stages.map(modulationPlaybackStage), ['original','original','preview','implied','implied','established','established']);
  assert.equal(plan.stageSteps, modulationRelationship(start).cycleSteps*2);
  assert.deepEqual(plan.stages.map((s,i) => [...new Set(modulationClickEvents(s,plan.stageBoundaries[i]-1e-6,plan.stageBoundaries[i]+12).map(e => e.role))]),
    [['source'],['source'],['source','new'],['new'],['new'],['source'],['source']]);
  for (const stage of plan.stages) {
    assert.equal(stage.riff.stepCount,7);
    assert.deepEqual(stage.riff.activeSteps,start.riff.activeSteps);
    assert.deepEqual(stage.riff.accents,start.riff.accents);
    assert.equal(stage.riff.resetMode,'free');
    assert.equal(getReferenceStepsPerSecond(stage.reference),getReferenceStepsPerSecond(start.reference));
  }
  assert.equal(plan.stages[2].modulation?.riffGrid,undefined);
  assert.equal(plan.stages[5].modulation?.riffGrid?.subdivision,8);
  const fittingBoundary = plan.stageBoundaries[5];
  assert.equal(transformedRiffEvents(plan.stages[5],fittingBoundary-1e-6,fittingBoundary)[0]?.index,0);
  assert.notDeepEqual(transformedRiffEvents(plan.stages[2],fittingBoundary,fittingBoundary+12),transformedRiffEvents(plan.stages[5],fittingBoundary,fittingBoundary+12));
  assert.equal(plan.result.modulation?.riffGrid?.origin,0);
  assert.equal(transformedRiffEvents(plan.result,-1e-6,0)[0]?.index,0);
  assert.equal(plan.result.riff.resetMode,'per-bar');
  assert.equal(plan.result.playing,false);
  assert.equal(JSON.stringify(start),saved);
});

test('replaying an adopted relationship begins with its original tempo and keeps the same destination', () => {
  const selected = proposal();
  const adopted = adoptModulation(selected);
  const plan = createModulationTransition(adopted)!;
  assert.equal(plan.stages[0].reference.bpm,120);
  assert.equal(plan.stages[2].reference.bpm,120);
  assert.equal(plan.stages[5].reference.bpm,160);
  assert.equal(plan.stages[5].modulation?.riffGrid?.subdivision,16);
  assert.equal(adopted.reference.bpm,160);
});

test('stage boundaries use playback progress and stop at completion', () => {
  const plan = createModulationTransition(proposal())!;
  assert.equal(modulationTransitionStage(0,plan.stageBoundaries),0);
  for (let i=1;i<plan.stageBoundaries.length;i++) {
    assert.equal(modulationTransitionStage(plan.stageBoundaries[i]-.001,plan.stageBoundaries),i-1);
    assert.equal(modulationTransitionStage(plan.stageBoundaries[i],plan.stageBoundaries),i);
  }
  assert.equal(modulationTransitionStage(plan.stageBoundaries[7]+100,plan.stageBoundaries),7);
  assert.equal(createModulationTransition(createRiffCycleStudy()),null);
  assert.equal(createModulationTransition(proposal(),5),null);
});

test('a chained proposal keeps the current fitted riff spacing until the final stage', () => {
  const fitted = fitModulationRiff(adoptModulation(proposal()),8);
  const next = chooseModulationSteps(fitted,3);
  const plan = createModulationTransition(next,16)!;
  for (const stage of plan.stages.slice(0,3)) {
    assert.deepEqual(stage.modulation?.riffGrid,next.modulation?.riffGrid);
  }
  assert.equal(plan.stages[5].modulation?.riffGrid?.subdivision,16);
});

test('grouping subdivision changes the proposed tempo without changing the source riff', () => {
  const selected = proposal();
  for (const [subdivision,bpm,caption] of [
    [8,80,'3 eighth notes = new pulse'],
    [20,200,'3 quintuplets = new pulse'],
    [32,320,'3 thirty-second notes = new pulse'],
  ] as const) {
    const next = chooseModulationSubdivision(selected,subdivision);
    assert.equal(currentModulationGrid(next).subdivision,subdivision);
    assert.ok(Math.abs(currentModulationStepCount(next)-3)<1e-8);
    assert.ok(Math.abs(modulationBpm(next)-bpm)<1e-8);
    assert.equal(modulationBeatCaption(next),caption);
    assert.deepEqual(next.reference,selected.reference);
    assert.deepEqual(next.riff,selected.riff);
    assert.deepEqual(modulationClickEvents(next,-1e-6,12),modulationClickEvents(selected,-1e-6,12));
    assert.equal(currentModulationGrid(createRiffCycleStudy(JSON.parse(JSON.stringify(next)))).subdivision,subdivision);
  }
  const adopted = adoptModulation(selected);
  const next = chooseModulationSubdivision(adopted,8);
  assert.equal(next.modulation?.adopted,false);
  assert.equal(next.reference.bpm,160);
  assert.equal(currentModulationStepCount(next),3);
  assert.ok(Math.abs(modulationBpm(next)-160*2/3)<1e-8);
  assert.equal(createModulationTransition(selected,20)?.result.modulation?.riffGrid?.subdivision,20);
});


test('every stage opens with its active pulse on beat one',()=>{
 const plan=createModulationTransition(proposal())!;
 for(let i=0;i<7;i++){
  const boundary=plan.stageBoundaries[i];
  const events=modulationClickEvents(plan.stages[i],boundary-1e-6,boundary);
  assert.ok(events.some(e=>e.role===(i===3||i===4?'new':'source')));
  if(i===2)assert.ok(events.some(e=>e.role==='new'));
 }
});


test('all stages finish complete shape cycles, including the opening and four-cycle finale',()=>{
 const plan=createModulationTransition(proposal())!;
 assert.deepEqual(plan.stages.map(s=>s.pulseLayerVisible),[false,true,true,true,false,false,true]);
 assert.deepEqual(plan.stages.map(s=>s.subdivisionSoundEnabled),[false,true,true,true,false,false,true]);
 const intro=plan.stages[0];
 const introSteps=modulationRelationship(intro).cycleSteps*2;
 assert.equal(plan.stageBoundaries[1],introSteps);
 assert.equal(intro.modulation!.hideRiff,proposal().modulation!.hideRiff);
 assert.equal(modulationSubdivisionEvents(intro,-1e-6,introSteps-1e-6).length,0);
 const introEvents=modulationClickEvents(intro,-1e-6,introSteps-1e-6);
 assert.ok(introEvents.every(e=>e.role==='source'));
 for(let i=1;i<plan.stages.length;i++){
  const stage=plan.stages[i], relation=modulationRelationship(stage), cycles=i===6?4:2;
  assert.equal(plan.stageBoundaries[i+1]-plan.stageBoundaries[i],relation.cycleSteps*cycles);
  const start=plan.stageBoundaries[i], end=plan.stageBoundaries[i+1];
  const events=modulationClickEvents(stage,start-1e-6,end-1e-6);
  assert.equal(events.filter(e=>e.role==='source').length,i===3||i===4 ? 0 : relation.sourceBeats*cycles);
  assert.equal(events.filter(e=>e.role==='new').length,i===2||i===3||i===4 ? relation.newBeats*cycles : 0);
  const subdivisions=modulationSubdivisionEvents(stage,start-1e-6,end-1e-6);
  assert.equal(subdivisions.length,stage.pulseLayerVisible ? relation.gridCount*cycles : 0);
  for(const boundary of [start,end]) {
   const local=boundary-(stage.modulation!.transitionOrigin ?? 0);
   assert.ok(Math.abs(local/relation.cycleSteps-Math.round(local/relation.cycleSteps))<1e-8);
  }
 }
});


test('different repetition counts preserve complete cycles at every handoff',()=>{
 for(const subdivision of [8,12,16,20,32]) {
  const counts=[1,3,2,4,1,3,5];
  const plan=createModulationTransition(proposal(),subdivision,counts)!;
  assert.deepEqual(plan.repetitions,counts);
  for(let i=0;i<plan.stages.length;i++){
   const stage=plan.stages[i], cycle=modulationRelationship(stage).cycleSteps;
   assert.equal(plan.stageBoundaries[i+1]-plan.stageBoundaries[i],cycle*counts[i]);
   for(const boundary of [plan.stageBoundaries[i],plan.stageBoundaries[i+1]]) {
    const phase=transformationProgress(stage,boundary)/cycle;
    assert.ok(Math.abs(phase-Math.round(phase))<1e-8,`stage ${i} / subdivision ${subdivision} ends at the top`);
   }
  }
 }
});

test('riff off remains off in every stage, the kept result, and live setting changes',()=>{
 const start=proposal();
 const hidden={...start,riff:{...start.riff,soundEnabled:false},modulation:{...start.modulation!,hideRiff:true,transitionRepetitions:[1,2,3,4,5,6,7]}};
 const plan=createModulationTransition(hidden)!;
 assert.deepEqual(plan.repetitions,[1,2,3,4,5,6,7]);
 for(const stage of [...plan.stages,plan.result]){
  assert.equal(stage.modulation!.hideRiff,true);
  assert.equal(stage.riff.soundEnabled,false);
 }
 const visiblePlan=createModulationTransition(start)!;
 for(const stage of visiblePlan.stages){
  const updated=preserveTransitionRiffSettings(stage,hidden);
  assert.equal(updated.modulation!.hideRiff,true);
  assert.equal(updated.riff.soundEnabled,false);
 }
});

test('repetition inputs stay in a safe whole-cycle range',()=>{
 assert.deepEqual(modulationTransitionRepetitions([0,-2,1.8,100,NaN,Infinity]),[1,1,2,32,2,2,4]);
});


test('turning subdivisions on does not resurrect the note before the downbeat',()=>{
 const plan=createModulationTransition(proposal())!;
 for(const index of [1,6]) {
  const study=plan.stages[index];
  const start=plan.stageBoundaries[index];
  const relation=modulationRelationship(study);
  const previousPhase=1-1/relation.gridCount;
  assert.equal(study.modulation!.subdivisionStart,start);
  assert.equal(modulationSubdivisionBloom(study,start,previousPhase),0);
  assert.equal(modulationSubdivisionBloom(study,start+.001,previousPhase),0);
  assert.equal(modulationSubdivisionBloom(study,start,0),1);
  assert.ok(modulationSubdivisionBloom(study,start+.001,0)>0);
  assert.ok(modulationSubdivisionBloom(study,start+relation.gridUnit,1/relation.gridCount)>.99);
  assert.equal(modulationSubdivisionEvents(study,start-1e-6,start)[0],start);
 }
 assert.equal(plan.result.modulation!.subdivisionStart,undefined);
});


test('the outer pulse returns to the original metronome voice after adopting the new tempo',()=>{
 const plan=createModulationTransition(proposal())!;
 for(let index=0;index<plan.stages.length;index++) {
  const stage=plan.stages[index];
  const after=plan.stageBoundaries[index]-1e-6, through=plan.stageBoundaries[index+1]-1e-6;
  const events=modulationClickEvents(stage,after,through);
  const expected=index===3||index===4 ? ['new'] : index===2 ? ['new','source'] : ['source'];
  assert.deepEqual([...new Set(events.map(event=>event.voice))].sort(),expected);
  assert.ok(events.every(event=>event.gain===1),'pulse clicks are even, without accents');
 }
 const implied=implyModulation(proposal());
 const established=establishModulationTempo(implied);
 assert.equal(established.modulation!.sourceVoice,'source');
 assert.equal(established.modulation!.newVoice,'new');
 const savedOld={...established,modulation:{...established.modulation!,sourceVoice:'new' as const}};
 assert.ok(modulationClickEvents(savedOld,-1e-6,24).every(event=>event.voice==='source'),'older adopted scenes also use the reference voice');
});

test('bar snare accents do not leak into Modulate, while ordinary Riff retains its backing parts',()=>{
 const base=createRiffCycleStudy({voiceEvents:[
  {voice:'drums',instrument:'snare',surface:'beat',index:1},
  {voice:'drums',instrument:'snare',surface:'beat',index:3},
 ]});
 assert.equal(getRiffPlaybackVoiceEvents(base).length,2);
 const start=proposal();
 const modulated={...start,voiceEvents:base.voiceEvents,backbeatSoundEnabled:true,showAlignmentMarkers:true};
 const plan=createModulationTransition(modulated)!;
 for(const stage of [...plan.stages,plan.result]) {
  assert.deepEqual(getRiffPlaybackVoiceEvents(stage),[]);
  assert.ok(modulationClickEvents(stage,-1e-6,1000).every(event=>event.gain===1));
 }
});
