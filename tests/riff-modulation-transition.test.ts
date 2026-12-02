import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRiffCycleStudy, getReferenceStepsPerSecond } from '../src/lib/riffCycleStudy.ts';
import { adoptModulation, chooseModulationSteps, chooseModulationSubdivision, currentModulationGrid, currentModulationStepCount, fitModulationRiff, modulationBpm, modulationBeatCaption, modulationClickEvents, modulationPlaybackStage, modulationRelationship } from '../src/lib/riffModulation.ts';
import { createModulationTransition, modulationTransitionStage } from '../src/lib/riffModulationTransition.ts';
import { transformedRiffEvents } from '../src/lib/riffTransformTiming.ts';

function proposal() {
  const base = createRiffCycleStudy();
  return chooseModulationSteps({ ...base, reference: { ...base.reference, bpm: 120 },
    riff: { ...base.riff, stepCount: 7, activeSteps: [true,false,true,true,false,true,true], accents: [true,false,false,true,false,false,false], resetMode: 'per-bar' },
    riffSequenceEnabled: false, landingEditEnabled: false, overlay: { ...base.overlay, enabled: false } },3);
}

test('transition performs four audible stages without changing the riff pattern', () => {
  const start = proposal();
  const saved = JSON.stringify(start);
  const plan = createModulationTransition(start,8)!;
  assert.deepEqual(plan.stages.map(modulationPlaybackStage), ['original','preview','implied','established']);
  assert.equal(plan.stageSteps, modulationRelationship(start).cycleSteps*4);
  assert.deepEqual(plan.stages.map((s,i) => [...new Set(modulationClickEvents(s,plan.stageBoundaries[i]-1e-6,plan.stageBoundaries[i]+12).map(e => e.role))]),
    [['source'],['source','new'],['new'],['source']]);
  for (const stage of plan.stages) {
    assert.equal(stage.riff.stepCount,7);
    assert.deepEqual(stage.riff.activeSteps,start.riff.activeSteps);
    assert.deepEqual(stage.riff.accents,start.riff.accents);
    assert.equal(stage.riff.resetMode,'free');
    assert.equal(getReferenceStepsPerSecond(stage.reference),getReferenceStepsPerSecond(start.reference));
  }
  assert.equal(plan.stages[2].modulation?.riffGrid,undefined);
  assert.equal(plan.stages[3].modulation?.riffGrid?.subdivision,8);
  const fittingBoundary = plan.stageBoundaries[3];
  assert.equal(transformedRiffEvents(plan.stages[3],fittingBoundary-1e-6,fittingBoundary)[0]?.index,0);
  assert.notDeepEqual(transformedRiffEvents(plan.stages[2],fittingBoundary,fittingBoundary+12),transformedRiffEvents(plan.stages[3],fittingBoundary,fittingBoundary+12));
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
  assert.equal(plan.stages[3].reference.bpm,160);
  assert.equal(plan.stages[3].modulation?.riffGrid?.subdivision,16);
  assert.equal(adopted.reference.bpm,160);
});

test('stage boundaries use playback progress and stop at completion', () => {
  const plan = createModulationTransition(proposal())!;
  assert.equal(modulationTransitionStage(0,plan.stageSteps),0);
  for (let i=1;i<=4;i++) {
    assert.equal(modulationTransitionStage(plan.stageSteps*i-.001,plan.stageSteps),i-1);
    assert.equal(modulationTransitionStage(plan.stageSteps*i,plan.stageSteps),i);
  }
  assert.equal(modulationTransitionStage(plan.stageSteps*10,plan.stageSteps),4);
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
  assert.equal(plan.stages[3].modulation?.riffGrid?.subdivision,16);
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
 for(let i=0;i<4;i++){
  const boundary=plan.stageBoundaries[i];
  const events=modulationClickEvents(plan.stages[i],boundary-1e-6,boundary);
  assert.ok(events.some(e=>e.role===(i===2?'new':'source')));
  if(i===1)assert.ok(events.some(e=>e.role==='new'));
 }
});


test('four shared cycles pass before each transition without rephasing either pulse',()=>{
 const plan=createModulationTransition(proposal())!;
 const relation=modulationRelationship(plan.stages[0]);
 for(let i=0;i<4;i++){
  assert.equal(plan.stageBoundaries[i+1]-plan.stageBoundaries[i],relation.cycleSteps*4);
  assert.equal(plan.stages[i].modulation!.origin,0);
  assert.equal(plan.stages[i].modulation!.sourceOrigin,0);
  assert.ok(Math.abs(plan.stageBoundaries[i]/relation.sourceSteps-Math.round(plan.stageBoundaries[i]/relation.sourceSteps))<1e-8);
  assert.ok(Math.abs(plan.stageBoundaries[i]/relation.newSteps-Math.round(plan.stageBoundaries[i]/relation.newSteps))<1e-8);
 }
});
