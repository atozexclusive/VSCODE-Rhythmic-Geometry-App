import { transformationResetSteps, transformedRiffEvents } from '../src/lib/riffTransformTiming.ts';
import { triggerModulationPulse, triggerReferencePulse } from '../src/lib/riffCycleAudio.ts';
import { buildRiffCycleMidiFile } from '../src/lib/riffCycleMidi.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRiffCycleStudy, getReferenceStepsPerSecond, cloneRiffCycleStudy } from '../src/lib/riffCycleStudy.ts';
import { chooseModulationRiffSubdivision, modulationNoteEquation, modulationSubdivisionEvents, implyModulation, establishModulationTempo, keepModulationRiffTiming, toggleModulationPreview, switchModulationPulse, modulationActionBpm, modulationGroupingCount, nextModulationProposal, reverseModulation, currentModulationStepCount, chooseModulationSteps, fitModulationRiff, chooseModulationSpan, modulationBpm, adoptModulation, modulationEvents, canAdoptModulation, undoModulation, modulationRelationship, modulationShapeLayout, modulationClickEvents, modulationPlaybackStage, modulationRiffBloom } from '../src/lib/riffModulation.ts';
import { startRiffMorph, setRiffMorphLevel } from '../src/lib/riffMorph.ts';

function fixture() {
  const s = createRiffCycleStudy();
  return { ...s, reference: { ...s.reference, bpm: 120, subdivision: 16 as const }, riff: { ...s.riff, stepCount: 7, activeSteps: Array(7).fill(true), accents: [true,false,true,false,true,false,false] }, riffSequenceEnabled:false, landingEditEnabled:false, overlay:{...s.overlay,enabled:false} };
}
test('three old sixteenths become a quarter at 160 without changing the time signature or riff timing', () => {
  const source=fixture(); const draft=chooseModulationSpan(source,0,3);
  assert.equal(modulationBpm(draft),160);
  assert.equal(draft.reference.bpm,120);
  const adopted=adoptModulation(draft);
  assert.equal(adopted.reference.bpm,160);
  assert.equal(adopted.reference.numerator,source.reference.numerator);
  assert.equal(adopted.reference.denominator,source.reference.denominator);
  assert.equal(getReferenceStepsPerSecond(adopted.reference),8);
  assert.deepEqual(adopted.riff,source.riff);
  assert.equal(cloneRiffCycleStudy(adopted).modulation?.adopted,true);
});
test('pulse crosses seven-step boundaries and realigns at 21, without duplicate events', () => {
  const s=adoptModulation(chooseModulationSpan(fixture(),0,3));
  assert.deepEqual(modulationEvents(s,-1e-6,21),[0,3,6,9,12,15,18,21]);
  assert.deepEqual(modulationEvents(s,6,9),[9]);
  assert.deepEqual(modulationEvents(chooseModulationSpan(fixture(),0,3),-1e-6,21),[]);
});
test('clockwise wrapping, full-cycle spans and beat values are explicit', () => {
  const base=fixture();
  assert.equal(chooseModulationSpan(base,5,1).modulation?.pulseSteps,3);
  assert.equal(chooseModulationSpan(base,2,2).modulation?.pulseSteps,7);
  assert.equal(modulationBpm(chooseModulationSpan(base,0,3,8)),80);
  assert.equal(modulationBpm(chooseModulationSpan(base,0,3,2)),320);
});
test('morphed groups use actual fractional duration rather than total note count', () => {
  const base=fixture(); const s=setRiffMorphLevel(startRiffMorph(base),1);
  const short=chooseModulationSpan(s,0,1);
  const long=chooseModulationSpan(s,6,7);
  assert.ok(Math.abs(short.modulation!.pulseSteps-2/3)<1e-8);
  assert.ok(Math.abs(long.modulation!.pulseSteps-3/4)<1e-8);
  assert.notEqual(modulationBpm(short),modulationBpm(long));
  assert.equal(canAdoptModulation(short),false);
});
test('repeated adoption preserves the source clock and tempo changes scale it normally', () => {
  const first=adoptModulation(chooseModulationSpan(fixture(),0,3));
  const second=adoptModulation(chooseModulationSpan({...first,modulation:undefined},0,4));
  assert.equal(second.reference.bpm,120);
  assert.equal(getReferenceStepsPerSecond(second.reference),8);
  assert.equal(getReferenceStepsPerSecond({...second.reference,bpm:60}),4);
});

test('Undo restores the previous pulse and meter visibility', () => {
  const base=fixture(); const undone=undoModulation(adoptModulation(chooseModulationSpan(base,0,3)));
  assert.equal(undone.reference.bpm,120);
  assert.equal(undone.reference.clockScale,base.reference.clockScale);
  assert.equal(undone.referenceSoundEnabled,base.referenceSoundEnabled);
  assert.equal(undone.showReferenceRing,base.showReferenceRing);
  assert.equal(undone.modulation,undefined);
});

test('saved modulation reconstructs with the same clock and selected duration', () => {
  const adopted=adoptModulation(chooseModulationSpan(fixture(),0,3));
  const restored=createRiffCycleStudy(JSON.parse(JSON.stringify(adopted)));
  assert.equal(getReferenceStepsPerSecond(restored.reference),8);
  assert.equal(restored.modulation?.pulseSteps,3);
});

test('MIDI uses the adopted tempo with a steady quarter pulse and preserved riff durations', () => {
  const source=fixture(); const adopted=adoptModulation(keepModulationRiffTiming(chooseModulationSpan(source,0,3)));
  const bytes=buildRiffCycleMidiFile(adopted);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tracks:Array<{name:string; notes:number[]; hits:Array<{tick:number;note:number}>; tempo?:number}>=[];
  let offset=14;
  while(offset<bytes.length) {
    const length=view.getUint32(offset+4); const stop=offset+8+length; offset+=8;
    const track:{name:string;notes:number[];hits:Array<{tick:number;note:number}>;tempo?:number}={name:'',notes:[],hits:[]}; let tick=0;
    const vlq=()=>{let n=0,b;do{b=bytes[offset++];n=(n<<7)|(b&127);}while(b&128);return n;};
    while(offset<stop) {
      tick+=vlq(); const status=bytes[offset++];
      if(status===255) {
        const type=bytes[offset++], n=vlq();
        if(type===3) track.name=new TextDecoder().decode(bytes.slice(offset,offset+n));
        if(type===81) track.tempo=(bytes[offset]<<16)|(bytes[offset+1]<<8)|bytes[offset+2];
        offset+=n;
      } else { const note=bytes[offset++], velocity=bytes[offset++]; if((status&240)===144 && velocity>0){track.notes.push(tick);track.hits.push({tick,note});} }
    }
    tracks.push(track);
  }
  assert.equal(tracks[0].tempo,375000);
  const clicks=tracks.find(t=>t.name==='Metronome MIDI')!.hits;
  assert.deepEqual(clicks.filter(h=>h.note===76).slice(0,4).map(h=>h.tick),[0,480,960,1440]);
  assert.deepEqual(clicks.filter(h=>h.note===77),[]);
  const riffTicks=tracks.find(t=>t.name==='Riff MIDI')!.notes;
  assert.equal(riffTicks[1]/480*60/160,.125);
});

test('fractional BPM survives a saved scene without drifting the source clock', () => {
  const adopted=adoptModulation(chooseModulationSpan(fixture(),0,0));
  const restored=createRiffCycleStudy(JSON.parse(JSON.stringify(adopted)));
  assert.equal(restored.reference.bpm,480/7);
  assert.ok(Math.abs(getReferenceStepsPerSecond(restored.reference)-8)<1e-10);
});


test('4-to-3 pulse relationship makes a triangle and square over twelve source steps', () => {
  const preview=chooseModulationSpan(fixture(),0,3);
  const r=modulationRelationship(preview);
  assert.equal(r.sourceSteps,4);
  assert.equal(r.newSteps,3);
  assert.equal(r.cycleSteps,12);
  assert.equal(r.sourceBeats,3);
  assert.equal(r.newBeats,4);
  assert.equal(r.gridCount,12);
  const adopted=adoptModulation(preview);
  assert.deepEqual(modulationRelationship(adopted),r);
  assert.deepEqual(adopted.riff,preview.riff);
});

test('5-to-3 pulse relationship makes a triangle and pentagon over fifteen source steps', () => {
  const base=fixture(); base.reference.subdivision=20;
  const r=modulationRelationship(chooseModulationSpan(base,0,3));
  assert.equal(r.sourceSteps,5);
  assert.equal(r.sourceBeats,3);
  assert.equal(r.newBeats,5);
  assert.equal(r.cycleSteps,15);
  assert.equal(r.gridCount,15);
});

test('fractional Morph intervals keep exact durations on the shared grid', () => {
  const morph=setRiffMorphLevel(startRiffMorph(fixture()),1);
  const r=modulationRelationship(chooseModulationSpan(morph,0,1));
  assert.ok(Math.abs(r.newSteps-2/3)<1e-9);
  assert.equal(r.sourceBeats,1);
  assert.equal(r.newBeats,6);
  assert.equal(r.cycleSteps,4);
  assert.equal(r.gridCount,6);
  assert.equal(r.cycleSteps / r.gridUnit,6);
});

test('adoption promotes the inner pulse while fading the original reference', () => {
  const before=modulationShapeLayout(0), after=modulationShapeLayout(1);
  assert.ok(before.newRadius<before.sourceRadius);
  assert.ok(after.newRadius>after.sourceRadius);
  assert.equal(before.newRadius,after.sourceRadius);
  assert.equal(before.sourceRadius,after.newRadius);
  assert.ok(after.sourceOpacity<before.sourceOpacity);
});

test('changing note-value interpretation changes pulse geometry, without choosing a meter', () => {
  const eighth=chooseModulationSpan(fixture(),0,3,8);
  assert.equal(modulationRelationship(eighth).newSteps,6);
  const adopted=adoptModulation(eighth);
  assert.equal(adopted.reference.bpm,80);
  assert.equal(adopted.reference.numerator,fixture().reference.numerator);
  assert.equal(adopted.reference.denominator,fixture().reference.denominator);
  assert.deepEqual(modulationEvents(adopted,-1e-6,12),[0,6,12]);
});

test('the shared grid includes a fractional start offset even when the selected interval is a whole step', () => {
  const morph=setRiffMorphLevel(startRiffMorph(fixture()),2);
  const selected=chooseModulationSpan(morph,1,3);
  assert.equal(selected.modulation?.origin,.5);
  assert.equal(selected.modulation?.pulseSteps,1);
  const relation=modulationRelationship(selected);
  assert.equal(relation.cycleSteps,4);
  assert.equal(relation.gridUnit,.5);
  assert.equal(relation.gridCount,8);
});


test('both pulse streams remain distinct at coincidences and across riff boundaries', () => {
  const selected=chooseModulationSpan(fixture(),0,3);
  const preview={...selected,modulation:{...selected.modulation!,preview:true}};
  const events=modulationClickEvents(preview,-1e-6,12);
  assert.deepEqual(events.filter(e=>e.role==='source').map(e=>e.time),[0,4,8,12]);
  assert.deepEqual(events.filter(e=>e.role==='new').map(e=>e.time),[0,3,6,9,12]);
  assert.equal(events.filter(e=>e.time===0).length,2);
  const adopted=adoptModulation(preview);
  assert.ok(modulationClickEvents(adopted,-1e-6,12).every(e=>e.role==='new'));
  const muted={...adopted,modulation:{...adopted.modulation!,sourceSoundEnabled:false}};
  assert.ok(modulationClickEvents(muted,-1e-6,12).every(e=>e.role==='new'));
});

test('the original metronome matches the reference voice and the proposed pulse remains distinct', () => {
  const oscillators:Array<{type:string; pitch:number; startTime:number; stopTime:number}>=[];
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const bufferVoices:Array<{buffer:AudioBuffer|null;startTime:number;stopTime:number}>=[];
  const context={currentTime:2,sampleRate:48000,
    createBuffer(_channels:number,length:number,sampleRate:number){const samples=new Float32Array(length);return {duration:length/sampleRate,getChannelData(){return samples;}};},
    createBufferSource(){const voice={buffer:null as AudioBuffer|null,startTime:0,stopTime:0};bufferVoices.push(voice);return {get buffer(){return voice.buffer;},set buffer(buffer:AudioBuffer|null){voice.buffer=buffer;},connect(){},disconnect(){},start(time:number){voice.startTime=time;},stop(time:number){voice.stopTime=time;}};},
    createOscillator(){
      const voice={type:'',pitch:0,startTime:0,stopTime:0};oscillators.push(voice);
      return {get type(){return voice.type;},set type(t:string){voice.type=t;},frequency:{setValueAtTime(n:number){voice.pitch=n;}},connect(){},disconnect(){},start(t:number){voice.startTime=t;},stop(t:number){voice.stopTime=t;}};
    },
    createGain(){return {gain:param(),connect(){},disconnect(){}};},
    createBiquadFilter(){return {frequency:param(),Q:param(),connect(){},disconnect(){}};},
  };
  const target={context:context as unknown as AudioContext,outputToSpeakers:false};
  triggerModulationPulse('source',.055,3,target);
  triggerModulationPulse('new',.055,3,target);
  assert.equal(oscillators[0].startTime,3);assert.equal(bufferVoices[0].startTime,3);
  triggerReferencePulse(undefined,.055,3,target);
  assert.deepEqual(oscillators[0],oscillators[1]);
  assert.ok(bufferVoices[0].stopTime<oscillators[0].stopTime);
  triggerModulationPulse('new',.055,3.5,target);
  assert.equal(bufferVoices[0].buffer,bufferVoices[1].buffer,'every beat reuses exactly the same tick');
  triggerModulationPulse('new',0,4,target);assert.equal(bufferVoices.length,2);
  for (const palette of ['architectural','deep-architectural','metal-tick','muted-djent','low-pulse','dry-synth'] as const) {
    const sound={...fixture().soundSettings,palette,referenceReverbAmount:0};
    const index=oscillators.length;
    triggerReferencePulse(sound,.055,3,target);
    triggerModulationPulse('source',.055,3,target,sound);
    assert.deepEqual(oscillators[index],oscillators[index+1],palette);
  }
});


test('the listening sequence is original only, both in preview, then new only on adoption', () => {
  const original=chooseModulationSpan(fixture(),0,3);
  assert.equal(modulationPlaybackStage(original),'original');
  assert.deepEqual(modulationClickEvents(original,-1e-6,12).map(e=>e.role),['source','source','source','source']);
  const preview={...original,modulation:{...original.modulation!,preview:true}};
  assert.equal(modulationPlaybackStage(preview),'preview');
  assert.deepEqual([...new Set(modulationClickEvents(preview,-1e-6,12).map(e=>e.role))],['source','new']);
  const back={...preview,modulation:{...preview.modulation!,preview:false}};
  assert.ok(modulationClickEvents(back,-1e-6,12).every(e=>e.role==='source'));
  const adopted=adoptModulation(preview);
  assert.equal(modulationPlaybackStage(adopted),'adopted');
  assert.deepEqual(modulationClickEvents(adopted,-1e-6,12).map(e=>e.role),['new','new','new','new','new']);
});

test('riff bloom follows native hit lengths and each note keeps its own release', () => {
  const study={...fixture(),playing:true};
  const first=modulationRiffBloom(study,.4,0);
  assert.equal(first.duration,320);assert.ok(first.strength>0);
  const previous=modulationRiffBloom(study,1.4,0);
  const current=modulationRiffBloom(study,1.4,1);
  assert.equal(current.duration,220);
  assert.ok(previous.remaining>0);assert.ok(current.remaining>0);
  assert.ok(previous.strength<first.strength);
  assert.equal(modulationRiffBloom(study,2.7,0).strength,0);
  assert.equal(modulationRiffBloom({...study,playing:false},.4,0).strength,0);
  const rest={...study,riff:{...study.riff,activeSteps:[false,...study.riff.activeSteps.slice(1)]}};
  assert.equal(modulationRiffBloom(rest,.4,0).strength,0);
});

test('Morph bloom follows fractional hits without cutting off the preceding release', () => {
  const morph={...setRiffMorphLevel(startRiffMorph(fixture()),1),playing:true};
  const second=modulationRiffBloom(morph,2/3+.01,1);
  assert.ok(second.strength>0);
  assert.ok(modulationRiffBloom(morph,2/3+.01,0).remaining>0);
  assert.equal(modulationRiffBloom(morph,.1,1).remaining,0);
});


test('opening Modulate preserves reference metronome volume and its mute setting',()=>{
  const initial=fixture();
  const selected=chooseModulationSpan(initial,0,3);
  assert.ok(modulationClickEvents(selected,-1e-6,4).every(event=>event.gain===1));
  const muted=chooseModulationSpan({...initial,referenceSoundEnabled:false},0,3);
  assert.equal(muted.modulation?.sourceSoundEnabled,false);
  assert.deepEqual(modulationClickEvents(muted,-1e-6,4),[]);
});


test('chained adoption carries sixteenth fitting onto the new pulse and preserves seven steps', () => {
  const first = fitModulationRiff(adoptModulation(chooseModulationSpan(fixture(),0,3)),16);
  const proposal = chooseModulationSteps(first,5);
  const pair = modulationRelationship(proposal);
  assert.equal(pair.gridCount,20);
  assert.equal(pair.sourceBeats,5);
  assert.equal(pair.newBeats,4);
  const next = adoptModulation(proposal);
  assert.equal(next.riff.stepCount,7);
  assert.equal(next.modulation!.riffGrid!.subdivision,16);
  assert.equal(next.modulation!.riffGrid!.stepSteps,next.modulation!.pulseSteps/4);
  assert.notEqual(next.modulation!.riffGrid!.stepSteps,first.modulation!.riffGrid!.stepSteps);
});


test('keep timing reverse preview uses whole current subdivisions instead of fractional old beats', () => {
  const adopted = adoptModulation(keepModulationRiffTiming(chooseModulationSpan(fixture(),0,3)));
  const next = reverseModulation(adopted,true);
  assert.equal(currentModulationStepCount(next),5);
  assert.equal(next.modulation!.proposalKind,'custom');
  assert.equal(next.modulation!.riffGrid,undefined);
  assert.equal(next.reference.bpm,adopted.reference.bpm);
  assert.deepEqual(next.riff,adopted.riff);
});


test('sixteenth fitting defaults on and Keep timing remains available after chained adoption', () => {
  const first=adoptModulation(chooseModulationSpan(fixture(),0,3));
  assert.equal(first.modulation!.riffGrid!.subdivision,16);
  const next=adoptModulation(chooseModulationSteps(first,5));
  const kept=keepModulationRiffTiming(next);
  assert.equal(kept.modulation!.riffGrid,undefined);
  assert.equal(kept.modulation!.keepRiffTiming,true);
  assert.equal(adoptModulation(chooseModulationSteps(kept,3)).modulation!.riffGrid,undefined);
});

test('next proposal keeps the selected count on the adopted grid across chained modulations', () => {
  for (const count of [3, 5, 7]) {
    const first = adoptModulation(chooseModulationSteps(fixture(), count));
    const next = nextModulationProposal(first);
    assert.equal(currentModulationStepCount(next), count);
    assert.equal(next.reference.bpm, first.reference.bpm);
    assert.ok(Math.abs(modulationBpm(next) - first.reference.bpm * 4 / count) < 1e-8);
    const second = adoptModulation(next);
    assert.equal(currentModulationStepCount(nextModulationProposal(second)), count);
    assert.equal(next.modulation?.proposalKind, 'custom');
  }
});

test('preview and switching pulses preserve the shared pair independently of riff fitting', () => {
  const draft = chooseModulationSteps(fixture(),3);
  const pair = modulationRelationship(draft);
  const adopted = switchModulationPulse(draft);
  const preview = toggleModulationPreview(adopted);
  assert.equal(preview.modulation?.adopted,true);
  assert.equal(modulationPlaybackStage(preview),'preview');
  assert.deepEqual(modulationRelationship(preview),pair);
  assert.equal(modulationClickEvents(preview,-1e-6,12).some(e=>e.role==='source'),true);
  assert.equal(modulationClickEvents(preview,-1e-6,12).some(e=>e.role==='new'),true);
  assert.equal(modulationActionBpm(preview),120);
  const stopped = toggleModulationPreview(preview);
  assert.equal(modulationPlaybackStage(stopped),'adopted');
  assert.deepEqual(modulationRelationship(stopped),pair);
  const fitted = fitModulationRiff(stopped,8);
  assert.equal(modulationGroupingCount(fitted),3);
  assert.deepEqual(modulationRelationship(fitted),pair);
  const original = switchModulationPulse(fitted);
  assert.equal(original.reference.bpm,120);
  assert.deepEqual(modulationRelationship(original),pair);
  const again = switchModulationPulse(original);
  assert.equal(again.reference.bpm,160);
  assert.deepEqual(modulationRelationship(again),pair);
  assert.equal(again.modulation?.riffGrid?.subdivision,8);
  const changed = chooseModulationSteps(again,5);
  assert.notDeepEqual(modulationRelationship(changed),pair);
});

test('shared tactus notes and their audio remain unchanged by adoption and riff subdivision', () => {
  const draft = {...chooseModulationSteps(fixture(),3),pulseLayerVisible:true,subdivisionSoundEnabled:true};
  const before = modulationSubdivisionEvents(draft,-1e-6,12);
  const adopted = adoptModulation(draft);
  const fitted = fitModulationRiff(adopted,32);
  assert.deepEqual(modulationSubdivisionEvents(adopted,-1e-6,12),before);
  assert.deepEqual(modulationSubdivisionEvents(fitted,-1e-6,12),before);
  assert.deepEqual(modulationRelationship(fitted),modulationRelationship(draft));
});

test('imported bar restarts are suspended only in Modulate and restored on exit', () => {
  const original = {...fixture(),riff:{...fixture().riff,resetMode:'per-bar' as const,resetBars:1}};
  const mod = chooseModulationSteps(original,3);
  assert.equal(transformationResetSteps(mod),null);
  assert.equal(mod.riff.resetMode,'per-bar');
  // Seven-step riff keeps running past the original 16-step bar boundary.
  assert.equal(transformedRiffEvents(mod,15,17).some(e=>e.time===16),true);
  const exit = undoModulation(adoptModulation(mod));
  assert.equal(exit.modulation,undefined);
  assert.equal(exit.riff.resetMode,'per-bar');
  assert.equal(transformationResetSteps(exit),16);
  assert.equal(original.riff.resetMode,'per-bar');
  const clicks = modulationClickEvents(toggleModulationPreview(mod),-1e-6,24);
  assert.ok(clicks.every(e=>e.gain===1));
});

test('subdivision selection links riff and pulse proposal before and after adoption', () => {
  const draft = chooseModulationSteps(fixture(),3);
  const triplets = chooseModulationRiffSubdivision(draft,12);
  assert.equal(modulationGroupingCount(triplets),3);
  assert.equal(triplets.modulation?.groupingSubdivision,12);
  assert.equal(triplets.modulation?.riffGrid?.subdivision,12);
  assert.equal(modulationBpm(triplets),120);
  assert.match(modulationNoteEquation(triplets),/3 eighth-note triplets/);
  assert.equal(modulationRelationship(triplets).sourceBeats,1);
  assert.equal(modulationRelationship(triplets).newBeats,1);
  const adopted = adoptModulation(draft);
  const next = chooseModulationRiffSubdivision(adopted,12);
  assert.equal(next.reference.bpm,160);
  assert.equal(next.modulation?.adopted,false);
  assert.equal(next.modulation?.riffGrid?.subdivision,12);
  assert.equal(next.modulation?.groupingSubdivision,12);
  assert.equal(modulationGroupingCount(next),3);
  assert.equal(modulationBpm(next),160);
  assert.equal(modulationRelationship(next).sourceSteps,adopted.modulation?.pulseSteps);
  assert.equal(modulationRelationship(next).sourceBeats,1);
  assert.equal(modulationRelationship(next).newBeats,1);
  const quintuplets = chooseModulationRiffSubdivision(adopted,20);
  assert.equal(quintuplets.reference.bpm,160);
  assert.ok(Math.abs(modulationBpm(quintuplets)-160*5/3)<1e-8);
  assert.equal(modulationRelationship(quintuplets).sourceBeats,3);
  assert.equal(modulationRelationship(quintuplets).newBeats,5);
  assert.equal(modulationRelationship(quintuplets).gridCount,15);
  assert.equal(modulationGroupingCount(quintuplets),3);
  const second = adoptModulation(quintuplets);
  const again = chooseModulationRiffSubdivision(second,16);
  assert.equal(again.reference.bpm,second.reference.bpm);
  assert.equal(modulationGroupingCount(again),3);
  assert.equal(again.modulation?.groupingSubdivision,16);

});

test('five triplets use the minimal 15-division shared grid before and after adoption', () => {
  const draft = chooseModulationRiffSubdivision(chooseModulationSteps(fixture(),5),12);
  const relation = modulationRelationship(draft);
  assert.equal(relation.sourceBeats,5);
  assert.equal(relation.newBeats,3);
  assert.equal(relation.gridCount,15);
  assert.equal(modulationRelationship(adoptModulation(draft)).gridCount,15);
});

test('back-and-forth previews keep triangle and square clicks on the same twelve tactus nodes', () => {
  let study = {...chooseModulationSteps(fixture(),3),pulseLayerVisible:true,subdivisionSoundEnabled:true};
  const initial = modulationRelationship(study);
  for (let pass=0;pass<6;pass++) {
    study = switchModulationPulse(study);
    const preview = toggleModulationPreview(study);
    assert.deepEqual(modulationRelationship(preview),initial);
    const clicks = modulationClickEvents(preview,-1e-6,initial.cycleSteps);
    for (const event of clicks) {
      const index = event.time / initial.gridUnit;
      assert.ok(Math.abs(index-Math.round(index))<1e-8);
    }
    assert.deepEqual(clicks.filter(e=>e.role==='source').map(e=>e.time),[0,4,8,12]);
    assert.deepEqual(clicks.filter(e=>e.role==='new').map(e=>e.time),[0,3,6,9,12]);
    study = toggleModulationPreview(preview);
  }
});

test('reselecting the adopted subdivision does not create another proposal', () => {
  const adopted = adoptModulation(chooseModulationSteps(fixture(),3));
  assert.equal(chooseModulationRiffSubdivision(adopted,16),adopted);
  const changed = chooseModulationRiffSubdivision(adopted,12);
  assert.equal(changed.modulation?.adopted,false);
  assert.equal(canAdoptModulation(changed),true);
  const regrouped = chooseModulationSteps(adopted,4);
  assert.equal(regrouped.modulation?.adopted,false);
  assert.equal(canAdoptModulation(regrouped),true);
});

test('Same modulation prepares a new comparison without changing the current sound clock', () => {
  let study = {...fixture(),playing:false};
  study = adoptModulation(chooseModulationSteps(study,3));
  for (let pass=0;pass<3;pass++) {
    const reference = {...study.reference};
    const riffGrid = {...study.modulation!.riffGrid!};
    const pulse = study.modulation!.pulseSteps;
    const next = nextModulationProposal(study);
    assert.deepEqual(next.reference,reference);
    assert.deepEqual(next.modulation?.riffGrid,riffGrid);
    assert.equal(next.playing,false);
    assert.equal(next.modulation?.preview,false);
    assert.equal(next.modulation?.adopted,false);
    assert.equal(modulationGroupingCount(next),3);
    assert.equal(modulationRelationship(next).sourceSteps,pulse);
    assert.ok(Math.abs(modulationBpm(next)-reference.bpm*4/3)<1e-8);
    study = adoptModulation(next);
  }
});

test('Preview, Imply and Adopt Tempo separate perception from committing the base clock', () => {
  const draft = chooseModulationSteps(fixture(),3);
  const pair = modulationRelationship(draft);
  const preview = toggleModulationPreview(draft);
  assert.deepEqual(preview.reference,draft.reference);
  assert.deepEqual(preview.riff,draft.riff);
  const implied = implyModulation(preview);
  assert.equal(modulationPlaybackStage(implied),'implied');
  assert.equal(modulationPlaybackStage(cloneRiffCycleStudy(implied)),'implied');
  assert.deepEqual(implied.reference,draft.reference);
  assert.deepEqual(implied.riff,draft.riff);
  assert.deepEqual(implied.modulation?.riffGrid,draft.modulation?.riffGrid);
  assert.deepEqual(modulationRelationship(implied),pair);
  assert.ok(modulationClickEvents(implied,-1e-6,12).every(e=>e.role==='new'));
  const committed = establishModulationTempo(implied);
  assert.equal(committed.reference.bpm,160);
  assert.equal(modulationPlaybackStage(committed),'established');
  assert.equal(committed.modulation?.tempoEstablished,true);
  assert.equal(modulationPlaybackStage(cloneRiffCycleStudy(committed)),'established');
  assert.equal(canAdoptModulation(committed),false);
  assert.equal(modulationRelationship(committed).sourceSteps,3);
  assert.equal(modulationRelationship(committed).sourceBeats,3);
  assert.equal(modulationRelationship(committed).gridCount,pair.gridCount);
  assert.ok(modulationClickEvents(committed,-1e-6,12).every(e=>e.role==='source'));
  assert.equal(committed.modulation?.riffGrid?.stepSteps,.75);
  assert.deepEqual(committed.riff.activeSteps,draft.riff.activeSteps);
  assert.equal(establishModulationTempo(draft),draft);
  const next=nextModulationProposal(committed);
  assert.equal(next.modulation?.tempoEstablished,false);
  assert.equal(next.reference.bpm,160);
});

test('Overlap and Imply can begin another layer immediately after Adopt Tempo', () => {
  const committed = establishModulationTempo(implyModulation(chooseModulationSteps(fixture(),3)));
  const overlap = toggleModulationPreview(committed);
  assert.equal(modulationPlaybackStage(overlap),'preview');
  assert.equal(overlap.reference.bpm,160);
  assert.equal(overlap.modulation?.tempoEstablished,false);
  assert.equal(modulationGroupingCount(overlap),3);
  const implied = implyModulation(committed);
  assert.equal(modulationPlaybackStage(implied),'implied');
  assert.equal(implied.reference.bpm,160);
  assert.equal(implied.modulation?.tempoEstablished,false);
  const second = establishModulationTempo(implied);
  assert.ok(Math.abs(second.reference.bpm-160*4/3)<1e-8);
});
