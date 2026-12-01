import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startRiffMorph, stopRiffMorph, setRiffMorphLevel, riffMorphEvents, riffStepPosition } from '../src/lib/riffMorph.ts';
import { createReferenceMeter, type RiffCycleStudy } from '../src/lib/riffCycleStudy';

const fixture = () => ({
  reference:createReferenceMeter({bpm:120}),
  riff: { resetMode:'free', resetBars:4, stepCount: 10, activeSteps: Array(10).fill(true), accents: Array.from({length:10}, (_,i) => [0,3,6].includes(i)), color:'#fff', pitchHz:220, gain:.1, soundEnabled:true },
  overlay: { enabled:false }, riffSequenceEnabled:false, landingEditEnabled:false,
  showReferenceRing:true, referenceSoundEnabled:true, backbeatSoundEnabled:true,
  subdivisionSoundEnabled:true, pulseLayerVisible:true, pulseLayerEnabled:true,
  viewMode:'unwrapped', showPhraseBounds:true, showAlignmentMarkers:true, showPhraseGroupings:false,
}) as RiffCycleStudy;

test('3–3–4 becomes 4–4–5 with the same accent times and loop duration', () => {
  const base=fixture(); const started=startRiffMorph(base); const morphed=setRiffMorphLevel(started,1);
  assert.deepEqual(morphed.morph?.groups,[3,3,4]);
  assert.equal(morphed.riff.stepCount,13);
  const events=riffMorphEvents(morphed,-1e-6,20-1e-7);
  assert.equal(events.length,26);
  assert.deepEqual(events.filter(e=>e.accented).map(e=>e.time),[0,3,6,10,13,16]);
  assert.deepEqual(events.slice(0,4).map(e=>e.time),[0,.75,1.5,2.25]);
  assert.equal(riffStepPosition(morphed,4),.3);
  assert.deepEqual(stopRiffMorph(morphed),base);
});

test('contraction is bounded and Original restores rests and accents', () => {
  const base=fixture();base.riff.activeSteps[1]=false;
  const start=startRiffMorph(base);
  assert.ok(setRiffMorphLevel(start,-100).riff.stepCount>=3);
  assert.ok(setRiffMorphLevel(start,100).riff.stepCount<=96);
  const restored=setRiffMorphLevel(setRiffMorphLevel(start,2),0);
  assert.deepEqual(restored.riff,base.riff);
  const sequence={...base,riffSequenceEnabled:true};
  assert.equal(startRiffMorph(sequence),sequence);
});

test('nonzero first accent wraps correctly without duplicate events at loop boundaries', () => {
  const base=fixture();base.riff.accents=Array.from({length:10},(_,i)=>[2,5,8].includes(i));
  const m=setRiffMorphLevel(startRiffMorph(base),1);
  const all=riffMorphEvents(m,-1e-6,20);
  const split=[...riffMorphEvents(m,-1e-6,10),...riffMorphEvents(m,10,20)];
  assert.deepEqual(split,all);
  assert.deepEqual(all.filter(e=>e.accented).map(e=>e.time),[2,5,8,12,15,18]);
});
