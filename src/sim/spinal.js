// The spinal locomotor network of the two hind legs, after the two-level
// central pattern generator of Rybak, McCrea and colleagues (Rybak et al.
// 2006; McCrea & Rybak 2008; Markin et al. 2010; Kim et al. 2022).
//
// Per leg:
//   rhythm generator  RG-F and RG-E: two half-centres that inhibit each other
//                     through interneurons (In-F, In-E). Each can burst on
//                     its own (persistent sodium current) and then tires.
//   pattern formation PF-F (flexors, all swing), PF-E (extensors, stance),
//                     PF-LO: an adapting unit that bursts at lift-off (knee
//                     and ankle flexion, phase F); it holds off PF-TD through
//                     an inhibitory interneuron, so PF-TD takes over later in
//                     swing (knee and ankle extensors before touchdown,
//                     phase E1).
//   motor level       per muscle: a motor neuron pool (MN), a Ia inhibitory
//                     interneuron that inhibits the antagonists (reciprocal
//                     inhibition), and a Renshaw cell (recurrent inhibition).
// Sensory fibres (sources): Ia (spindle: stretch speed and length), II
// (spindle: length), Ib (tendon organ: force), paw skin (contact and a tap on
// the top of the paw). The brainstem sends a tonic drive to the rhythm
// generators; more drive to RG-F gives faster stepping.

import { Network } from './neurons.js';
import { MUSCLES } from './anatomy.js';

export const MUSCLE_IDS = MUSCLES.map((m) => m.id);

// reciprocal Ia inhibition: whose Ia interneuron inhibits whom
export const ANTAGONISTS = {
  IP: ['BF'],
  SAm: ['BF', 'VA'],
  SAa: ['BF'],
  RF: ['ST'],
  VA: ['ST', 'SAm'],
  ST: ['VA', 'RF'],
  BF: ['IP', 'SAa', 'SAm'],
  TA: ['GA', 'SOL'],
  GA: ['TA'],
  SOL: ['TA'],
};

// pattern formation onto motor neurons: which PF unit drives which muscle
export const PF_TO_MN = {
  IP: { PFF: 2.922, PFTD: 1.465 },
  SAm: { PFLO: 34.04, PFF: 13.58 },
  SAa: { PFF: 27.11, PFTD: 16.94, PFE: 1.694 },
  RF: { PFF: 0.2399, PFTD: 0.6387, PFE: 0.1604 },
  VA: { PFTD: 0.1437, PFE: 0.8149 },
  ST: { PFLO: 2.481 },
  BF: { PFE: 0.4149 },
  TA: { PFF: 0.5685, PFLO: 0.3969, PFTD: 0.1703 },
  GA: { PFTD: 0.0405, PFE: 0.3218 },
  SOL: { PFTD: 0.1957, PFE: 0.222 },
};

// extensors whose tendon organs signal load
export const LOAD_MUSCLES = ['GA', 'SOL', 'VA'];
// positive force feedback from the tendon organs (relative weights)
export const IB_TO_MN = { VA: 1, GA: 0.5, SOL: 1 };
// anti-gravity extensors (held off by the lift-off unit in early swing)
export const EXTENSORS = ['VA', 'GA', 'SOL', 'BF'];
// muscles that work only in swing (held off in stance)
export const SWING_MUSCLES = ['IP', 'SAm', 'TA'];

// default weights; the Lab and the tuning tools can change them
export const W = {
  // rhythm generator
  rgToIn: 0.4,
  inToRg: 2,
  // brainstem drive: drive0 + driveSlope * speed (m/s) to RG-F
  drive0: -0.03758,
  driveSlope: 0.3746,
  driveF: 0.1, // weight of that drive onto RG-F
  driveE: 0.307, // to RG-E
  drivePF: 0.0,
  // pattern formation
  rgToPF: 0.7,
  rgToLO: 0.9,
  rgToTD: 0.5887,
  inToPF: 2,
  loToIn: 1.5,
  inLoToTD: 3,
  // left-right
  cinIn: 0.5,
  cinOut: 7.41,
  // afferents onto the rhythm generator
  // the hip flexor's spindles (stretched as the hip extends late in stance)
  // excite the flexor half-centre through the hip interneuron
  hipIIToHip: 0.07754,
  hipIaToHip: 0.02,
  hipToRGF: 0.7939,
  skinToLoad: 0.07183,
  ibToLoad: 0.02922,
  loadToRGE: 0.4019,
  loadToInE: 0.4321,
  loadToPFE: 0.03921,
  // the flexor half-centre's interneuron holds down the extensor motor
  // neurons in swing, the extensor one the swing muscles in stance: this
  // keeps their stretch reflexes from firing in the wrong phase
  inFToExt: 3.108,
  inEToFlex: 0.3731,
  ibToMN: 0.05235,
  // motor level
  iaToMN: 0.02918,
  iiToExt: 0.2625,
  iiToFlex: 0.4957,
  loToExt: 1.875,
  iaToIaIN: 0.4,
  pfToIaIN: 0.6,
  iaINToMN: 0.45,
  iaINToIaIN: 0.3,
  mnToR: 0.6,
  rToMN: 0.25,
  rToIaIN: 0.5,
  // tap on the top of the paw (stumbling corrective reaction)
  tapToGate: 0.5,
  gateFToMN: 0.5,
  gateEToMN: 0.3,
  pfToGate: 0.5,
};

const SIDE_IDS = ['L', 'R'];

export class Spinal {
  constructor(weights = {}) {
    this.w = { ...W, ...weights };
    const w = this.w;
    // pattern weights and load weights, with overrides
    const pfTo = {};
    for (const m of MUSCLE_IDS) pfTo[m] = { ...PF_TO_MN[m], ...(weights.pf?.[m] ?? {}) };
    const ibTo = { ...IB_TO_MN, ...(weights.ib ?? {}) };
    this.pfTo = pfTo;
    this.ibTo = ibTo;
    const net = new Network();
    this.net = net;
    const add = (id, type, meta) => net.add(id, type, meta);
    // descending drive (one command for both sides, like the MLR)
    add('BS.F', 'SRC', { kind: 'bs', label: 'Brainstem drive to flexor half-centre' });
    add('BS.E', 'SRC', { kind: 'bs', label: 'Brainstem drive to extensor half-centre' });
    add('BS.M', 'SRC', { kind: 'bs', label: 'Monoamines from the brainstem' });
    for (const s of SIDE_IDS) {
      const k = (id) => `${s}.${id}`;
      add(k('RGF'), 'RG', { kind: 'rg', side: s, label: 'RG-F' });
      add(k('RGE'), 'RG', { kind: 'rg', side: s, label: 'RG-E' });
      add(k('InF'), 'IN', { kind: 'inh', side: s, label: 'In-F' });
      add(k('InE'), 'IN', { kind: 'inh', side: s, label: 'In-E' });
      add(k('PFF'), 'PF', { kind: 'pf', side: s, label: 'PF-F' });
      add(k('PFE'), 'PF', { kind: 'pf', side: s, label: 'PF-E' });
      add(k('PFLO'), 'TR', { kind: 'pf', side: s, label: 'PF-LO' });
      add(k('PFTD'), 'PF', { kind: 'pf', side: s, label: 'PF-TD' });
      add(k('InLO'), 'IN', { kind: 'inh', side: s, label: 'In-LO' });
      add(k('CIN'), 'IN', { kind: 'inh', side: s, label: 'CIN' });
      // the two relays from the senses to the rhythm generator; their gain
      // is set by monoamines from the brainstem (see Sim)
      add(k('LoadIN'), 'IN', { kind: 'exc', side: s, label: 'Load IN' });
      add(k('HipIN'), 'IN', { kind: 'exc', side: s, label: 'Hip IN' });
      add(k('GateF'), 'GATE', { kind: 'exc', side: s, label: 'Tap-F' });
      add(k('GateE'), 'GATE', { kind: 'exc', side: s, label: 'Tap-E' });
      // sensory sources
      for (const m of MUSCLE_IDS) add(k(`Ia.${m}`), 'SRC', { kind: 'aff', side: s, label: `Ia ${m}` });
      for (const m of MUSCLE_IDS) add(k(`II.${m}`), 'SRC', { kind: 'aff', side: s, label: `II ${m}` });
      for (const m of LOAD_MUSCLES) add(k(`Ib.${m}`), 'SRC', { kind: 'aff', side: s, label: `Ib ${m}` });
      add(k('Skin'), 'SRC', { kind: 'aff', side: s, label: 'Paw pads' });
      add(k('Tap'), 'SRC', { kind: 'aff', side: s, label: 'Paw top' });
      for (const m of MUSCLE_IDS) {
        add(k(`MN.${m}`), 'MN', { kind: 'mn', side: s, muscle: m, label: `${m} MN` });
        add(k(`IaIN.${m}`), 'IN', { kind: 'inh', side: s, muscle: m, label: `Ia-IN ${m}` });
        add(k(`R.${m}`), 'IN', { kind: 'inh', side: s, muscle: m, label: `Renshaw ${m}` });
      }
    }
    net.build();

    const c = (a, b, x) => net.connect(a, b, x);
    for (const s of SIDE_IDS) {
      const o = s === 'L' ? 'R' : 'L';
      const k = (id) => `${s}.${id}`;
      // rhythm generator
      c('BS.F', k('RGF'), w.driveF);
      c('BS.E', k('RGE'), w.driveE);
      c(k('RGF'), k('InF'), w.rgToIn);
      c(k('RGE'), k('InE'), w.rgToIn);
      c(k('InF'), k('RGE'), -w.inToRg);
      c(k('InE'), k('RGF'), -w.inToRg);
      // pattern formation
      c(k('RGF'), k('PFF'), w.rgToPF);
      c(k('RGE'), k('PFE'), w.rgToPF);
      c(k('RGF'), k('PFLO'), w.rgToLO);
      c(k('RGF'), k('PFTD'), w.rgToTD);
      c(k('InF'), k('PFE'), -w.inToPF);
      c(k('InE'), k('PFF'), -w.inToPF);
      c(k('InE'), k('PFLO'), -w.inToPF);
      c(k('InE'), k('PFTD'), -w.inToPF);
      c(k('PFLO'), k('InLO'), w.loToIn);
      c(k('InLO'), k('PFTD'), -w.inLoToTD);
      for (const m of EXTENSORS) c(k('InLO'), k(`MN.${m}`), -w.loToExt);
      // left-right alternation: each flexor half-centre inhibits the other
      // side's through a commissural interneuron
      c(k('RGF'), k('CIN'), w.cinIn);
      c(k('CIN'), `${o}.RGF`, -w.cinOut);
      // hip flexor stretch (hip extended at the end of stance) excites RG-F
      // through the hip interneuron
      c(k('II.IP'), k('HipIN'), w.hipIIToHip);
      c(k('Ia.IP'), k('HipIN'), w.hipIaToHip);
      c(k('HipIN'), k('RGF'), w.hipToRGF);
      // load on the leg (paw pressure, and a little from the ankle and knee
      // extensors' tendon organs) holds the leg in stance: it excites RG-E
      // and PF-E and, through In-E, holds off RG-F
      c(k('Skin'), k('LoadIN'), w.skinToLoad);
      for (const m of LOAD_MUSCLES) c(k(`Ib.${m}`), k('LoadIN'), w.ibToLoad);
      c(k('LoadIN'), k('RGE'), w.loadToRGE);
      c(k('LoadIN'), k('InE'), w.loadToInE);
      c(k('LoadIN'), k('PFE'), w.loadToPFE);
      // the half-centres' interneurons hold down the other phase's motor
      // neurons
      for (const m of EXTENSORS) c(k('InF'), k(`MN.${m}`), -w.inFToExt);
      for (const m of SWING_MUSCLES) c(k('InE'), k(`MN.${m}`), -w.inEToFlex);
      // tendon organs excite their own motor neurons during walking (positive
      // force feedback: the more a muscle pulls, the harder it is driven)
      for (const [m, x] of Object.entries(ibTo)) c(k(`Ib.${m}`), k(`MN.${m}`), x * w.ibToMN);
      // a tap on the top of the paw: gated by the phase
      c(k('Tap'), k('GateF'), w.tapToGate);
      c(k('Tap'), k('GateE'), w.tapToGate);
      c(k('PFF'), k('GateF'), w.pfToGate);
      c(k('PFE'), k('GateE'), w.pfToGate);
      for (const m of ['ST', 'SAm', 'IP', 'TA']) c(k('GateF'), k(`MN.${m}`), w.gateFToMN);
      for (const m of ['VA', 'GA', 'SOL']) c(k('GateE'), k(`MN.${m}`), w.gateEToMN);
      // motor level
      for (const m of MUSCLE_IDS) {
        const mn = k(`MN.${m}`);
        const ia = k(`IaIN.${m}`);
        const r = k(`R.${m}`);
        for (const [pf, x] of Object.entries(pfTo[m])) {
          c(k(pf), mn, x);
          c(k(pf), ia, x * w.pfToIaIN);
        }
        c(k(`Ia.${m}`), mn, w.iaToMN);
        c(k(`II.${m}`), mn, EXTENSORS.includes(m) ? w.iiToExt : w.iiToFlex);
        c(k(`Ia.${m}`), ia, w.iaToIaIN);
        for (const a of ANTAGONISTS[m]) {
          c(ia, k(`MN.${a}`), -w.iaINToMN);
          c(ia, k(`IaIN.${a}`), -w.iaINToIaIN);
        }
        c(mn, r, w.mnToR);
        c(r, mn, -w.rToMN);
        c(r, ia, -w.rToIaIN);
      }
    }

    // indices used every step
    this.ix = {};
    for (const s of SIDE_IDS) {
      const k = (id) => net.idx(`${s}.${id}`);
      this.ix[s] = {
        RGF: k('RGF'),
        RGE: k('RGE'),
        PFF: k('PFF'),
        PFE: k('PFE'),
        PFLO: k('PFLO'),
        PFTD: k('PFTD'),
        HipIN: k('HipIN'),
        LoadIN: k('LoadIN'),
        Ia: MUSCLE_IDS.map((m) => k(`Ia.${m}`)),
        II: MUSCLE_IDS.map((m) => k(`II.${m}`)),
        IIIP: k('II.IP'),
        Ib: LOAD_MUSCLES.map((m) => k(`Ib.${m}`)),
        Skin: k('Skin'),
        Tap: k('Tap'),
        MN: MUSCLE_IDS.map((m) => k(`MN.${m}`)),
      };
    }
    this.bsF = net.idx('BS.F');
    this.bsE = net.idx('BS.E');
    this.bsM = net.idx('BS.M');
  }
}
