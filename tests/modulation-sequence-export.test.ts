import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRiffCycleStudy,getReferenceStepsPerSecond} from '../src/lib/riffCycleStudy.ts';
import {chooseModulationSteps,modulationPlaybackStage,modulationClickEvents,modulationSubdivisionEvents} from '../src/lib/riffModulation.ts';
import {createModulationTransition, transitionPresets, tempoJourney, returnRelationship} from '../src/lib/riffModulationTransition.ts';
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

test('saved custom stages export in order, adopting once and returning to the main pulse', () => {
  const base = createRiffCycleStudy();
  const study = chooseModulationSteps({ ...base, riffSequenceEnabled: false, landingEditEnabled: false, overlay: { ...base.overlay, enabled: false } }, 3);
  study.modulation!.transitionRows = [
    { pulse: 'Adopt', subs: false, cycles: 1 },
    { pulse: 'Adopt', subs: true, cycles: 3 },
    { pulse: 'Imply', subs: false, cycles: 2 },
    { pulse: 'Main', subs: true, cycles: 1 },
  ];
  const plan = createModulationTransition(createRiffCycleStudy(JSON.parse(JSON.stringify(study))))!;
  const sequence = fitModulationSequence(plan, 8);
  const stages = sequence.boundaries.slice(0,-1).map(b => modulationExportStudyAt(sequence,b));
  assert.deepEqual(stages.map(modulationPlaybackStage), ['established','established','implied','original']);
  assert.deepEqual(stages.map(s => s.pulseLayerVisible), [false,true,false,true]);
  assert.equal(sequence.boundaries[2], 4 * sequence.boundaries[1]);
  assert.equal(stages[0].reference.bpm, stages[1].reference.bpm);
  assert.notEqual(stages[0].reference.bpm, study.reference.bpm);
  assert.equal(plan.result.reference.bpm, study.reference.bpm);
  assert.equal(sequence.seconds, sequence.boundaries[4] / sequence.rate);
});

test('successive modulations share one clock and export each full group at its own tempo', () => {
  const base = createRiffCycleStudy();
  const study = chooseModulationSteps({ ...base, reference: {...base.reference, bpm:90, subdivision:16},
    riffSequenceEnabled:false, landingEditEnabled:false, overlay:{...base.overlay,enabled:false} },3);
  const rows = [{pulse:'Main' as const,subs:false,cycles:1},{pulse:'Adopt' as const,subs:true,cycles:2}];
  study.modulation!.transitionRows = rows;
  study.modulation!.hideRiff = true;
  study.modulation!.nextModulations = [
    { count:3, subdivision:16, fit:16, rows },
    { count:4, subdivision:12, fit:8, rows },
  ];
  const saved = JSON.stringify(study);
  const plan = createModulationTransition(createRiffCycleStudy(JSON.parse(saved)))!;
  const sequence = fitModulationSequence(plan,8);
  assert.deepEqual(sequence.stages.map(s => s.reference.bpm),[90,120,120,160,160,120]);
  assert.equal(plan.result.modulation?.riffGrid?.subdivision,8);
  assert.equal(plan.result.reference.bpm,120);
  for (const [i,stage] of sequence.stages.entries()) {
    assert.equal(stage.modulation?.hideRiff,true);
    assert.equal(getReferenceStepsPerSecond(stage.reference),sequence.rate);
    const start = sequence.boundaries[i];
    assert.equal(modulationExportStudyAt(sequence,start),stage);
    const clicks = modulationSequenceWindows(sequence,start-0.001,start+0.001)
      .flatMap(w=>modulationClickEvents(w.study,w.after,w.through));
    assert.deepEqual(clicks.map(c=>c.time),[start]);
  }
  assert.equal(sequence.seconds,sequence.boundaries[6]/sequence.rate);
  assert.equal(JSON.stringify(study),saved);
  study.modulation!.nextModulations![0].count = 1;
  assert.equal(createModulationTransition(study),null);
});

test('presets only advance the tempo journey when the pulse is adopted', () => {
  const base = createRiffCycleStudy();
  const study = chooseModulationSteps({ ...base, reference: {...base.reference, bpm:90, subdivision:16},
    riffSequenceEnabled:false, landingEditEnabled:false, overlay:{...base.overlay,enabled:false} },3);
  for (const [name, rows] of Object.entries(transitionPresets)) {
    study.modulation!.transitionRows = rows;
    const plan = createModulationTransition(study)!;
    const stops = tempoJourney(plan.stages, 90);
    assert.deepEqual(stops.map(s => s.bpm), name === 'Implied' ? [90] : [90,120]);
    if (name !== 'Implied') assert.equal(stops[1].stage,rows.findIndex(r => r.pulse === 'Adopt'));
  }
  assert.deepEqual(returnRelationship(120,90,16), { count:4, subdivision:12 });
  assert.equal(returnRelationship(103,90,16),undefined);
  study.modulation!.transitionRows = transitionPresets.Direct;
  study.modulation!.nextModulations = [{ ...returnRelationship(120,90,16)!, fit:16, rows:transitionPresets.Quick }];
  const plan = createModulationTransition(study)!;
  assert.deepEqual(tempoJourney(plan.stages,90).map(s => s.bpm),[90,120,90]);
});
