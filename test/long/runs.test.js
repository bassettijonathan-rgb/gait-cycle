// Longer runs of the whole model: walking at three speeds, a long walk,
// fictive locomotion under curare, the spinal cut and the drug, and the hip
// held back. About a minute in all.

import test from 'node:test';
import assert from 'node:assert/strict';
import { walk, speedSeries, timing, fictive, spinal, hipHold, splitBelt } from '../../src/sim/experiments.js';

test('a faster belt shortens the cycle, mostly by shortening stance', () => {
  const s = speedSeries([0.4, 0.8], 8);
  const slow = s[0.4];
  const fast = s[0.8];
  assert.ok(slow.n >= 10 && fast.n >= 10, `${slow.n} and ${fast.n} steps`);
  assert.ok(fast.cycle < slow.cycle - 0.08, `cycle ${slow.cycle.toFixed(3)} -> ${fast.cycle.toFixed(3)} s`);
  const dStance = slow.stance - fast.stance;
  const dSwing = Math.abs(slow.swing - fast.swing);
  assert.ok(dStance > 0.08, `stance ${slow.stance.toFixed(3)} -> ${fast.stance.toFixed(3)} s`);
  assert.ok(dSwing < dStance / 2, `swing ${slow.swing.toFixed(3)} -> ${fast.swing.toFixed(3)} s`);
  for (const r of [slow, fast]) {
    assert.ok(r.duty > 0.5, `duty factor ${r.duty.toFixed(2)}: a walk`);
    assert.ok(r.phase > 0.4 && r.phase < 0.6, `the legs alternate (phase ${r.phase.toFixed(2)})`);
  }
});

test('twenty seconds of walking: upright, regular, every number finite', () => {
  let low = Infinity;
  let bad = 0;
  const { sim } = walk({
    speed: 0.6,
    T: 20,
    rec: false,
    each: (s) => {
      if (s.t > 2 && s.mech.body.jy[1] < low) low = s.mech.body.jy[1];
      if (!Number.isFinite(s.mech.body.q[1])) bad += 1;
    },
  });
  assert.equal(bad, 0);
  assert.ok(low > 0.15, `lowest hip ${low.toFixed(3)} m`);
  const t = timing(sim, 3);
  assert.ok(t.n >= 50, `${t.n} steps`);
  const cycles = sim.steps.filter((s) => s.tLO > 3).map((s) => s.tEnd - s.tLO);
  const m = cycles.reduce((a, b) => a + b, 0) / cycles.length;
  const sd = Math.sqrt(cycles.reduce((a, b) => a + (b - m) ** 2, 0) / cycles.length);
  assert.ok(sd / m < 0.08, `cycle varies by ${((100 * sd) / m).toFixed(1)}%`);
  // neuron populations fire between 0 and 1; sensory and brainstem sources
  // are rates in units of 100 impulses/s
  sim.net.pops.forEach((p, i) => {
    const v = sim.net.f[i];
    assert.ok(Number.isFinite(v) && v >= 0 && (p.type === 'SRC' || v <= 1), `${p.id} = ${v}`);
  });
});

test('curare: the legs hang still while flexor and extensor nerves alternate', () => {
  const r = fictive();
  assert.ok(r.bursts >= 4, `${r.bursts} hip flexor bursts`);
  assert.ok(r.period > 0.4 && r.period < 1.5, `period ${r.period.toFixed(2)} s`);
  assert.ok(r.corr < -0.3, `flexor and extensor nerves out of phase (r = ${r.corr.toFixed(2)})`);
  assert.ok(r.move < 3, `the knee moves ${r.move.toFixed(1)} degrees`);
});

test('cutting the cord stops the steps, and a drug brings them back', () => {
  const r = spinal();
  assert.ok(r.swingsCut <= 1, `${r.swingsCut} steps after the cut`);
  assert.ok(r.swingsDrug >= 4, `${r.swingsDrug} steps with the drug`);
});

test('a leg does not lift while its hip is held back', () => {
  const r = hipHold();
  assert.ok(r.stance > 2 * r.control, `stance ${r.stance.toFixed(2)} s against ${r.control.toFixed(2)} s`);
  assert.ok(r.toLift !== null && r.toLift < 0.6, `lifts ${r.toLift?.toFixed(2)} s after release`);
});

test('split belts: each leg keeps its own stance, both keep one cycle', () => {
  const r = splitBelt();
  assert.ok(Math.abs(r.cycleL / r.cycleR - 1) < 0.05, `cycles ${r.cycleL.toFixed(3)} and ${r.cycleR.toFixed(3)} s`);
  assert.ok(r.stanceL > r.stanceR, `slow leg stance ${r.stanceL.toFixed(3)}, fast ${r.stanceR.toFixed(3)} s`);
});
