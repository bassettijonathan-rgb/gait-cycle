// What the page keeps of the run: the last seconds of every trace, sampled
// at every neural step (0.5 ms), and the log of completed steps.

export const NDT = 5e-4;
export const NMUS = 10;

export class Traces {
  constructor(seconds = 14) {
    this.cap = Math.round(seconds / NDT);
    this.emg = new Float32Array(this.cap * 2 * NMUS); // raw EMG
    this.env = new Float32Array(this.cap * 2 * NMUS); // rectified, smoothed
    this.ang = new Float32Array(this.cap * 8);
    this.ph = new Uint8Array(this.cap * 2);
    this.load = new Float32Array(this.cap * 2);
    this.envNow = new Float32Array(2 * NMUS);
    this.reset();
  }

  reset() {
    this.total = 0; // samples ever pushed
    this.tEnd = 0; // time of the last sample
    this.envNow.fill(0);
    this.steps = [];
  }

  push(f, tag) {
    const n = f.n;
    const C = 2 * NMUS;
    const k = NDT / 0.025;
    for (let i = 0; i < n; i++) {
      const j = (this.total + i) % this.cap;
      for (let c = 0; c < C; c++) {
        const v = f.emg[i * C + c];
        this.emg[j * C + c] = v;
        this.envNow[c] += (Math.abs(v) - this.envNow[c]) * k;
        this.env[j * C + c] = this.envNow[c];
      }
      for (let c = 0; c < 8; c++) this.ang[j * 8 + c] = f.ang[i * 8 + c];
      this.ph[j * 2] = f.ph[i * 2];
      this.ph[j * 2 + 1] = f.ph[i * 2 + 1];
      this.load[j * 2] = f.load[i * 2];
      this.load[j * 2 + 1] = f.load[i * 2 + 1];
    }
    this.total += n;
    this.tEnd = f.t;
    for (const s of f.steps) this.steps.push({ ...s, ...tag });
    if (this.steps.length > 400) this.steps.splice(0, this.steps.length - 300);
  }

  // first and one-past-last valid global sample index
  get first() {
    return Math.max(0, this.total - this.cap);
  }

  // global sample index at time t (clamped to what is kept)
  index(t) {
    const j = Math.round(this.total - 1 - (this.tEnd - t) / NDT);
    return Math.max(this.first, Math.min(this.total - 1, j));
  }

  time(j) {
    return this.tEnd - (this.total - 1 - j) * NDT;
  }

  has(t) {
    return this.total > 0 && t >= this.time(this.first) && t <= this.tEnd + 1e-9;
  }

  e(j, side, m) {
    return this.emg[(j % this.cap) * 2 * NMUS + side * NMUS + m];
  }

  envAt(j, side, m) {
    return this.env[(j % this.cap) * 2 * NMUS + side * NMUS + m];
  }

  a(j, side, joint) {
    return this.ang[(j % this.cap) * 8 + side * 4 + joint];
  }

  phase(j, side) {
    return this.ph[(j % this.cap) * 2 + side];
  }

  loadAt(j, side) {
    return this.load[(j % this.cap) * 2 + side];
  }

  // completed steps of a leg, newest last
  stepsOf(side) {
    const S = side === 0 ? 'L' : 'R';
    return this.steps.filter((s) => s.side === S);
  }

  // average of the last steps of a leg that are still in the buffer and
  // were taken with the current settings
  average(side, key, bins = 120, max = 8) {
    const steps = this.stepsOf(side).filter((s) => this.has(s.tLO) && s.tEnd <= this.tEnd && (key === undefined || s.key === key));
    const use = steps.slice(-max);
    if (!use.length) return null;
    const ang = Array.from({ length: 4 }, () => new Float64Array(bins));
    const env = Array.from({ length: NMUS }, () => new Float64Array(bins));
    const load = new Float64Array(bins);
    let e1 = 0;
    let td = 0;
    let e3 = 0;
    let cyc = 0;
    let sw = 0;
    let st = 0;
    for (const s of use) {
      const T = s.tEnd - s.tLO;
      cyc += T / use.length;
      sw += (s.tTD - s.tLO) / use.length;
      st += (s.tEnd - s.tTD) / use.length;
      e1 += (s.tE1 - s.tLO) / T / use.length;
      td += (s.tTD - s.tLO) / T / use.length;
      e3 += (s.tE3 - s.tLO) / T / use.length;
      for (let b = 0; b < bins; b++) {
        const j = this.index(s.tLO + ((b + 0.5) / bins) * T);
        for (let q = 0; q < 4; q++) ang[q][b] += this.a(j, side, q) / use.length;
        for (let m = 0; m < NMUS; m++) env[m][b] += this.envAt(j, side, m) / use.length;
        load[b] += this.loadAt(j, side) / use.length;
      }
    }
    return { n: use.length, cycle: cyc, swing: sw, stance: st, phases: { e1, td, e3 }, ang, env, load };
  }
}
