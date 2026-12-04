import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modulationTickSamples } from '../src/lib/modulationTick.ts';

test('new-pulse ticks have one deterministic envelope without alternating accents',()=>{
 for(const rate of [44100,48000]) {
  const first=modulationTickSamples(rate), next=modulationTickSamples(rate);
  assert.deepEqual(first,next);
  assert.equal(first.length,Math.ceil(rate*.05));
  assert.equal(first[0],0);
  assert.ok(Math.max(...first.map(Math.abs))<=1);
  assert.ok(Math.abs(first[first.length-1])<.0001);
  let crossings=0;
  for(let i=1;i<first.length;i++)if(first[i-1]<0&&first[i]>=0)crossings++;
  assert.ok(Math.abs(crossings-115)<=1,'tick keeps its distinct 2300Hz pitch');
 }
});
