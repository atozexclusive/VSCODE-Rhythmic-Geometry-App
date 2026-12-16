import {test} from 'node:test';
import assert from 'node:assert/strict';
import {type RiffCycleStudy,createRiffCycleStudy,getResetStepCount,getRiffStepIndexAtReferenceStep,getReferenceStepsPerSecond,getPhraseProgressAtReferenceProgress} from '../src/lib/riffCycleStudy.ts';
import {chooseModulationSpan,adoptModulation,reverseModulation,nextModulationBpm,exitModulation,modulationClickEvents,modulationRelationship,fitModulationRiff,keepModulationRiffTiming,resetModulation,modulationBeatCaption,currentModulationGrid,currentModulationStepCount,chooseModulationSteps,modulationNoteName,modulationNoteEquation,modulationSharedGridCaption,normalizeModulationBeat} from '../src/lib/riffModulation.ts';
import {startRiffMorph,stopRiffMorph,setRiffMorphLevel,riffMorphEvents} from '../src/lib/riffMorph.ts';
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

test('Morph completes its cycle across a bar and restores Riff restart on exit',()=>{
  const s=base();s.riff.resetMode='per-bar';
  const morph=setRiffMorphLevel(startRiffMorph(s),1);
  assert.equal(getResetStepCount(morph),null);
  assert.equal(getRiffStepIndexAtReferenceStep(morph,16),3);
  assert.deepEqual(riffMorphEvents(morph,15.99,16.01).map(e=>[e.time,e.index]),[[16,3]]);
  assert.equal(getPhraseProgressAtReferenceProgress(morph,21),0);
  assert.equal(getResetStepCount(stopRiffMorph(morph)),16);
});

test('Free modulation keeps crossing riff loop boundaries',()=>{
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


test('back to original restores the session entry after fitting and chained modulation',()=>{
  const initial=base();
  const selected=chooseModulationSpan(initial,1,4,4);
  const first=fitModulationRiff(adoptModulation(selected),16);
  const chained=adoptModulation(chooseModulationSpan(first,0,2));
  const reset=resetModulation(chained);
  assert.deepEqual(reset.reference,initial.reference);
  assert.deepEqual(reset.riff,initial.riff);
  assert.equal(reset.showReferenceRing,initial.showReferenceRing);
  assert.equal(reset.modulation?.adopted,false);
  assert.equal(reset.modulation?.preview,false);
  assert.equal(reset.modulation?.riffGrid,undefined);
  assert.equal(reset.modulation?.start,1);
  assert.equal(reset.modulation?.end,4);
  assert.equal(reset.modulation?.pulseSteps,3);
  assert.equal(reset.modulation?.resetVersion,1);
  assert.deepEqual(transformedRiffEvents(reset,-1e-6,2).map(e=>e.time),[0,1,2]);
  const again=resetModulation(adoptModulation(reset));
  assert.equal(again.reference.bpm,120);
  assert.equal(again.modulation?.resetVersion,2);
  assert.equal(createRiffCycleStudy(JSON.parse(JSON.stringify(again))).modulation?.entry?.initialSpan?.start,1);
});

test('canvas caption describes equal durations rather than unexplained grid counts',()=>{
  const selected=chooseModulationSpan(base(),0,3);
  assert.equal(modulationBeatCaption(selected),'3 sixteenth notes = new pulse');
  assert.equal(modulationBeatCaption(chooseModulationSpan(base(),0,4)),'4 sixteenth notes = new pulse');
  assert.equal(modulationBeatCaption(adoptModulation(selected)),'3 sixteenth notes = new pulse');
  const eighths = {...base(), reference: {...base().reference, subdivision: 8 as const}};
  assert.equal(modulationBeatCaption(chooseModulationSteps(eighths,3)),'3 eighth notes = new pulse');
});


test('each adopted pulse becomes the step ruler for subsequent modulation',()=>{
  const first=adoptModulation(chooseModulationSpan(base(),0,3));
  assert.equal(first.reference.bpm,160);
  assert.equal(currentModulationGrid(first).stepSteps,.75);
  assert.equal(currentModulationStepCount(first),4);
  const five=chooseModulationSteps(first,5);
  assert.equal(currentModulationStepCount(five),5);
  assert.equal(five.modulation?.pulseSteps,3.75);
  assert.equal(five.modulation?.sourceMeter?.quarterSteps,3);
  const second=adoptModulation(five);
  assert.equal(second.reference.bpm,128);
  assert.equal(currentModulationStepCount(second),4);
  const third=adoptModulation(chooseModulationSteps(second,3));
  assert.ok(Math.abs(third.reference.bpm-128*4/3)<1e-8);
  assert.equal(currentModulationStepCount(third),4);
  assert.ok(Math.abs(getReferenceStepsPerSecond(third.reference)-8)<1e-10);
});

test('current-grid grouping respects the selected subdivision and is independent of riff length',()=>{
  const fitted=fitModulationRiff(adoptModulation(chooseModulationSpan(base(),0,3)),8);
  assert.equal(currentModulationStepCount(fitted),2);
  assert.equal(currentModulationGrid(fitted).stepSteps,1.5);
  const three=chooseModulationSteps(fitted,3);
  assert.equal(three.modulation?.pulseSteps,4.5);
  assert.equal(adoptModulation(three).reference.bpm,320/3);
  assert.deepEqual(three.riff,fitted.riff);
  const twelve=chooseModulationSteps(fitted,12);
  assert.equal(currentModulationStepCount(twelve),12);
  assert.equal(twelve.riff.stepCount,7);
  const half=chooseModulationSteps(fitted,3,2);
  assert.equal(half.modulation?.pulseSteps,2.25);
  assert.equal(currentModulationStepCount(half),3);
  assert.equal(chooseModulationSteps(fitted,0),fitted);
  assert.equal(chooseModulationSteps(fitted,1.5),fitted);
  assert.equal(resetModulation(adoptModulation(three)).reference.bpm,120);
});


test('note wording distinguishes the conversion from the current step grid',()=>{
  const selected=chooseModulationSteps(chooseModulationSpan(base(),0,3),5);
  assert.equal(modulationNoteName(16,5),'sixteenth notes');
  assert.equal(modulationNoteName(8,1),'eighth note');
  assert.equal(modulationNoteEquation(selected),'5 sixteenths → 1 new beat');
  assert.equal(modulationSharedGridCaption(selected),'Shared grid: 20 subdivisions connecting both pulses');
  const adopted=adoptModulation(selected);
  assert.equal(modulationNoteEquation(adopted),'5 sixteenths → 1 new beat');
  assert.equal(currentModulationStepCount(adopted),4);
  const eighths=fitModulationRiff(adopted,8);
  const next=chooseModulationSteps(eighths,3,8);
  assert.equal(modulationNoteEquation(next),'3 eighths → 1 eighth');
  assert.equal(modulationNoteEquation(adoptModulation(next)),'3 eighths → 1 eighth');
});


test('the fixed-beat workflow normalizes old choices without changing an adopted tempo',()=>{
  const legacy=chooseModulationSpan(base(),0,3,8);
  assert.equal(legacy.modulation?.pulseSteps,6);
  const pending=normalizeModulationBeat(legacy);
  assert.equal(pending.modulation?.beatValue,4);
  assert.equal(pending.modulation?.pulseSteps,3);
  assert.equal(adoptModulation(pending).reference.bpm,160);
  assert.equal(pending.modulation?.entry?.initialSpan?.beatValue,4);
  const adopted=adoptModulation(legacy);
  const restored=normalizeModulationBeat(adopted);
  assert.equal(restored.reference.bpm,80);
  assert.equal(restored.modulation?.pulseSteps,6);
  assert.equal(restored.modulation?.beatValue,4);
  assert.equal(normalizeModulationBeat(restored),restored);
});
