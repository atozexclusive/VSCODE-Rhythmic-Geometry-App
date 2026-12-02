import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enterRiffMorph, riffMorphCaption, startRiffMorph, stopRiffMorph, setRiffMorphLevel, riffMorphEvents, riffStepPosition } from '../src/lib/riffMorph.ts';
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

test('Morph activates all subdivisions, Original restores its base, and exit restores rests', () => {
  const base=fixture();base.riff.activeSteps[1]=false;
  const start=startRiffMorph(base);
  assert.ok(start.riff.activeSteps.every(Boolean));
  assert.ok(setRiffMorphLevel(start,-100).riff.stepCount>=3);
  assert.ok(setRiffMorphLevel(start,100).riff.stepCount<=96);
  const restored=setRiffMorphLevel(setRiffMorphLevel(start,2),0);
  assert.deepEqual(restored.riff,{...base.riff,activeSteps:Array(10).fill(true)});
  assert.deepEqual(stopRiffMorph(restored).riff,base.riff);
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


test('direct Morph entry skips setup and preserves an unaccented riff on exit',()=>{
  const source=fixture();
  const unaccented={...source,riff:{...source.riff,stepCount:7,activeSteps:[true,false,true,false,true,true,false],accents:[true,false,false,false,false,false,false]}};
  const entered=enterRiffMorph(unaccented);
  assert.equal(entered.riff.stepCount,7);
  assert.deepEqual(entered.morph?.groups,[2,2,3]);
  assert.ok(entered.riff.activeSteps.every(Boolean));
  assert.deepEqual(stopRiffMorph(setRiffMorphLevel(entered,1)).riff,unaccented.riff);
  const existing=enterRiffMorph(source);
  assert.deepEqual(existing.morph?.anchors,[0,3,6]);
  assert.equal(existing.morph?.entryRiff,undefined);
  assert.equal(enterRiffMorph({...source,riffSequenceEnabled:true}).morph,undefined);
});


test('Morph captions explain the fixed rhythm and changing subdivision density',()=>{
  const original=startRiffMorph(fixture());
  assert.deepEqual(riffMorphCaption(original),{
    title:'MORPH',detail:'10 steps · Grouped as 3 - 3 - 4',
  });
  assert.deepEqual(riffMorphCaption(setRiffMorphLevel(original,1)),{
    title:'MORPH',detail:'13 steps · Grouped as 4 - 4 - 5',
  });
  assert.equal(riffMorphCaption(setRiffMorphLevel(original,-1))?.detail,'7 steps · Grouped as 2 - 2 - 3');
  assert.equal(riffMorphCaption(fixture()),null);
});


test('individual group edits preserve accent times and only redistribute the selected gap',async()=>{
 const {setMorphGroupCount,morphGroupCounts}=await import('../src/lib/riffMorph.ts');
 const base=startRiffMorph(fixture());
 const before=base.morph!.anchors;
 const changed=setMorphGroupCount(base,1,5);
 assert.deepEqual(changed.morph!.anchors,before);
 assert.deepEqual(morphGroupCounts(changed),base.morph!.groups.map((n,i)=>i===1?5:n));
 const accents=changed.morph!.positions.filter((_,i)=>changed.riff.accents[i]);
 assert.deepEqual(accents,before);
 assert.equal(setMorphGroupCount(changed,1,97),changed);
 const expanded=setRiffMorphLevel(changed,1);
 assert.deepEqual(morphGroupCounts(expanded),morphGroupCounts(changed).map(n=>n+1));
});


test('automatic range travels out and back and holds each variation for its loop count',async()=>{
 const {morphAutomationLevel}=await import('../src/lib/riffMorph.ts');
 assert.deepEqual(Array.from({length:9},(_,i)=>morphAutomationLevel(i,0,2,1)),[0,1,2,1,0,1,2,1,0]);
 assert.deepEqual(Array.from({length:9},(_,i)=>morphAutomationLevel(i,0,2,2)),[0,0,1,1,2,2,1,1,0]);
});

test('block arrangement repeats A once, B twice, A once and loops',async()=>{
 const {morphBlockEntryAt,applyMorphBlock,morphGroupCounts}=await import('../src/lib/riffMorph.ts');
 const order=[{blockId:'A',repeats:1},{blockId:'B',repeats:2},{blockId:'A',repeats:1}];
 assert.deepEqual(Array.from({length:8},(_,i)=>morphBlockEntryAt(order,i)),[0,1,1,2,0,1,1,2]);
 const base=startRiffMorph(fixture());
 const groups=base.morph!.groups.map((n,i)=>n+i+1);
 const next=applyMorphBlock(base,groups);
 assert.deepEqual(morphGroupCounts(next),groups);
 assert.deepEqual(next.morph!.anchors,base.morph!.anchors);
 assert.deepEqual(next.morph!.positions.filter((_,i)=>next.riff.accents[i]),base.morph!.anchors);
 assert.equal(applyMorphBlock(base,[1]),base);
});


test('four repeats include the initial cycle, switching to B at boundary four',async()=>{
 const {morphBlockEntryAt}=await import('../src/lib/riffMorph.ts');
 const order=[{blockId:'A',repeats:4},{blockId:'B',repeats:2}];
 assert.deepEqual(Array.from({length:7},(_,cycle)=>order[morphBlockEntryAt(order,cycle)].blockId),['A','A','A','A','B','B','A']);
});
