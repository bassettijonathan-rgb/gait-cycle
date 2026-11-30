// The Validation tab: the model's numbers against what is measured in
// walking cats. Every check runs the model afresh; the page shows the
// results computed when it was built and can run them again.

import {
  speedSeries,
  averageStep,
  onsetBeforeContact,
  swingShare,
  correlation,
  peakForce,
  fictive,
  spinal,
  hipHold,
  ibStimulation,
  stumble,
  splitBelt,
  unloading,
} from './experiments.js';

const pause = () => new Promise((res) => setTimeout(res, 0));

const range = (a) => Math.max(...a) - Math.min(...a);

// groups of checks that share runs of the model
const GROUPS = [
  {
    id: 'speed',
    title: 'Step timing and speed',
    weight: 6,
    async run() {
      const s = speedSeries([0.4, 0.6, 0.8]);
      const w = s[0.6];
      const avg = averageStep(w.sim, w.rec, 0, w.t0);
      return { s, w, avg };
    },
    checks: [
      {
        id: 'cycle-slow',
        name: 'Step cycle at 0.4 m/s',
        target: [0.65, 0.9],
        unit: 's',
        digits: 2,
        source: 'Cats on a treadmill at 0.4 m/s: 0.71–0.83 s per cycle (Prilutsky, Herzog & Allinger 1996).',
        value: (r) => r.s[0.4].cycle,
      },
      {
        id: 'cycle-fast',
        name: 'Step cycle at 0.8 m/s',
        target: [0.5, 0.65],
        unit: 's',
        digits: 2,
        source: 'Same cats at 0.8 m/s: 0.57–0.62 s per cycle (Prilutsky, Herzog & Allinger 1996).',
        value: (r) => r.s[0.8].cycle,
      },
      {
        id: 'stance-shortens',
        name: 'Faster belt: stance gets shorter',
        target: [18, 45],
        unit: '% shorter, 0.4 → 0.8 m/s',
        digits: 0,
        source: 'Hind legs walking with the front paws on a platform: stance 40 % shorter from 0.4 to 1.0 m/s, so about 27 % by 0.8 m/s (Harnie et al. 2022; Halbertsma 1983).',
        value: (r) => (1 - r.s[0.8].stance / r.s[0.4].stance) * 100,
      },
      {
        id: 'swing-steady',
        name: 'Faster belt: swing stays about the same',
        target: [-15, 15],
        unit: '% change, 0.4 → 0.8 m/s',
        digits: 0,
        source: 'Swing duration has no significant speed effect (Harnie et al. 2022; Goslow et al. 1973; Halbertsma 1983).',
        value: (r) => (r.s[0.8].swing / r.s[0.4].swing - 1) * 100,
      },
      {
        id: 'duty',
        name: 'Share of the cycle spent in stance at 0.6 m/s',
        target: [0.55, 0.72],
        unit: '',
        digits: 2,
        source: 'Walking cats: stance about 60–70 % of the cycle (Goslow et al. 1973; Halbertsma 1983).',
        value: (r) => r.w.duty,
      },
      {
        id: 'alternation',
        name: 'Left and right legs alternate',
        target: [0.45, 0.55],
        unit: 'of a cycle apart',
        digits: 2,
        source: 'In a walk the two hind legs lift half a cycle apart (English 1979; Kandel, Principles of Neural Science, ch. 33).',
        value: (r) => r.w.phase,
      },
      {
        id: 'grf',
        name: 'Peak downward force under a hind paw',
        target: [30, 52],
        unit: '% of body weight',
        digits: 0,
        source: 'Cats walking at 0.7 m/s: 41 ± 7 % of body weight per hind paw (Schnabl-Feichter et al. 2018); about 40 % (Corbee et al. 2014).',
        value: (r) => peakForce(r.w.sim, r.w.rec, 0, r.w.t0),
      },
      {
        id: 'knee-swing',
        name: 'Knee bends most in early swing (F)',
        target: [55, 85],
        unit: '° (smallest knee angle)',
        digits: 0,
        source: 'Knee angle falls to about 60–70° in swing (Engberg & Lundberg 1969, Kandel Fig. 33-4; Goslow et al. 1973).',
        value: (r) => r.w.kneeMin,
      },
      {
        id: 'yield',
        name: 'Knee gives way a little as the paw takes weight (E2)',
        target: [4, 20],
        unit: '° of knee flexion',
        digits: 1,
        source: 'Knee and ankle flex by roughly 5–15° just after contact while their extensors fire (Engberg & Lundberg 1969; Goslow et al. 1973).',
        value: (r) => r.w.yield,
      },
      {
        id: 'hip-range',
        name: 'Hip swings through',
        target: [22, 50],
        unit: '° per step',
        digits: 0,
        source: 'Hip (thigh) excursion in walking: about 30–45° (Goslow et al. 1973; Harnie et al. 2022).',
        value: (r) => range(r.avg.angles.hip),
      },
    ],
  },
  {
    id: 'emg',
    title: 'Which muscles fire when',
    weight: 1,
    async run(prev) {
      return prev.speed;
    },
    checks: [
      {
        id: 'extensor-early',
        name: 'Ankle extensors switch on before the paw lands (E1)',
        target: [15, 120],
        unit: 'ms before contact',
        digits: 0,
        source: 'Extensor EMG starts in late swing, tens of milliseconds before contact (Engberg & Lundberg 1969; Kandel Fig. 33-4).',
        value: (r) => 1000 * onsetBeforeContact(r.w.sim, r.w.rec, 0, 'GA', r.w.t0),
      },
      {
        id: 'knee-ext-early',
        name: 'Knee extensors (vasti) switch on before the paw lands',
        target: [5, 120],
        unit: 'ms before contact',
        digits: 0,
        source: 'Vastus EMG begins at the end of E1 (Engberg & Lundberg 1969; Kandel Fig. 33-4).',
        value: (r) => 1000 * onsetBeforeContact(r.w.sim, r.w.rec, 0, 'VA', r.w.t0),
      },
      {
        id: 'ip-swing',
        name: 'Hip flexor (iliopsoas) fires in swing',
        target: [0.7, 1],
        unit: 'of its activity',
        digits: 2,
        source: 'Iliopsoas is a swing-phase muscle (Engberg & Lundberg 1969; Kandel Fig. 33-4).',
        value: (r) => swingShare(r.w.sim, r.w.rec, 0, 'IP', r.w.t0),
      },
      {
        id: 'antagonists',
        name: 'Hip flexor and knee extensor take turns',
        target: [-1, -0.3],
        unit: 'correlation',
        digits: 2,
        source: 'Flexors burst in swing, extensors in stance (Sherrington; Engberg & Lundberg 1969).',
        value: (r) =>
          correlation(
            r.w.rec,
            r.w.t0,
            (i) => r.w.rec.emg(i, 0, 'IP'),
            (i) => r.w.rec.emg(i, 0, 'VA'),
          ),
      },
    ],
  },
  {
    id: 'cpg',
    title: 'The rhythm comes from the cord',
    weight: 3,
    async run() {
      const f = fictive();
      await pause();
      const sp = spinal();
      return { f, sp };
    },
    checks: [
      {
        id: 'fictive',
        name: 'Paralysed with curare, the motor nerves still burst in rhythm',
        target: [0.4, 1.5],
        unit: 's per cycle',
        digits: 2,
        source: 'Fictive locomotion: with no movement at all, flexor and extensor nerves keep alternating (Grillner & Zangger 1979; Brown 1911).',
        value: (r) => (r.f.bursts >= 3 && r.f.move < 3 ? r.f.period : null),
      },
      {
        id: 'fictive-alternate',
        name: 'In fictive locomotion flexor and extensor nerves alternate',
        target: [-1, -0.3],
        unit: 'correlation',
        digits: 2,
        source: 'Grillner & Zangger 1979; McCrea & Rybak 2008.',
        value: (r) => r.f.corr,
      },
      {
        id: 'spinal-stop',
        name: 'Cutting the cord stops the stepping',
        target: [0, 1],
        unit: 'steps in 2.5 s',
        digits: 0,
        source: 'Right after a spinal cut, with no drive from the brainstem, the hind legs stop stepping (Kandel ch. 33; Rossignol 1996).',
        value: (r) => r.sp.swingsCut,
      },
      {
        id: 'spinal-drug',
        name: 'A drug that excites the cord brings the stepping back',
        target: [4, 40],
        unit: 'steps in 3.5 s',
        digits: 0,
        source: 'Spinal cats step on a treadmill after L-DOPA or clonidine, part of their weight supported (Grillner & Zangger 1979; Forssberg & Grillner 1973; Barbeau & Rossignol 1987). Here a fifth of the hind weight is carried from the cut on.',
        value: (r) => r.sp.swingsDrug,
      },
    ],
  },
  {
    id: 'senses',
    title: 'Senses shape the step',
    weight: 6,
    async run() {
      const h = hipHold();
      await pause();
      const ib = ibStimulation();
      await pause();
      const st = stumble();
      await pause();
      const sb = splitBelt();
      await pause();
      const un = unloading();
      return { h, ib, st, sb, un };
    },
    checks: [
      {
        id: 'hip-hold',
        name: 'A hip that cannot extend does not swing',
        target: [2, 100],
        unit: '× normal stance',
        digits: 1,
        source: 'Swing starts only once the hip is extended; holding it back keeps the leg in stance (Grillner & Rossignol 1978; Andersson & Grillner 1983).',
        value: (r) => r.h.stance / r.h.control,
      },
      {
        id: 'hip-release',
        name: 'Let go, the held leg soon swings',
        target: [0, 0.6],
        unit: 's after release',
        digits: 2,
        source: 'Grillner & Rossignol 1978.',
        value: (r) => r.h.toLift,
      },
      {
        id: 'ib-stance',
        name: 'Exciting ankle extensor tendon organs prolongs stance',
        target: [15, 150],
        unit: '% longer stance',
        digits: 0,
        source: 'Group I stimulation of the gastrocnemius nerve in stance lengthens the extensor burst and delays swing (Whelan, Hiebert & Pearson 1995; Duysens & Pearson 1980).',
        value: (r) => (r.ib.stim / r.ib.control - 1) * 100,
      },
      {
        id: 'stumble-swing',
        name: 'A tap on the paw in swing lifts the leg higher',
        target: [4, 40],
        unit: '° more knee flexion',
        digits: 1,
        source: 'Stumbling corrective reaction: in swing, a touch on the top of the paw flexes knee and hip over the obstacle (Forssberg 1979).',
        value: (r) => r.st.deeper,
      },
      {
        id: 'stumble-stance',
        name: 'The same tap in stance excites the extensors instead',
        target: [5, 300],
        unit: '% more extensor EMG',
        digits: 0,
        source: 'Reflex reversal: in stance the same stimulus excites extensors (Forssberg, Grillner & Rossignol 1975; Forssberg 1979).',
        value: (r) => r.st.extRise,
      },
      {
        id: 'split-cycle',
        name: 'On split belts both legs keep one rhythm',
        target: [0.95, 1.05],
        unit: 'ratio of cycle times',
        digits: 3,
        source: 'Left and right hind legs keep the same cycle on belts at different speeds (Forssberg et al. 1980; Frigon et al. 2013).',
        value: (r) => r.sb.cycleL / r.sb.cycleR,
      },
      {
        id: 'split-stance',
        name: 'The leg on the slow belt spends longer in stance',
        target: [0.03, 0.5],
        unit: 's longer',
        digits: 2,
        source: 'Forssberg et al. 1980; Frigon et al. 2013.',
        value: (r) => r.sb.stanceL - r.sb.stanceR,
      },
      {
        id: 'unload',
        name: 'Carrying half the weight in a harness weakens the ankle extensors',
        target: [15, 70],
        unit: '% less EMG in early stance',
        digits: 0,
        source: 'Load feedback supplies a large part of ankle extensor activity in stance (Hiebert & Pearson 1999; Donelan & Pearson 2004). Measured as gastrocnemius and soleus EMG in the first 150 ms after the paw lands.',
        value: (r) => r.un.drop,
      },
    ],
  },
];

export function checkList() {
  const out = [];
  for (const g of GROUPS) for (const c of g.checks) out.push({ group: g.id, groupTitle: g.title, id: c.id, name: c.name, target: c.target, unit: c.unit, source: c.source });
  return out;
}

function judge(c, v) {
  if (v === null || v === undefined || Number.isNaN(v)) return false;
  return v >= c.target[0] - 1e-9 && v <= c.target[1] + 1e-9;
}

// run all checks (or those of the groups in `only`); onProgress gets
// {overall 0..1, group}; `keep`, if given, receives each group's raw runs
export async function runValidation(onProgress, only = null, cancelled = null, keep = null) {
  const t0 = Date.now();
  // the EMG group reads the walking runs of the speed group
  let groups = GROUPS.filter((g) => !only || only.includes(g.id));
  if (groups.some((g) => g.id === 'emg') && !groups.some((g) => g.id === 'speed')) groups = [GROUPS[0], ...groups];
  const total = groups.reduce((s, g) => s + g.weight, 0);
  let done = 0;
  const checks = [];
  const results = {};
  for (const g of groups) {
    if (cancelled?.()) break;
    onProgress?.({ overall: done / total, group: g.title });
    await pause();
    const gt = Date.now();
    const res = await g.run(results);
    results[g.id] = res;
    if (keep) keep[g.id] = res;
    if (!only || only.includes(g.id)) {
      for (const c of g.checks) {
        let v = null;
        try {
          v = c.value(res);
        } catch {
          v = null;
        }
        if (typeof v === 'number' && !Number.isFinite(v)) v = null;
        checks.push({
          group: g.id,
          groupTitle: g.title,
          id: c.id,
          name: c.name,
          target: c.target,
          unit: c.unit,
          source: c.source,
          digits: c.digits ?? 1,
          value: v,
          pass: judge(c, v),
          seconds: (Date.now() - gt) / 1000,
        });
      }
    }
    done += g.weight;
    onProgress?.({ overall: done / total, group: g.title });
  }
  const passed = checks.filter((c) => c.pass).length;
  return { passed, total: checks.length, checks, seconds: (Date.now() - t0) / 1000 };
}
