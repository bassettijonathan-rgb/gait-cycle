// The message interface the page talks to: it builds the model, runs it for
// as long as asked, repeats itself exactly, and applies the Lab settings.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimServer } from '../../src/sim/server.js';
import { MUSCLES } from '../../src/sim/anatomy.js';

const NM = MUSCLES.length;

function server() {
  const got = [];
  const handle = createSimServer((msg) => got.push(msg));
  return { got, handle, last: (type) => got.filter((m) => m.type === type).pop() };
}

test('init answers with the model and a first frame', () => {
  const s = server();
  s.handle({ type: 'init', settings: { speed: 0.6 } });
  const ready = s.last('ready');
  assert.ok(ready, 'ready');
  assert.equal(ready.info.muscles.length, NM);
  assert.equal(ready.info.joints.length, 4);
  assert.ok(ready.info.pops.length > 30, 'neuron populations described');
  assert.ok(ready.info.edges.length > 30, 'their connections described');
  const frame = s.last('frame');
  assert.ok(frame.n > 0);
  assert.equal(frame.emg.length, frame.n * 2 * NM);
  assert.equal(frame.ang.length, frame.n * 8);
  assert.equal(frame.f.length, ready.info.pops.length);
  assert.ok(!s.last('error'), 'no error');
});

test('advance runs the model for the time asked', () => {
  const s = server();
  s.handle({ type: 'init', settings: { speed: 0.6 } });
  const t0 = s.last('frame').t;
  s.handle({ type: 'advance', ms: 100 });
  const f = s.last('frame');
  assert.ok(Math.abs(f.t - t0 - 0.1) < 1e-6, `time ${f.t - t0}`);
  assert.equal(f.n, 200);
  for (const v of f.ang) assert.ok(Number.isFinite(v));
});

test('the same messages give the same frames', () => {
  const runOnce = () => {
    const s = server();
    s.handle({ type: 'init', settings: { speed: 0.7 } });
    for (let k = 0; k < 10; k++) s.handle({ type: 'advance', ms: 100 });
    s.handle({ type: 'tap', side: 0 });
    for (let k = 0; k < 5; k++) s.handle({ type: 'advance', ms: 100 });
    const f = s.last('frame');
    return { jx: Array.from(f.jx), jy: Array.from(f.jy), emg: Array.from(f.emg) };
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('curare silences the muscles but not their nerves', () => {
  const s = server();
  s.handle({ type: 'init', settings: { speed: 0.6 } });
  s.handle({ type: 'set', settings: { curare: true } });
  assert.equal(s.last('settings').settings.curare, true);
  let nerve = 0;
  let act = 0;
  for (let k = 0; k < 30; k++) {
    s.handle({ type: 'advance', ms: 100 });
    const f = s.last('frame');
    for (const v of f.emg) nerve = Math.max(nerve, v);
    if (k > 5) for (const v of f.act) act = Math.max(act, v);
  }
  assert.ok(nerve > 0, 'the motor nerves still fire');
  assert.ok(act < 0.01, `muscle activation ${act}`);
});

test('taps, shocks and a reset are answered without errors', () => {
  const s = server();
  s.handle({ type: 'init', settings: { speed: 0.6 } });
  s.handle({ type: 'tap', side: 0 });
  s.handle({ type: 'stim', side: 0, seconds: 0.3 });
  s.handle({ type: 'advance', ms: 200 });
  s.handle({ type: 'reset', settings: { speed: 0.5 } });
  assert.equal(s.last('reset').settings.speed, 0.5);
  assert.ok(s.last('frame').t < 1, 'started again');
  assert.ok(!s.last('error'), s.last('error')?.message);
});
