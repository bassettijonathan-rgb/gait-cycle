// Neuron populations described by their average activity (the "activity
// based" model used in the cat locomotion models of Rybak, Markin and
// colleagues: Markin et al. 2010, Kim et al. 2022).
//
// Each population has a membrane potential V (mV). Its output f(V), between
// 0 and 1, is the fraction of its maximal firing. Rhythm-generating and
// pattern-forming cells carry a persistent sodium current (I_NaP) whose slow
// inactivation lets a half-centre burst on its own and then tire. Some
// interneurons adapt (a slow potassium current that builds up with their
// input), so they fire only at the start of their input. Synapses are conductances: excitation pulls V toward
// -10 mV, inhibition toward -75 mV.
//
//   C dV/dt = -gL (V - EL) - gNaP m h (V - ENa) - gE sE (V - EE)
//             - gI sI (V - EI) - gA A (V - EK)

const C = 10; // pF
const E_NA = 50;
const E_K = -80;
const E_E = -10;
const G_E = 10; // nS per unit of excitatory input
const G_I = 10;

// Parameters after Danner et al. 2016-2017 and Kim et al. 2022 (activity
// based cat and mouse CPG models): a strong leak keeps the persistent sodium
// plateau from sustaining itself once the current has inactivated.
export const TYPES = {
  // rhythm generator half-centre
  RG: { gL: 4.5, EL: -62.5, gNaP: 4.5, EI: -75 },
  // pattern formation
  PF: { gL: 2.8, EL: -60, gNaP: 0.5, EI: -75 },
  // pattern formation unit that adapts: a slow potassium current that grows
  // with its excitatory input, so it fires at the start of its input and
  // then falls silent while the input lasts
  TR: { gL: 2.8, EL: -60, gNaP: 0, EI: -75, gA: 14, tauA: 250 },
  // motor neuron pool
  MN: { gL: 1.6, EL: -64, gNaP: 0.3, EI: -70 },
  // plain interneuron
  IN: { gL: 2.8, EL: -60, gNaP: 0, EI: -75 },
  // interneuron that needs two inputs at once to fire (a gate)
  GATE: { gL: 2.8, EL: -70, gNaP: 0, EI: -75 },
  // a source: sensory fibres or a descending command whose activity is set
  // from outside every step (not a membrane)
  SRC: { src: true, gL: 1, EL: -60, gNaP: 0, EI: -75 },
};

// output: 0 below -50 mV, rising linearly to 1 at 0 mV
export function act(V) {
  if (V <= -50) return 0;
  if (V >= 0) return 1;
  return (V + 50) / 50;
}

const mNaP = (V) => 1 / (1 + Math.exp(-(V + 40) / 6));
const hInf = (V) => 1 / (1 + Math.exp((V + 45) / 4));
export const NAP = { tau0: 120, tauMax: 320 };
const tauH = (V) => NAP.tau0 + (NAP.tauMax - NAP.tau0) / Math.cosh((V + 35) / 15); // ms

export class Network {
  constructor() {
    this.pops = []; // {id, type, ...}
    this.index = new Map();
  }

  add(id, type, extra = {}) {
    const T = TYPES[type];
    if (!T) throw new Error(`type ${type}`);
    const i = this.pops.length;
    this.pops.push({ id, type, ...T, ...extra });
    this.index.set(id, i);
    return i;
  }

  idx(id) {
    const i = this.index.get(id);
    if (i === undefined) throw new Error(`no population ${id}`);
    return i;
  }

  // finalize after all populations are added
  build() {
    const n = this.pops.length;
    this.n = n;
    this.V = new Float64Array(n);
    this.h = new Float64Array(n);
    this.A = new Float64Array(n);
    this.f = new Float64Array(n);
    this.ext = new Float64Array(n); // external excitation this step
    this.extI = new Float64Array(n); // external inhibition this step
    this.sE = new Float64Array(n);
    this.sI = new Float64Array(n);
    this.gain = new Float64Array(n).fill(1); // Lab: silence a population
    this.inE = Array.from({ length: n }, () => []); // [src, w]
    this.inI = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
      const p = this.pops[i];
      this.V[i] = p.EL;
      this.h[i] = hInf(p.EL);
    }
    this.src = Uint8Array.from(this.pops, (p) => (p.src ? 1 : 0));
    this.edgesE = [];
    this.edgesI = [];
    return this;
  }

  connect(from, to, w) {
    if (!w) return;
    const a = typeof from === 'number' ? from : this.idx(from);
    const b = typeof to === 'number' ? to : this.idx(to);
    if (w > 0) this.inE[b].push(a, w);
    else this.inI[b].push(a, -w);
  }

  // set a source's activity (sensory fibres, descending drive)
  set(i, value) {
    this.f[i] = value > 0 ? value : 0;
  }

  // weight of an existing connection (for the page's wiring diagram)
  edges() {
    const out = [];
    for (let b = 0; b < this.n; b++) {
      const e = this.inE[b];
      for (let k = 0; k < e.length; k += 2) out.push({ from: e[k], to: b, w: e[k + 1] });
      const i = this.inI[b];
      for (let k = 0; k < i.length; k += 2) out.push({ from: i[k], to: b, w: -i[k + 1] });
    }
    return out;
  }

  // one step of dt ms (exponential Euler: exact for frozen conductances)
  step(dtMs) {
    const { n, pops, V, h, A, f, ext, extI, sE, sI, inE, inI } = this;
    for (let i = 0; i < n; i++) {
      if (pops[i].src) continue;
      let e = ext[i];
      const le = inE[i];
      for (let k = 0; k < le.length; k += 2) e += f[le[k]] * le[k + 1];
      let ih = extI[i];
      const li = inI[i];
      for (let k = 0; k < li.length; k += 2) ih += f[li[k]] * li[k + 1];
      sE[i] = e > 0 ? e : 0;
      sI[i] = ih > 0 ? ih : 0;
    }
    for (let i = 0; i < n; i++) {
      const p = pops[i];
      if (p.src) continue;
      const v = V[i];
      let g = p.gL;
      let gv = p.gL * p.EL;
      if (p.gNaP) {
        const gn = p.gNaP * mNaP(v) * h[i];
        g += gn;
        gv += gn * E_NA;
      }
      const ge = G_E * sE[i];
      g += ge;
      gv += ge * E_E;
      const gi = G_I * sI[i];
      g += gi;
      gv += gi * p.EI;
      if (p.gA) {
        const ga = p.gA * A[i];
        g += ga;
        gv += ga * E_K;
      }
      const vInf = gv / g;
      V[i] = vInf + (v - vInf) * Math.exp((-dtMs * g) / C);
      if (p.gNaP) {
        const hi = hInf(V[i]);
        h[i] = hi + (h[i] - hi) * Math.exp(-dtMs / tauH(V[i]));
      }
      const out = act(V[i]) * this.gain[i];
      if (p.gA) A[i] += ((sE[i] - A[i]) * dtMs) / p.tauA;
      f[i] = out;
    }
    ext.fill(0);
    extI.fill(0);
  }
}
