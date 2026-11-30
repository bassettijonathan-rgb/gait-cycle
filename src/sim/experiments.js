// Experiments on the model: walking at a speed, and the classic tests of
// how the spinal cord makes and shapes the step. The Validation checks and
// the Lab's measurements both use these.

import { Sim, NDT, driveForSpeed } from './sim.js';
import { Recorder, NM, MUSCLE_INDEX } from './record.js';
import { BODY_MASS, GRAVITY } from './anatomy.js';

export const DEFAULT_SEED = 1;
let seed = DEFAULT_SEED;
// the tools/seeds.mjs script reruns every check with other seeds
export function useSeed(s) {
  seed = s;
}

// tools can try other network weights (as the tuner does)
let weights;
export function useWeights(w) {
  weights = w;
}

export function makeSim(opts = {}) {
  return new Sim({ seed, ...(weights ? { weights } : {}), ...opts });
}

// advance a model by `seconds`, recording every step; `each(sim)` runs after
// every step
export function run(sim, seconds, rec = null, each = null) {
  const n = Math.round(seconds / NDT);
  for (let i = 0; i < n; i++) {
    sim.step();
    if (rec) rec.sample();
    if (each) each(sim);
  }
}

const mean = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);

// completed steps of one side (0 left, 1 right) that began after t0
export function stepsOf(sim, side, t0 = 0, t1 = Infinity) {
  const S = side === 0 ? 'L' : 'R';
  return sim.steps.filter((s) => s.side === S && s.tLO >= t0 && s.tEnd <= t1);
}

// step timing of both legs after t0
export function timing(sim, t0, t1 = Infinity) {
  const L = stepsOf(sim, 0, t0, t1);
  const R = stepsOf(sim, 1, t0, t1);
  const all = [...L, ...R];
  const cyc = (a) => a.map((s) => s.tEnd - s.tLO);
  const out = {
    n: all.length,
    cycle: mean(cyc(all)),
    swing: mean(all.map((s) => s.tTD - s.tLO)),
    stance: mean(all.map((s) => s.tEnd - s.tTD)),
    cycleL: mean(cyc(L)),
    cycleR: mean(cyc(R)),
    stanceL: mean(L.map((s) => s.tEnd - s.tTD)),
    stanceR: mean(R.map((s) => s.tEnd - s.tTD)),
    swingL: mean(L.map((s) => s.tTD - s.tLO)),
    swingR: mean(R.map((s) => s.tTD - s.tLO)),
    kneeMin: mean(all.map((s) => s.kneeMin)) * (180 / Math.PI),
    yield: mean(all.map((s) => s.yield)) * (180 / Math.PI),
    clear: Math.min(...all.map((s) => s.clear)),
  };
  out.duty = out.stance / out.cycle;
  // when the right leg lifts, as a fraction of the left leg's cycle
  const ph = [];
  for (const r of R) {
    const prev = L.filter((s) => s.tLO <= r.tLO).pop();
    if (prev && r.tLO < prev.tEnd) ph.push((r.tLO - prev.tLO) / (prev.tEnd - prev.tLO));
  }
  out.phase = mean(ph);
  return out;
}

// walk on the treadmill and record everything
export function walk({ speed = 0.6, T = 8, split = null, bws = 0, rec = true, each = null } = {}) {
  const sim = makeSim({ speed, split });
  sim.mech.bws = bws;
  const r = rec ? new Recorder(sim, T) : null;
  run(sim, T, r, each);
  return { sim, rec: r };
}

// a muscle's EMG averaged over a time window (ignoring samples before i0)
function emgMean(rec, side, muscle, t0, t1) {
  const a = rec.at(t0);
  const b = rec.at(t1);
  let s = 0;
  for (let i = a; i < b; i++) s += rec.emg(i, side, muscle);
  return b > a ? s / (b - a) : 0;
}

// average step of one leg, from lift-off to lift-off in `bins` equal parts:
// joint angles and EMG, and where the phases start (as fractions)
export function averageStep(sim, rec, side, t0, bins = 100) {
  const steps = stepsOf(sim, side, t0).filter((s) => s.tEnd <= rec.t[rec.n - 1]);
  const ang = Array.from({ length: 4 }, () => new Float64Array(bins));
  const emg = Array.from({ length: NM }, () => new Float64Array(bins));
  const joints = ['hip', 'knee', 'ankle', 'mtp'];
  const fr = { e1: [], td: [], e3: [] };
  for (const s of steps) {
    const T = s.tEnd - s.tLO;
    fr.e1.push((s.tE1 - s.tLO) / T);
    fr.td.push((s.tTD - s.tLO) / T);
    fr.e3.push((s.tE3 - s.tLO) / T);
    for (let b = 0; b < bins; b++) {
      const i = rec.at(s.tLO + ((b + 0.5) / bins) * T);
      joints.forEach((j, k) => {
        ang[k][b] += rec.angle(i, side, j) / steps.length;
      });
      for (let m = 0; m < NM; m++) emg[m][b] += rec.env[i * 2 * NM + side * NM + m] / steps.length;
    }
  }
  return {
    n: steps.length,
    cycle: mean(steps.map((s) => s.tEnd - s.tLO)),
    angles: Object.fromEntries(joints.map((j, k) => [j, Array.from(ang[k])])),
    emg: Object.fromEntries(Object.keys(MUSCLE_INDEX).map((m) => [m, Array.from(emg[MUSCLE_INDEX[m]])])),
    phases: { e1: mean(fr.e1), td: mean(fr.td), e3: mean(fr.e3) },
  };
}

// how long before touchdown a muscle's EMG rises (s), averaged over steps:
// the first crossing of 20 % of the way from its lowest level in swing to
// its peak in stance
export function onsetBeforeContact(sim, rec, side, muscle, t0) {
  const out = [];
  for (const s of stepsOf(sim, side, t0)) {
    const a = rec.at(s.tLO);
    const td = rec.at(s.tTD);
    const end = rec.at(s.tEnd);
    let lo = Infinity;
    let iLo = a;
    for (let i = a; i < td; i++) {
      const v = rec.emg(i, side, muscle);
      if (v < lo) {
        lo = v;
        iLo = i;
      }
    }
    let hi = 0;
    for (let i = td; i < end; i++) hi = Math.max(hi, rec.emg(i, side, muscle));
    const th = lo + 0.2 * (hi - lo);
    for (let i = iLo; i < end; i++) {
      if (rec.emg(i, side, muscle) > th) {
        out.push(s.tTD - rec.t[i]);
        break;
      }
    }
  }
  return mean(out);
}

// share of a muscle's EMG that falls in swing
export function swingShare(sim, rec, side, muscle, t0) {
  let sw = 0;
  let all = 0;
  for (const s of stepsOf(sim, side, t0)) {
    sw += emgMean(rec, side, muscle, s.tLO, s.tTD) * (s.tTD - s.tLO);
    all += emgMean(rec, side, muscle, s.tLO, s.tEnd) * (s.tEnd - s.tLO);
  }
  return all > 0 ? sw / all : NaN;
}

// correlation of two signals over the record after t0
export function correlation(rec, t0, fa, fb) {
  const i0 = rec.at(t0);
  const xs = [];
  const ys = [];
  for (let i = i0; i < rec.n; i += 4) {
    xs.push(fa(i));
    ys.push(fb(i));
  }
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let k = 0; k < xs.length; k++) {
    sxy += (xs[k] - mx) * (ys[k] - my);
    sxx += (xs[k] - mx) ** 2;
    syy += (ys[k] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}

// peak vertical force under one hind paw per stance, in % of body weight
export function peakForce(sim, rec, side, t0) {
  const peaks = stepsOf(sim, side, t0).map((s) => {
    let p = 0;
    for (let i = rec.at(s.tTD); i < rec.at(s.tEnd); i++) p = Math.max(p, rec.load[i * 2 + side]);
    return p;
  });
  return (100 * mean(peaks)) / (BODY_MASS * GRAVITY);
}

// ---------------------------------------------------------------- the tests

// walking at several belt speeds
export function speedSeries(speeds = [0.4, 0.6, 0.8], T = 9) {
  const out = {};
  for (const v of speeds) {
    const { sim, rec } = walk({ speed: v, T });
    const t0 = 3;
    out[v] = { ...timing(sim, t0), sim, rec, t0 };
  }
  return out;
}

// curare: the muscles cannot contract, the cat hangs in a frame, and the
// brainstem drive is kept as for walking at 0.6 m/s. The motor nerves are
// recorded (fictive locomotion).
export function fictive({ T = 7, speed = 0.6 } = {}) {
  const sim = makeSim({ speed: 0 });
  sim.paralyse('*', true);
  sim.drive = driveForSpeed(speed, sim.spinal.w);
  sim.mech.hipHold = { y0: 0.31, k: 3000, c: 60 };
  const rec = new Recorder(sim, T);
  run(sim, T, rec);
  const t0 = 2;
  // bursts of the left hip flexor and knee extensor motor neurons: rises
  // through 60 % of the trace's range, then falls below 40 % (an
  // unmodulated trace has none)
  const bursts = (muscle) => {
    const on = [];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = rec.at(t0); i < rec.n; i++) {
      const v = rec.motor(i, 0, muscle);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!(hi - lo > 0.1)) return on;
    const up = lo + 0.6 * (hi - lo);
    const down = lo + 0.4 * (hi - lo);
    let active = false;
    for (let i = rec.at(t0); i < rec.n; i++) {
      const v = rec.motor(i, 0, muscle);
      if (!active && v > up) {
        active = true;
        on.push(rec.t[i]);
      } else if (active && v < down) active = false;
    }
    return on;
  };
  const ip = bursts('IP');
  const va = bursts('VA');
  const periods = ip.slice(1).map((t, k) => t - ip[k]);
  const corr = correlation(
    rec,
    t0,
    (i) => rec.motor(i, 0, 'IP'),
    (i) => rec.motor(i, 0, 'VA'),
  );
  const ankle = correlation(
    rec,
    t0,
    (i) => rec.motor(i, 0, 'TA'),
    (i) => rec.motor(i, 0, 'GA') + rec.motor(i, 0, 'SOL'),
  );
  // how still the legs are
  let move = 0;
  for (let i = rec.at(t0); i < rec.n; i++) move = Math.max(move, Math.abs(rec.angle(i, 0, 'knee') - rec.angle(rec.at(t0), 0, 'knee')));
  return { sim, rec, period: mean(periods), bursts: ip.length, vaBursts: va.length, corr, ankle, move };
}

// spinal transection: no brainstem drive. Then a drug that excites the
// network (as clonidine or L-DOPA do). As in the treadmill experiments on
// spinal cats, part of the hind weight is carried from the cut on (the
// experimenter holds the tail or a harness).
export const SPINAL_SUPPORT = 0.2;
export function spinal({ before = 2.5, cut = 3.5, drug = 1, after = 5, make = makeSim } = {}) {
  const sim = make({ speed: 0.6 });
  const rec = new Recorder(sim, before + cut + after);
  run(sim, before, rec);
  sim.spinalized = true;
  sim.mech.bws = SPINAL_SUPPORT;
  run(sim, cut, rec);
  const tCut = before;
  const swingsCut = stepsOf(sim, 0, tCut + 1).length + stepsOf(sim, 1, tCut + 1).length;
  sim.drug = drug;
  run(sim, after, rec);
  const tDrug = before + cut;
  const t = timing(sim, tDrug + 1.5);
  return { sim, rec, swingsCut, swingsDrug: t.n, drugTiming: t, tCut, tDrug };
}

// hold the left hip still for a while just after the paw lands: does the leg
// lift while its hip cannot extend? (Andersson & Grillner 1983)
export function hipHold({ angle = 96, hold = 2, speed = 0.6 } = {}) {
  const sim = makeSim({ speed });
  const rec = new Recorder(sim, 3 + hold + 3);
  run(sim, 3, rec);
  // wait for the left paw to land
  while (!(sim.state[0].stance && sim.t - sim.state[0].tTD > 0.03 && sim.t - sim.state[0].tTD < 0.05)) {
    sim.step();
    rec.sample();
  }
  const tHold = sim.t;
  const tTD = sim.state[0].tTD;
  sim.holdHip(0, (angle * Math.PI) / 180);
  run(sim, hold, rec);
  const liftedDuringHold = stepsOf(sim, 0, tHold - 0.01).length > 0 || !sim.state[0].stance;
  sim.holdHip(0, null);
  const tRelease = sim.t;
  let tLift = null;
  run(sim, 3, rec, (s) => {
    if (tLift === null && !s.state[0].stance) tLift = s.t;
  });
  const control = timing(sim, 1.5, tTD);
  return { sim, rec, liftedDuringHold, stance: (tLift ?? sim.t) - tTD, control: control.stanceL, toLift: tLift === null ? null : tLift - tRelease, tHold, tRelease };
}

// stimulate the ankle extensors' group I fibres in the middle of every other
// left stance (Whelan, Hiebert & Pearson 1995)
export function ibStimulation({ speed = 0.6, T = 10, train = 0.35, make = makeSim } = {}) {
  const sim = make({ speed });
  const rec = new Recorder(sim, T);
  const stimulated = [];
  let lastTD = -1;
  let count = 0;
  run(sim, T, rec, (s) => {
    const st = s.state[0];
    if (s.t > 3 && st.stance && st.tTD !== lastTD && s.t - st.tTD > 0.1) {
      lastTD = st.tTD;
      count++;
      if (count % 2 === 0) {
        s.stimulateIb(0, train);
        stimulated.push(st.tTD);
      }
    }
  });
  const steps = stepsOf(sim, 0, 3);
  const isStim = (s) => stimulated.some((t) => Math.abs(t - s.tTD) < 1e-6);
  const stim = steps.filter(isStim).map((s) => s.tEnd - s.tTD);
  const ctrl = steps.filter((s) => !isStim(s) && s.tTD > 3).map((s) => s.tEnd - s.tTD);
  return { sim, rec, stim: mean(stim), control: mean(ctrl), n: stim.length };
}

// tap the top of the left paw in mid swing and in mid stance (Forssberg 1979)
export function stumble({ speed = 0.6, T = 11 } = {}) {
  const sim = makeSim({ speed });
  const rec = new Recorder(sim, T);
  const swingTaps = [];
  const stanceTaps = [];
  let lastLO = -1;
  let lastTD = -1;
  let k = 0;
  let j = 0;
  run(sim, T, rec, (s) => {
    const st = s.state[0];
    if (s.t < 3) return;
    if (!st.stance && st.tLO !== lastLO && s.t - st.tLO > 0.06) {
      lastLO = st.tLO;
      if (k++ % 3 === 1) {
        s.tapPaw(0);
        swingTaps.push({ tLO: st.tLO, t: s.t });
      }
    }
    if (st.stance && st.tTD !== lastTD && s.t - st.tTD > 0.12) {
      lastTD = st.tTD;
      if (j++ % 3 === 1) {
        s.tapPaw(0);
        stanceTaps.push({ tTD: st.tTD, t: s.t });
      }
    }
  });
  const steps = stepsOf(sim, 0, 3);
  const DEG = 180 / Math.PI;
  const tappedSwing = steps.filter((s) => swingTaps.some((x) => Math.abs(x.tLO - s.tLO) < 1e-6));
  const plainSwing = steps.filter((s) => !swingTaps.some((x) => Math.abs(x.tLO - s.tLO) < 1e-6));
  const kneeTap = mean(tappedSwing.map((s) => s.kneeMin * DEG));
  const kneeCtrl = mean(plainSwing.map((s) => s.kneeMin * DEG));
  // extensor EMG in the 120 ms after a stance tap, against the same part of
  // untapped stances
  const ext = (t0) => emgMean(rec, 0, 'VA', t0, t0 + 0.12) + emgMean(rec, 0, 'GA', t0, t0 + 0.12) + emgMean(rec, 0, 'SOL', t0, t0 + 0.12);
  const tapped = stanceTaps.map((x) => ext(x.t));
  const plain = steps.filter((s) => !stanceTaps.some((x) => Math.abs(x.tTD - s.tTD) < 1e-6)).map((s) => ext(s.tTD + 0.12));
  // did a stance tap lift the paw early?
  const stanceTapped = steps.filter((s) => stanceTaps.some((x) => Math.abs(x.tTD - s.tTD) < 1e-6)).map((s) => s.tEnd - s.tTD);
  return {
    sim,
    rec,
    kneeTap,
    kneeCtrl,
    deeper: kneeCtrl - kneeTap,
    extRise: (mean(tapped) / mean(plain) - 1) * 100,
    stanceTapped: mean(stanceTapped),
    stanceCtrl: timing(sim, 3).stanceL,
  };
}

// split belt: left belt slow, right belt fast (Forssberg et al. 1980)
export function splitBelt({ slow = 0.4, fast = 0.8, T = 12, make = makeSim } = {}) {
  const sim = make({ speed: (slow + fast) / 2, split: [slow, fast] });
  const rec = new Recorder(sim, T);
  run(sim, T, rec);
  const t = timing(sim, Math.min(5, T / 2));
  return { sim, rec, ...t };
}

// carry part of the weight in a harness: how much ankle extensor EMG is
// left in stance (Hiebert & Pearson 1999; Donelan & Pearson 2004)
export function unloading({ speed = 0.6, T = 8, bws = 0.5 } = {}) {
  const res = {};
  for (const [name, b] of [
    ['full', 0],
    ['light', bws],
  ]) {
    const { sim, rec } = walk({ speed, T, bws: b });
    // early stance, the first 150 ms after the paw lands (Hiebert & Pearson
    // 1999 compared the bursts there): the mean over the whole stance would
    // also change with the stance's length
    const steps = stepsOf(sim, 0, 3);
    const e = steps.map((s) => {
      const t1 = Math.min(s.tEnd, s.tTD + 0.15);
      return emgMean(rec, 0, 'GA', s.tTD, t1) + emgMean(rec, 0, 'SOL', s.tTD, t1);
    });
    res[name] = { emg: mean(e), timing: timing(sim, 3) };
  }
  return { ...res, drop: (1 - res.light.emg / res.full.emg) * 100 };
}
