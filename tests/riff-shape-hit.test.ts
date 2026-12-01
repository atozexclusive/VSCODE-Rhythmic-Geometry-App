import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitsRiffShape } from '../src/lib/riffShapeHit.ts';

const triangle = [{x:100,y:20},{x:180,y:160},{x:20,y:160}];
test('shape bodies and strokes accept deliberate taps but nearby blank space does not', () => {
  assert.equal(hitsRiffShape(triangle,100,100),true);
  assert.equal(hitsRiffShape(triangle,100,165),true);
  assert.equal(hitsRiffShape(triangle,180,30),false);
  assert.equal(hitsRiffShape(triangle,5,10),false);
});
test('pulse geometry only accepts its edges and vertices', () => {
  assert.equal(hitsRiffShape(triangle,100,100,false),false);
  assert.equal(hitsRiffShape(triangle,100,160,false),true);
  assert.equal(hitsRiffShape(triangle,105,20,false),true);
  assert.equal(hitsRiffShape([],100,100),false);
  assert.equal(hitsRiffShape([{x:100,y:100}],105,100,false),true);
});
