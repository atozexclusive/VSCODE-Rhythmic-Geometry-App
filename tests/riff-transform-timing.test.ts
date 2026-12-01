import {test} from 'node:test';
import assert from 'node:assert/strict';
import {type RiffCycleStudy,createRiffCycleStudy,getResetStepCount,getRiffStepIndexAtReferenceStep,getReferenceStepsPerSecond,getPhraseProgressAtReferenceProgress} from '../src/lib/riffCycleStudy.ts';
import {chooseModulationSpan,adoptModulation,reverseModulation,nextModulationBpm,exitModulation,modulationClickEvents,modulationRelationship,fitModulationRiff,keepModulationRiffTiming} from '../src/lib/riffModulation.ts';
import {startRiffMorph,setRiffMorphLevel,riffMorphEvents} from '../src/lib/riffMorph.ts';
import {transformationProgress,transformedRiffEvents} from '../src/lib/riffTransformTiming.ts';

function base(): RiffCycleStudy {
  const s=createRiffCycleStudy();
  return {...s,showReferenceRing:true,referenceSoundEnabled:true,backbeatSoundEnabled:true,
    reference:{...s.reference,bpm:120},riff:{...s.riff,stepCount:7,activeSteps:Array(7).fill(true),accents:[true,false,true,false,true,false,false],resetMode:'free' as const},
    riffSequenceEnabled:false,landingEditEnabled:false,overlay:{...s.overlay,enabled:false}};
}

test('reverse previews and repeated adoption return between the two tempos without losing timing or voices',()=>{
  const initial=base();const first=adoptModulation(chooseModulationSpan(initial,0,3));
  assert.equal(first.reference.bpm,160);assert.equal(nextModulationBpm(first),120);
  const reverse=reverseModulation(first,true);
  assert.equal(reverse.reference.bpm,160);
  assert.equal(modulationRelationship(reverse).sourceSteps,3);
  assert.equal(modulationRelationship(reverse).newSteps,4);
  const clicks=modulationClickEvents(reverse,-1e-6,12);
  assert.ok(clicks.filter(e=>e.role==='source').every(e=>e.voice==='new'));
  assert.ok(clicks.filter(e=>e.role==='new').every(e=>e.voice==='source'));
  const second=adoptModulation(reverse);assert.equal(second.reference.bpm,120);
  const third=adoptModulation(reverseModulation(second));assert.equal(third.reference.bpm,160);
  assert.equal(getReferenceStepsPerSecond(third.reference),8);
  assert.deepEqual(third.riff,initial.riff);
});

test('a newly selected number starts the next modulation from the current adopted pulse',()=>{
  const first=adoptModulation(chooseModulationSpan(base(),0,3));
  const next=chooseModulationSpan(first,0,5);
  assert.equal(next.reference.bpm,160);assert.equal(next.modulation?.adopted,false);
  assert.equal(next.modulation?.sourceMeter?.quarterSteps,3);
  assert.equal(adoptModulation(next).reference.bpm,96);
  const third=adoptModulation(chooseModulationSpan(adoptModulation(next),0,2));
  assert.equal(third.reference.bpm,240);assert.equal(getReferenceStepsPerSecond(third.reference),8);
});

test('exit restores the entry meter and sound flags while keeping the latest committed tempo',()=>{
  const initial=base();const first=adoptModulation(chooseModulationSpan(initial,0,3));
  const second=adoptModulation(chooseModulationSpan({...first,reference:{...first.reference,numerator:3}},0,5));
  const exit=exitModulation(second);
  assert.equal(exit.modulation,undefined);assert.equal(exit.reference.bpm,96);
  assert.equal(exit.reference.numerator,initial.reference.numerator);
  assert.equal(exit.reference.denominator,initial.reference.denominator);
  assert.equal(exit.reference.subdivision,initial.reference.subdivision);
  assert.equal(exit.reference.clockScale,initial.reference.clockScale);
  assert.equal(exit.showReferenceRing,true);assert.equal(exit.referenceSoundEnabled,true);assert.equal(exit.backbeatSoundEnabled,true);
  const pending=chooseModulationSpan(first,0,5);
  assert.equal(exitModulation(pending).reference.bpm,160);
});

test('fractional adopted tempos survive exit and scene reconstruction',()=>{
  const b=base();b.reference.bpm=116;
  const adopted=adoptModulation(chooseModulationSpan(b,0,3));
  const exit=exitModulation(adopted);
  assert.equal(createRiffCycleStudy(JSON.parse(JSON.stringify(exit))).reference.bpm,116*4/3);
});

test('configured bar restarts reset riff and both pulse clocks on one boundary',()=>{
  const s=base();s.riff.resetMode='per-bar';
  const selected=chooseModulationSpan(s,0,3);const preview={...selected,modulation:{...selected.modulation!,preview:true}};
  assert.equal(getResetStepCount(preview),16);
  assert.equal(transformationProgress(preview,16),0);
  assert.equal(getRiffStepIndexAtReferenceStep(preview,16),0);
  assert.deepEqual(transformedRiffEvents(preview,15.9,16.1).map(e=>[e.time,e.index]),[[16,0]]);
  assert.deepEqual(modulationClickEvents(preview,15.9,16.1).map(e=>[e.time,e.role]),[[16,'source'],[16,'new']]);
  const adopted=adoptModulation(preview);
  assert.equal(getResetStepCount(adopted),12);
  assert.equal(getRiffStepIndexAtReferenceStep(adopted,12),0);
  assert.equal(getPhraseProgressAtReferenceProgress(adopted,12),0);
  assert.deepEqual(modulationClickEvents(adopted,11.9,12.1).map(e=>[e.time,e.role]),[[12,'new']]);
  assert.deepEqual(transformedRiffEvents(adopted,11.9,12.1).map(e=>[e.time,e.index]),[[12,0]]);
});

test('fractional bar boundaries restart the riff exactly instead of waiting for an integer subdivision',()=>{
  const s=base();s.riff.resetMode='per-bar';s.reference.numerator=3;s.reference.denominator=8;
  const adopted=adoptModulation(chooseModulationSpan(s,0,3,2));
  assert.equal(getResetStepCount(adopted),2.25);
  assert.equal(transformationProgress(adopted,2.25),0);
  assert.equal(getRiffStepIndexAtReferenceStep(adopted,2.25),0);
  assert.deepEqual(transformedRiffEvents(adopted,2.1,3.3).map(e=>[e.time,e.index]),[[2.25,0],[3.25,1]]);
  assert.deepEqual(modulationClickEvents(adopted,2.1,2.3).map(e=>e.time),[2.25]);
});

test('Morph follows the same bar reset while Free keeps crossing riff loop boundaries',()=>{
  const s=base();s.riff.resetMode='per-bar';
  const morph=setRiffMorphLevel(startRiffMorph(s),1);
  assert.equal(getResetStepCount(morph),16);
  assert.equal(getRiffStepIndexAtReferenceStep(morph,16),0);
  assert.deepEqual(riffMorphEvents(morph,15.99,16.01).map(e=>[e.time,e.index]),[[16,0]]);
  const free=adoptModulation(chooseModulationSpan(base(),0,3));
  assert.equal(getResetStepCount(free),null);
  assert.deepEqual(modulationClickEvents(free,5.9,9.1).map(e=>e.time),[6,9]);
});

test('late selected origins do not skip pulse events when scheduling a later frame',()=>{
  const selected=chooseModulationSpan(base(),5,1);
  const preview={...selected,modulation:{...selected.modulation!,preview:true}};
  assert.deepEqual(modulationClickEvents(preview,7.9,8.1).filter(e=>e.role==='new').map(e=>e.time),[8]);
  const reverse=reverseModulation(adoptModulation(preview),true);
  assert.equal(reverse.modulation?.sourceOrigin,5);
  assert.deepEqual(modulationClickEvents(reverse,7.9,8.1).filter(e=>e.role==='source').map(e=>e.time),[8]);
});

test('fitting the riff retimes steps to the adopted subdivision and keeps hits, rests and accents',()=>{
  const initial=base();
  const adopted=adoptModulation(chooseModulationSpan(initial,0,3));
  const fitted=fitModulationRiff(adopted,16);
  assert.equal(fitted.reference.bpm,160);
  assert.equal(getReferenceStepsPerSecond(fitted.reference),8);
  assert.deepEqual(fitted.riff,initial.riff);
  assert.deepEqual(transformedRiffEvents(fitted,-1e-6,2.3).map(e=>[e.time,e.index]),[[0,0],[.75,1],[1.5,2],[2.25,3]]);
  assert.equal(getRiffStepIndexAtReferenceStep(fitted,1.5),2);
  assert.equal(getPhraseProgressAtReferenceProgress(fitted,5.25),0);
  const eighths=fitModulationRiff(fitted,8);
  assert.deepEqual(transformedRiffEvents(eighths,-1e-6,3).map(e=>e.time),[0,1.5,3]);
  assert.deepEqual(modulationClickEvents(fitted,-1e-6,6),modulationClickEvents(adopted,-1e-6,6));
  const kept=keepModulationRiffTiming(fitted);
  assert.deepEqual(transformedRiffEvents(kept,-1e-6,3).map(e=>e.time),[0,1,2,3]);
  assert.equal(kept.reference.bpm,160);
  const exit=exitModulation(eighths);
  assert.equal(exit.reference.subdivision,8);
  assert.equal(exit.reference.bpm,160);
  assert.equal(getReferenceStepsPerSecond(exit.reference),160/60*2);
});

test('fitted notes honor pulse origin, fractional bar resets, and further modulation',()=>{
  const s=base();s.riff.resetMode='per-bar';
  const adopted=adoptModulation(chooseModulationSpan(s,1,4));
  const fitted=fitModulationRiff(adopted,12);
  assert.deepEqual(transformedRiffEvents(fitted,.9,2.1).map(e=>[e.time,e.index]),[[1,0],[2,1]]);
  assert.deepEqual(transformedRiffEvents(fitted,12.9,13.1).map(e=>[e.time,e.index]),[[13,0]]);
  const next=chooseModulationSpan(fitted,0,2);
  assert.equal(next.modulation?.pulseSteps,2);
  assert.equal(adoptModulation(next).reference.bpm,240);
  const refitted=fitModulationRiff(adoptModulation(next),16);
  assert.equal(refitted.modulation?.riffGrid?.stepSteps,.5);
  assert.equal(fitModulationRiff(next,16),next);
  assert.equal(fitModulationRiff(fitted,0),fitted);
});


test('quarter-note fitting survives exit and scene restoration without becoming sixteenths',()=>{
  const fitted=fitModulationRiff(adoptModulation(chooseModulationSpan(base(),0,3)),4);
  assert.deepEqual(transformedRiffEvents(fitted,-1e-6,6).map(e=>e.time),[0,3,6]);
  const restored=createRiffCycleStudy(JSON.parse(JSON.stringify(exitModulation(fitted))));
  assert.equal(restored.reference.subdivision,4);
  assert.equal(getReferenceStepsPerSecond(restored.reference),160/60);
});
