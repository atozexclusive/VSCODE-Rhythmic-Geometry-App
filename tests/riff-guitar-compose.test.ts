import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeGuitarOffset, type LowGuitar } from '../src/lib/lowGuitar';
import { createRiffCycleStudy, createRiffPhrase } from '../src/lib/riffCycleStudy';
import { guitarSettingsAtStep } from '../src/lib/riffCycleAudio';

function perform(pattern: string) {
  const phrase = {
    activeSteps: [...pattern].map(n => n !== '-'),
    accents: [...pattern].map(n => n === 'A'),
  };
  return Array.from({ length: 4 }, (_, pass) => [...pattern].map((n, i) =>
    n === '-' ? '-' : composeGuitarOffset(phrase, i, pass * pattern.length + i)
  ).join(''));
}

test('Compose moves a response note and returns to the low string', () => {
  assert.deepEqual(perform('A-x-xx-'), ['0-0-10-', '0-0-30-', '0-0-10-', '0-0-01-']);
  assert.deepEqual(perform('xAxx'), ['0100','0300','0100','0001']);
});
test('single hits vary across passes and rests stay silent', () => {
  assert.deepEqual(perform('--x'), ['--0','--1','--0','--3']);
  assert.deepEqual(perform('---'), ['---','---','---','---']);
});
test('Compose changes tuning only and resolves to Auto articulation after save and seek', () => {
  const riff = createRiffPhrase(4);
  riff.activeSteps = [true,true,true,true];
  riff.accents = [true,false,false,false];
  const lowGuitar: LowGuitar = {tuning:28,articulation:'compose'};
  const study = createRiffCycleStudy(JSON.parse(JSON.stringify({riff,lowGuitar})));
  const note = (step:number) => guitarSettingsAtStep(study, study.lowGuitar!, step, step%4);
  assert.deepEqual([note(2),note(6),note(2),note(15)].map(n=>n.tuning), [29,31,29,29]);
  for (let i=0;i<16;i++) assert.equal(note(i).articulation,'auto');
  assert.deepEqual(study.lowGuitar,lowGuitar);
  for (const articulation of ['auto','open','mute'] as const) {
    const settings = {tuning:28,articulation};
    assert.equal(guitarSettingsAtStep(study,settings,6,2),settings);
  }
});
