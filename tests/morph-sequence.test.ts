import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startRiffMorph } from '../src/lib/riffMorph.ts';
import { createReferenceMeter, type RiffCycleStudy } from '../src/lib/riffCycleStudy.ts';
import { morphSequenceDuration, morphSequenceStudyAt, morphSequenceEvents } from '../src/lib/morphSequence.ts';
const base = startRiffMorph({reference:createReferenceMeter({bpm:120}),riff:{resetMode:'bars',resetBars:1,stepCount:10,activeSteps:Array(10).fill(true),accents:Array.from({length:10},(_,i)=>[0,3,6].includes(i))},overlay:{enabled:false}} as RiffCycleStudy);
const sequence = {...base,morph:{...base.morph!,auto:{enabled:true,min:0,max:2,loops:1,blocks:[{id:'A',groups:[3,3,4]},{id:'B',groups:[4,4,5]}],order:[{blockId:'A',repeats:2},{blockId:'B',repeats:1}]}}};
test('sequence duration includes every repeat and cell changes at loop boundaries',()=>{
 assert.equal(morphSequenceDuration(sequence),3.75);
 assert.equal(morphSequenceStudyAt(sequence,19.99).riff.stepCount,10);
 assert.equal(morphSequenceStudyAt(sequence,20).riff.stepCount,13);
 assert.equal(morphSequenceStudyAt(sequence,30).riff.stepCount,10);
});
test('export covers one arrangement without duplicate boundary hits or bar resets',()=>{
 const events=morphSequenceEvents(sequence,30);
 assert.equal(events.length,33);
 assert.equal(events.filter(e=>e.time===10).length,1);
 assert.equal(events.filter(e=>e.time===20).length,1);
 assert.ok(events.every(e=>e.time<30));
 assert.deepEqual(events.filter(e=>e.accented).map(e=>e.time),[0,3,6,10,13,16,20,23,26]);
});
test('disabled sequencer keeps the selected clip duration behavior',()=>{
 assert.equal(morphSequenceDuration({...sequence,morph:{...sequence.morph,auto:{...sequence.morph.auto,enabled:false}}}),0);
});
