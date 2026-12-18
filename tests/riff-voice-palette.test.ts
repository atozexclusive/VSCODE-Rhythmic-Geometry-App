import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearAllRiffVoices, detachDrum, setDrumPattern, fitsGrid } from '../src/lib/riffVoicePalette';
import { createRiffCycleStudy, createRiffPhrase, copyRiffSequenceCell, getRiffVoiceEventsForCell,
  isRiffVoiceEventAtStep, removeRiffSequenceCell, setRiffSequenceEnabled, toggleRiffStep } from '../src/lib/riffCycleStudy';

const original = createRiffCycleStudy({
  riff: createRiffPhrase(7, {activeSteps:[true,false,true,false,true,true,false], accents:[true,false,false,false,false,false,false]}),
  lowGuitar: {tuning:30, articulation:'compose'},
  voiceEvents:[{voice:'drums',instrument:'kick',surface:'beat',index:3}],
});
const kick = setDrumPattern(original,'A','kick','Follow riff');
const band = setDrumPattern(setDrumPattern(kick,'A','snare','Half-time'),'A','cymbal','Eighth notes');

test('seven-step kick crosses the bar while snare and cymbals keep four-four', () => {
  const restored = createRiffCycleStudy(JSON.parse(JSON.stringify(band)));
  const events = getRiffVoiceEventsForCell(restored,'A');
  const hits = (part:string) => Array.from({length:16},(_,i)=>i).filter(i=>
    events.some(e=>e.instrument===part && isRiffVoiceEventAtStep(restored,e,i)));
  assert.deepEqual(hits('kick'),[0,2,4,5,7,9,11,12,14]);
  assert.deepEqual(hits('snare'),[8]);
  assert.deepEqual(hits('cymbal'),[0,2,4,6,8,10,12,14]);
  assert.deepEqual(restored.lowGuitar,original.lowGuitar);
});

test('following is live, Manual restores notes and direct edits detach one part only',()=>{
  const changed = toggleRiffStep(band,1);
  assert.equal(getRiffVoiceEventsForCell(changed,'A').filter(e=>e.instrument==='kick').length,5);
  const manual = setDrumPattern(changed,'A','kick');
  assert.deepEqual(getRiffVoiceEventsForCell(manual,'A').filter(e=>e.instrument==='kick'),original.voiceEvents);
  const editable = detachDrum(changed,'A','cymbal');
  assert.equal(editable.voiceEvents?.filter(e=>e.instrument==='cymbal').length,8);
  assert.deepEqual(editable.drumGrooves?.A,{kick:'Follow riff', snare:'Half-time'});
  assert.equal(getRiffVoiceEventsForCell(detachDrum(band,'A','kick',true),'A').some(e=>e.instrument==='kick'),false);
});

test('copied cells keep independent groove settings and remove cleanly',()=>{
  const copy=copyRiffSequenceCell(setRiffSequenceEnabled(band,true),'A',false);
  const edited=setDrumPattern(copy,'B','kick','Follow accents');
  assert.equal(getRiffVoiceEventsForCell(edited,'B').filter(e=>e.instrument==='kick').length,1);
  assert.equal(getRiffVoiceEventsForCell(edited,'A').filter(e=>e.instrument==='kick').length,4);
  assert.equal(removeRiffSequenceCell(edited,'B').drumGrooves?.B,undefined);
});

test('odd meter uses the actual denominator and rejects unrepresentable subdivisions',()=>{
  const odd = {...band,reference:{...band.reference,numerator:7,denominator:8,subdivision:16}};
  assert.equal(getRiffVoiceEventsForCell(odd,'A').filter(e=>e.instrument==='cymbal').length,7);
  assert.deepEqual(getRiffVoiceEventsForCell(setDrumPattern(odd,'A','snare','Double-time'),'A')
    .filter(e=>e.instrument==='snare').map(e=>e.index),[1,3,5,7,9,11,13]);
  assert.equal(fitsGrid('Sixteenth notes',2,4),false);
  assert.equal(fitsGrid('Offbeats',3,4),false);
});

test('clear all removes manual notes, grooves and Follow Riff across cells without editing the riff', () => {
  const study = setDrumPattern(band,'B','snare','Standard');
  const cleared = clearAllRiffVoices(study);
  assert.deepEqual(cleared.voiceEvents, []);
  assert.equal(cleared.drumGrooves, undefined);
  assert.equal(cleared.lowGuitar, undefined);
  assert.equal(cleared.riff, study.riff);
  assert.equal(cleared.riffCells, study.riffCells);
  assert.equal(study.voiceEvents?.length, 1);
});

test('custom tom and every-third cymbal cross the bar independently and retain their impact options',()=>{
  const tom=setDrumPattern(band,'A','tom',{steps:[true,false,false,true,false],custom:true,surface:'riff',flash:true});
  const study=createRiffCycleStudy(JSON.parse(JSON.stringify(setDrumPattern(tom,'A','cymbal',
    {steps:[true,false,false],custom:false,surface:'bar',flash:false}))));
  const events=getRiffVoiceEventsForCell(study,'A');
  const hits=(part:string)=>Array.from({length:23},(_,i)=>i).filter(i=>events.some(e=>e.instrument===part && isRiffVoiceEventAtStep(study,e,i)));
  assert.deepEqual(hits('tom'),[0,3,5,8,10,13,15,18,20]);
  assert.deepEqual(hits('cymbal'),[0,3,6,9,12,15,18,21]);
  assert.deepEqual(hits('snare'),[8]);
  assert.equal(events.find(e=>e.instrument==='tom')?.accentSurface,'riff');
  assert.equal(events.find(e=>e.instrument==='tom')?.accentCycleFlash,true);
  assert.equal(getRiffVoiceEventsForCell(setDrumPattern(study,'A','tom'),'A').some(e=>e.instrument==='tom'),false);
});
