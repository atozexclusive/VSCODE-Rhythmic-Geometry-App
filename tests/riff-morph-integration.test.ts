import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRiffCycleStudy, createRiffPhrase, cloneRiffCycleStudy, getRiffPhrasePoints, getRiffStepIndexAtReferenceStep, toggleRiffStep, setRiffStepActive } from '../src/lib/riffCycleStudy';
import { startRiffMorph, setRiffMorphLevel, stopRiffMorph, selectRiffMorphGrouping, setRiffMorphSubdivisions, riffMorphEvents, RIFF_MORPH_GROUPINGS } from '../src/lib/riffMorph';

test('Morph survives scene reconstruction and keeps actual canvas accent coordinates', () => {
  const base = createRiffCycleStudy({ riff: createRiffPhrase(10, {
    activeSteps: Array(10).fill(true), accents: Array.from({ length:10 }, (_,i) => [0,3,6].includes(i)),
  }) });
  const morphed = setRiffMorphLevel(startRiffMorph(base),1);
  const reconstructed = createRiffCycleStudy(JSON.parse(JSON.stringify(cloneRiffCycleStudy(morphed))));
  assert.equal(reconstructed.morph?.level,1);
  assert.equal(reconstructed.riff.stepCount,13);
  assert.deepEqual(getRiffPhrasePoints(reconstructed,0,0,1).filter(p=>p.accented).map(p=>[p.x,p.y]),
    getRiffPhrasePoints(base,0,0,1).filter(p=>p.accented).map(p=>[p.x,p.y]));
  assert.equal(getRiffStepIndexAtReferenceStep(reconstructed,3),4);
  assert.equal(getRiffStepIndexAtReferenceStep(reconstructed,10),0);
  assert.deepEqual(stopRiffMorph(reconstructed).riff,base.riff);
});

test('preset 2–2–3 keeps the accent triangle while subdivisions and anchors are muted', () => {
  const initial = selectRiffMorphGrouping(createRiffCycleStudy(), [2,2,3]);
  const anchorPoints = (study: typeof initial) => getRiffPhrasePoints(study, 0,0,1).filter(p=>p.accented).map(p=>[p.x,p.y]);
  const shape = anchorPoints(initial);
  assert.equal(initial.riff.stepCount,7);
  const expanded = setRiffMorphLevel(initial,1);
  assert.equal(expanded.riff.stepCount,10);
  assert.deepEqual(anchorPoints(expanded),shape);
  const muted = toggleRiffStep(expanded,1);
  assert.equal(muted.riff.activeSteps[1],false);
  assert.deepEqual(anchorPoints(muted),shape);
  assert.ok(!riffMorphEvents(muted,-1e-6,7-1e-7).some(e=>e.index===1));
  const silentAnchor = setRiffStepActive(muted,0,false);
  assert.deepEqual(anchorPoints(silentAnchor),shape);
  assert.equal(silentAnchor.riff.accents[0],true);
  assert.equal(toggleRiffStep(muted,1).riff.activeSteps[1],true);
  const accentsOnly = setRiffMorphSubdivisions(expanded,false);
  assert.equal(riffMorphEvents(accentsOnly,-1e-6,7-1e-7).length,3);
  assert.deepEqual(anchorPoints(accentsOnly),shape);
  const further = setRiffMorphLevel(accentsOnly,2);
  assert.equal(riffMorphEvents(further,-1e-6,7-1e-7).length,3);
  assert.deepEqual(anchorPoints(further),shape);
});

test('all quick groupings create the requested initial grid and lock its geometry', () => {
  for (const groups of RIFF_MORPH_GROUPINGS) {
    const initial = selectRiffMorphGrouping(createRiffCycleStudy(),groups);
    assert.deepEqual(initial.morph?.groups,groups);
    assert.equal(initial.riff.stepCount,groups.reduce((a,b)=>a+b,0));
    assert.equal(initial.riff.accents.filter(Boolean).length,groups.length);
  }
});

test('Grouping starts on, remains user-controlled during Morph, and restores on exit', () => {
  const original = createRiffCycleStudy({ showPhraseGroupings: false });
  const initial = selectRiffMorphGrouping(original,[2,2,3]);
  assert.equal(initial.showPhraseGroupings,true);
  const hidden = { ...initial, showPhraseGroupings:false };
  assert.equal(setRiffMorphLevel(hidden,1).showPhraseGroupings,false);
  assert.equal(selectRiffMorphGrouping(hidden,[3,3,2]).showPhraseGroupings,false);
  assert.equal(stopRiffMorph(hidden).showPhraseGroupings,false);
  const originallyShown = startRiffMorph({ ...stopRiffMorph(initial), showPhraseGroupings:true });
  assert.equal(stopRiffMorph({ ...originallyShown, showPhraseGroupings:false }).showPhraseGroupings,true);
});
