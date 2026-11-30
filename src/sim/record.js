// Records a run of the model at every neural step (0.5 ms): the joint
// angles, each muscle's EMG (rectified and smoothed), each motor neuron
// pool's output, the load on each paw and the phase of each leg. The
// Validation checks and the Lab's measurements read their numbers from it.

import { NDT } from './sim.js';
import { MUSCLES } from './anatomy.js';

export const NM = MUSCLES.length;
export const MUSCLE_INDEX = Object.fromEntries(MUSCLES.map((m, j) => [m.id, j]));
const JOINT_IDS = ['hip', 'knee', 'ankle', 'mtp'];
const DEG = 180 / Math.PI;

export class Recorder {
  constructor(sim, seconds) {
    const n = Math.ceil(seconds / NDT) + 2;
    this.sim = sim;
    this.cap = n;
    this.n = 0;
    this.t = new Float64Array(n);
    this.ang = new Float32Array(n * 8); // deg: L hip knee ankle mtp, R ...
    this.env = new Float32Array(n * 2 * NM); // rectified, smoothed EMG
    this.mn = new Float32Array(n * 2 * NM); // motor neuron pool output
    this.load = new Float32Array(n * 2); // N, vertical, per paw
    this.fx = new Float32Array(n * 2); // N, fore-aft, per paw (+ forward)
    this.phase = new Uint8Array(n * 2);
    this.hipY = new Float32Array(n);
    this.joints = [];
    for (const S of ['L', 'R']) for (const id of JOINT_IDS) this.joints.push(sim.mech.joint(S, id));
    this.mnIdx = [];
    for (const S of ['L', 'R']) this.mnIdx.push(...sim.spinal.ix[S].MN);
  }

  sample() {
    const i = this.n;
    if (i >= this.cap) return;
    const { sim } = this;
    this.t[i] = sim.t;
    for (let k = 0; k < 8; k++) this.ang[i * 8 + k] = this.joints[k].angle * DEG;
    for (let k = 0; k < 2 * NM; k++) {
      this.env[i * 2 * NM + k] = sim.pools[k].env;
      this.mn[i * 2 * NM + k] = sim.net.f[this.mnIdx[k]];
    }
    let l0 = 0;
    let l1 = 0;
    let f0 = 0;
    let f1 = 0;
    for (const p of sim.mech.pads) {
      if (p.side === 'L') {
        l0 += p.fn;
        f0 += p.ft;
      } else {
        l1 += p.fn;
        f1 += p.ft;
      }
    }
    this.load[i * 2] = l0;
    this.load[i * 2 + 1] = l1;
    this.fx[i * 2] = f0;
    this.fx[i * 2 + 1] = f1;
    this.phase[i * 2] = sim.phase[0];
    this.phase[i * 2 + 1] = sim.phase[1];
    this.hipY[i] = sim.mech.body.jy[1];
    this.n = i + 1;
  }

  // sample index at (or just after) time t
  at(t) {
    let lo = 0;
    let hi = this.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.t[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  angle(i, side, joint) {
    return this.ang[i * 8 + side * 4 + JOINT_IDS.indexOf(joint)];
  }

  emg(i, side, muscle) {
    return this.env[i * 2 * NM + side * NM + MUSCLE_INDEX[muscle]];
  }

  motor(i, side, muscle) {
    return this.mn[i * 2 * NM + side * NM + MUSCLE_INDEX[muscle]];
  }
}
