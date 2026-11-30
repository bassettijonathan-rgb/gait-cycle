// The whole animal: spinal network -> motor units -> muscles -> bones and
// paws on the belt -> sense organs -> spinal network.
//
// The nervous system runs in steps of 0.5 ms, the body in steps of 0.1 ms
// (five body steps per neural step, muscle activations held in between).

import { Mechanics, DT } from './mechanics.js';
import { Spinal, MUSCLE_IDS, LOAD_MUSCLES, W } from './spinal.js';
import { MotorPool } from './units.js';
import { Rng } from './rng.js';
import { iaRate, iiRate, ibRate, toInput, iiInput, ibInput, SKIN_SCALE } from './senses.js';
import { MUSCLES } from './anatomy.js';

export const NDT = 5e-4; // s
export const SUB = Math.round(NDT / DT);
const NM = MUSCLES.length;
export const SIDE_NAMES = ['L', 'R'];
// a motor neuron population's output tops out near 0.8 (synaptic excitation
// cannot pull it past -10 mV): that is all units firing at full rate
const MN_GAIN = 1 / 0.8;

// brainstem drive to the flexor half-centres for a walking speed (m/s)
export function driveForSpeed(v, w = W) {
  return w.drive0 + w.driveSlope * v;
}

// the nerve to gastrocnemius and soleus (Lab stimulation)
const STIM_IB = ['GA', 'SOL'].map((id) => LOAD_MUSCLES.indexOf(id));
const STIM_IA = ['GA', 'SOL'].map((id) => MUSCLES.findIndex((m) => m.id === id));

const LOAD_ON = 1.5; // N, paw counts as on the ground (filtered load)
const LOAD_OFF = 0.4;
const LOAD_TAU = 0.006; // s
// a paw that loses its load counts as lifted once its lowest pad is this
// high (m); a paw dragged or bouncing on the belt makes no step
const LIFT_MIN = 0.002;
// swing turns from F to E1 once the knee has opened this much from its most
// flexed angle
const E1_KNEE = 2 * (Math.PI / 180);

export class Sim {
  constructor(opts = {}) {
    this.seed = opts.seed ?? 1;
    this.rng = new Rng(this.seed);
    this.mech = new Mechanics();
    this.spinal = new Spinal(opts.weights);
    this.net = this.spinal.net;
    this.pools = this.mech.muscles.map((m, i) => new MotorPool(m.def, this.rng.fork(`pool${i}`), NDT));
    this.speed = opts.speed ?? 0.7; // belt speed asked for (m/s)
    this.split = opts.split ?? null; // [left, right] speeds, or null
    this.beltRamp = opts.beltRamp ?? 1.0; // m/s per s
    this.drive = opts.drive ?? null; // override of the brainstem drive
    this.driveE = opts.driveE ?? 1; // BS.E activity
    this.spinalized = false;
    // Lab: a drug that excites the locomotor network of a spinal cat (as
    // L-DOPA or clonidine do), 0..1 of the normal drive at 0.6 m/s
    this.drug = 0;
    this.t = 0;
    this.nstep = 0;
    // senses, per muscle (L then R)
    this.ia = new Float64Array(2 * NM);
    this.ii = new Float64Array(2 * NM);
    this.ib = new Float64Array(2 * NM);
    this.gamma = new Float64Array(2 * NM);
    this.skin = [0, 0];
    this.tap = [0, 0]; // Tap source activity (top of the paw)
    this.tapLeft = [0, 0]; // s of tap still to come
    this.ibLeft = [0, 0]; // s of group I stimulation still to come
    this.ibStim = 2; // its strength: extra input on the ankle extensors' Ia and Ib fibres
    this.deafferent = false;
    // phase of each leg: 0 F, 1 E1 (swing), 2 E2, 3 E3 (stance)
    this.phase = [2, 0];
    // step events per side
    this.loadF = [0, 0]; // filtered paw load per side
    this.state = SIDE_NAMES.map(() => ({ stance: true, unloaded: null, xUnloaded: 0, tTD: 0, tLO: -1, kneeMin: Infinity, tKneeMin: 0, yieldMin: Infinity, tYield: 0, yieldDone: false, clear: 0, ankleMax: 0, xTD: 0, kneeTD: 0, kneeMinSwing: 0 }));
    this.steps = []; // {side, tLO, tE1, tTD, tE3, tEnd}
    this.onStep = null;
    // start mid-stride: left paw just landed in front, right paw about to
    // lift behind; the right flexor half-centre is starting its burst
    const D = Math.PI / 180;
    this.mech.stand(opts.hips ?? [82 * D, 118 * D]);
    for (const m of this.mech.muscles) {
      m.geometry(this.mech.body);
      m.settle();
    }
    if (opts.prime !== false) this.prime(opts.swingSide ?? 1);
  }

  // put the rhythm generators in a phase: `side` starts its flexor burst
  prime(side) {
    const { net } = this;
    for (let s = 0; s < 2; s++) {
      const ix = this.spinal.ix[SIDE_NAMES[s]];
      const swing = s === side;
      net.V[ix.RGF] = swing ? -20 : -62;
      net.h[ix.RGF] = swing ? 0.7 : 0.6;
      net.V[ix.RGE] = swing ? -62 : -25;
      net.h[ix.RGE] = swing ? 0.35 : 0.5;
    }
  }

  // speed that sets the brainstem drive: the mean of the two belts, as they
  // ramp up or down
  driveSpeed() {
    return (this.mech.belt[0] + this.mech.belt[1]) / 2;
  }

  beltTarget(side) {
    if (this.split) return this.split[side];
    return this.speed;
  }

  // one neural step (0.5 ms)
  step() {
    const { mech, net, spinal, pools } = this;
    const muscles = mech.muscles;
    // --- senses -> sources
    for (let side = 0; side < 2; side++) {
      const ix = spinal.ix[SIDE_NAMES[side]];
      for (let j = 0; j < NM; j++) {
        const k = side * NM + j;
        const m = muscles[k];
        const dmm = (m.lm - m.lmRef) * 1000;
        const vmm = m.vm * 1000;
        const g = net.f[ix.MN[j]];
        this.gamma[k] = g;
        this.ia[k] = iaRate(dmm, vmm, g);
        this.ii[k] = iiRate(dmm, g);
        this.ib[k] = ibRate(m.force, m.F0, m.passive);
        net.set(ix.Ia[j], this.deafferent ? 0 : toInput(this.ia[k]));
        net.set(ix.II[j], this.deafferent ? 0 : iiInput(this.ii[k]));
      }
      LOAD_MUSCLES.forEach((id, n) => {
        const k = side * NM + MUSCLES.findIndex((m) => m.id === id);
        net.set(ix.Ib[n], this.deafferent ? 0 : ibInput(this.ib[k]));
      });
      // electrical stimulation of the ankle extensors' nerve at group I
      // strength: Ia and Ib fibres of gastrocnemius and soleus fire
      if (this.ibLeft[side] > 0) {
        this.ibLeft[side] -= NDT;
        for (const n of STIM_IB) net.f[ix.Ib[n]] += this.ibStim;
        for (const j of STIM_IA) net.f[ix.Ia[j]] += this.ibStim;
      }
      const load = mech.load(SIDE_NAMES[side]);
      this.skin[side] = load / SKIN_SCALE;
      net.set(ix.Skin, this.deafferent ? 0 : this.skin[side]);
      if (this.tapLeft[side] > 0) {
        this.tapLeft[side] -= NDT;
        this.tap[side] = 1;
      } else this.tap[side] = 0;
      net.set(ix.Tap, this.tap[side]);
      if (this.spinalized && this.drug > 0) {
        net.ext[ix.RGF] += this.drug * driveForSpeed(0.6, spinal.w);
        net.ext[ix.RGE] += this.drug * spinal.w.driveE;
      }
    }
    // the brainstem drive follows the speed the belts are actually running at
    const dF = this.drive ?? driveForSpeed(this.driveSpeed(), spinal.w);
    net.set(spinal.bsF, this.spinalized ? 0 : dF / spinal.w.driveF);
    net.set(spinal.bsE, this.spinalized ? 0 : this.driveE);
    // monoamines from the brainstem (or the drug, after a spinal cut) set the
    // gain of the relays that carry the senses to the rhythm generator
    // (Jankowska et al. 1967): with none, the senses cannot reach it
    const M = this.spinalized ? this.drug : 1;
    net.set(spinal.bsM, M);
    for (const S of SIDE_NAMES) {
      net.gain[spinal.ix[S].HipIN] = M;
      net.gain[spinal.ix[S].LoadIN] = M;
    }
    // --- network
    net.step(NDT * 1000);
    // --- motor units -> activation
    for (let side = 0; side < 2; side++) {
      const ix = spinal.ix[SIDE_NAMES[side]];
      for (let j = 0; j < NM; j++) {
        const k = side * NM + j;
        muscles[k].act = pools[k].step(this.t, Math.min(1, net.f[ix.MN[j]] * MN_GAIN));
      }
    }
    // --- belts
    for (let side = 0; side < 2; side++) {
      const target = this.beltTarget(side);
      const b = mech.belt[side];
      const dv = this.beltRamp * NDT;
      mech.belt[side] = b < target ? Math.min(target, b + dv) : Math.max(target, b - dv);
    }
    // --- body
    for (let n = 0; n < SUB; n++) mech.step(DT);
    this.t += NDT;
    this.nstep++;
    this.events();
  }

  // detect lift-off, touchdown and the phase boundaries F/E1 and E2/E3
  events() {
    const t = this.t;
    const mech = this.mech;
    const b = mech.body;
    for (let side = 0; side < 2; side++) {
      const S = SIDE_NAMES[side];
      const st = this.state[side];
      this.loadF[side] += (mech.load(S) - this.loadF[side]) * (NDT / LOAD_TAU);
      const load = this.loadF[side];
      const knee = mech.joint(S, 'knee').angle;
      // paw: the main pad's position relative to the hip, and how high the
      // lowest pad is
      const pad = mech.pads[side * 3];
      const px = b.pointX(pad.k, pad.s, pad.h) - b.jx[1];
      let low = Infinity;
      for (let n = 0; n < 3; n++) {
        const p = mech.pads[side * 3 + n];
        const y = b.pointY(p.k, p.s, p.h);
        if (y < low) low = y;
      }
      if (st.stance) {
        this.phase[side] = st.yieldDone ? 3 : 2;
        if (!st.yieldDone) {
          if (knee < st.yieldMin) {
            st.yieldMin = knee;
            st.tYield = t;
          } else if (knee > st.yieldMin + 0.02 || t - st.tTD > 0.25) st.yieldDone = true;
        }
        const ankle = mech.joint(S, 'ankle').angle;
        if (ankle > st.ankleMax) st.ankleMax = ankle;
        // lift-off: the load goes (its time), then the paw rises
        if (st.unloaded === null && load < LOAD_OFF) {
          st.unloaded = t;
          st.xUnloaded = px;
        } else if (st.unloaded !== null && load > LOAD_ON) st.unloaded = null;
        if (st.unloaded !== null && low > LIFT_MIN) {
          const tOff = st.unloaded;
          st.unloaded = null;
          st.stance = false;
          if (st.tLO >= 0 && st.tE1 !== undefined) {
            const rec = {
              side: S,
              tLO: st.tLO,
              tE1: st.tE1,
              tTD: st.tTD,
              tE3: st.tYield,
              tEnd: tOff,
              clear: st.clear,
              kneeMin: st.kneeMinSwing,
              xTD: st.xTD,
              xLO: st.xUnloaded,
              ankleMax: st.ankleMax,
              yield: st.kneeTD - st.yieldMin,
            };
            this.steps.push(rec);
            if (this.steps.length > 400) this.steps.shift();
            if (this.onStep) this.onStep(rec);
          }
          st.tLO = tOff;
          st.kneeMin = knee;
          st.tKneeMin = t;
          st.tE1 = undefined;
          st.e1 = false;
          st.clear = 0;
          this.phase[side] = 0;
        }
      } else {
        if (knee < st.kneeMin) {
          st.kneeMin = knee;
          st.tKneeMin = t;
        } else if (knee > st.kneeMin + E1_KNEE) st.e1 = true;
        this.phase[side] = st.e1 ? 1 : 0;
        if (low > st.clear) st.clear = low;
        if (load > LOAD_ON) {
          st.stance = true;
          st.tTD = t;
          st.tE1 = st.tKneeMin;
          st.kneeMinSwing = st.kneeMin;
          st.kneeTD = knee;
          st.xTD = px;
          st.yieldMin = knee;
          st.tYield = t;
          st.yieldDone = false;
          st.ankleMax = 0;
          this.phase[side] = 2;
        }
      }
    }
  }

  // Lab: a short tap on the top of a paw (as an obstacle hitting it)
  tapPaw(side, seconds = 0.03) {
    this.tapLeft[side] = seconds;
  }

  // Lab: a train of shocks to the ankle extensors' nerve (group I)
  stimulateIb(side, seconds = 0.2) {
    this.ibLeft[side] = seconds;
  }

  // Lab: curare (every neuromuscular junction blocked) or one muscle's
  // nerve blocked; side 'L', 'R' or both
  paralyse(muscleId, on = true, sides = SIDE_NAMES) {
    for (const S of sides) {
      const base = S === 'R' ? NM : 0;
      MUSCLES.forEach((m, j) => {
        if (muscleId === '*' || m.id === muscleId) this.pools[base + j].blocked = on;
      });
    }
  }

  // Lab: hold a hip at an angle (rad), or let it go (null)
  holdHip(side, angle) {
    this.mech.joint(SIDE_NAMES[side], 'hip').lock = angle;
  }

  run(seconds) {
    const n = Math.round(seconds / NDT);
    for (let i = 0; i < n; i++) this.step();
  }
}

export { MUSCLE_IDS };
