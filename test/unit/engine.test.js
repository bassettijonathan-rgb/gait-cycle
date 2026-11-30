// Fast checks of the model's parts and of the whole: the muscle curves, the
// sensory endings, the brainstem drive, determinism, and the first steps.

import test from 'node:test';
import assert from 'node:assert/strict';
import { forceLength, forceVelocity, passiveForce } from '../../src/sim/muscle.js';
import { iaRate, iiRate, ibRate } from '../../src/sim/senses.js';
import { driveForSpeed } from '../../src/sim/sim.js';
import { makeSim, run, stepsOf } from '../../src/sim/experiments.js';

test('a muscle pulls hardest at its optimal length and less when it shortens', () => {
  assert.ok(Math.abs(forceLength(1) - 1) < 1e-9, 'peak of the force-length curve');
  assert.ok(forceLength(0.6) < 0.7 && forceLength(1.4) < 0.7, 'falls off on both sides');
  assert.equal(forceVelocity(0), 1, 'isometric');
  assert.equal(forceVelocity(-1), 0, 'no force at the top shortening speed');
  assert.ok(forceVelocity(0.5) > 1.2, 'resists being stretched');
  assert.equal(passiveForce(1), 0, 'no passive force at rest length');
  assert.ok(passiveForce(1.3) > 0.05, 'stretched tissue pulls back');
});

test('spindles report stretch and its speed, tendon organs active force', () => {
  assert.equal(iaRate(0, 0, 0), 80, 'resting discharge');
  assert.ok(iaRate(2, 50, 0.5) > iaRate(2, 0, 0.5), 'Ia: stretch speed adds');
  assert.ok(iaRate(0, -50, 0) < 80, 'Ia: shortening lowers it');
  assert.ok(iiRate(3, 0) > iiRate(0, 0), 'II: length');
  assert.ok(Math.abs(ibRate(10, 50, 0) - 66.6) < 1e-9, 'Ib in proportion to force');
  assert.ok(ibRate(10, 50, 10) < 0.15 * ibRate(10, 50, 0), 'passive force counts a tenth');
});

test('the brainstem drive grows with the speed of the belt', () => {
  assert.ok(driveForSpeed(0.8) > driveForSpeed(0.4));
});

function snapshot(sim) {
  return {
    q: Array.from(sim.mech.body.q),
    f: Array.from(sim.net.f),
    steps: sim.steps.map((s) => [s.side, s.tLO, s.tTD, s.tEnd]),
  };
}

test('the same seed gives exactly the same run', () => {
  const a = makeSim({ speed: 0.6 });
  const b = makeSim({ speed: 0.6 });
  run(a, 1.5);
  run(b, 1.5);
  assert.deepEqual(snapshot(a), snapshot(b));
});

test('another seed builds other motor units', () => {
  const a = makeSim({ speed: 0.6, seed: 1 });
  const b = makeSim({ speed: 0.6, seed: 2 });
  run(a, 1);
  run(b, 1);
  assert.notDeepEqual(snapshot(a).q, snapshot(b).q);
});

test('on a moving belt the legs start to step and take turns', () => {
  const sim = makeSim({ speed: 0.6 });
  let low = Infinity;
  run(sim, 4, null, (s) => {
    if (s.mech.body.jy[1] < low) low = s.mech.body.jy[1];
  });
  const L = stepsOf(sim, 0, 1);
  const R = stepsOf(sim, 1, 1);
  assert.ok(L.length >= 3 && R.length >= 3, `${L.length} left and ${R.length} right steps`);
  assert.ok(low > 0.15, `the hip stays up (lowest ${low.toFixed(3)} m)`);
  for (const q of sim.mech.body.q) assert.ok(Number.isFinite(q));
  // alternation: each right lift-off falls between two left ones
  const l = L.map((s) => s.tLO);
  const r = R.map((s) => s.tLO).filter((t) => t > l[0] && t < l[l.length - 1]);
  for (const t of r) {
    const k = l.findIndex((x) => x > t);
    const frac = (t - l[k - 1]) / (l[k] - l[k - 1]);
    assert.ok(frac > 0.3 && frac < 0.7, `right leg lifts at ${frac.toFixed(2)} of the left cycle`);
  }
});
