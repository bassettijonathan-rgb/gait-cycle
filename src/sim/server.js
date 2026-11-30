// The simulation behind a message interface, so the page can run it in a
// Web Worker or, if the browser refuses one, on the page itself. The page
// asks it to advance by some milliseconds of simulated time; it answers with
// a frame: the pose of the body, every muscle's path and activation, the
// paws' forces, every neuron population's activity, and the traces sampled
// at every neural step since the last frame (EMG, joint angles, phases).
//
// Messages from the page:
//   {type:'init', settings}      build the model
//   {type:'set', settings}       change the Lab settings (partial)
//   {type:'advance', ms}         run this long, then send a frame
//   {type:'tap', side}           tap the top of a paw
//   {type:'stim', side}          shock the ankle extensors' nerve (group I)
//   {type:'reset', settings?}    start again from standing

import { Sim, NDT, driveForSpeed } from './sim.js';
import { MUSCLES, JOINTS, LEG_SEGMENTS, TRUNK, CONTACTS, HIND_WEIGHT } from './anatomy.js';

export const DEFAULTS = {
  seed: 1,
  speed: 0.6, // m/s
  split: false, // separate belt speeds
  splitL: 0.4,
  splitR: 0.8,
  bws: 0, // share of the hind weight carried by a harness
  curare: false, // all muscles paralysed (fictive locomotion)
  block: 'none', // a muscle group of the left leg paralysed
  deafferent: false, // dorsal roots cut (no sensory input at all)
  spinal: false, // spinal cord cut above the lumbar segments
  drug: 0, // clonidine / L-DOPA level for the spinal cat (0..1)
  hipHold: null, // hold the left hip at this angle (deg)
};

export const BLOCKS = {
  none: [],
  ankleExt: ['GA', 'SOL'],
  kneeExt: ['VA', 'RF'],
  hipFlex: ['IP', 'SAm', 'SAa'],
  kneeFlex: ['ST'],
  ankleFlex: ['TA'],
};

const NMUS = MUSCLES.length;

// what the page needs once: names, the network's layout and wiring
export function describe(sim) {
  return {
    muscles: MUSCLES.map((m) => ({ id: m.id, name: m.name, short: m.short, figure: m.figure, color: m.color, actions: m.actions, F0: m.F0 })),
    joints: JOINTS.map((j) => ({ id: j.id, name: j.name, kind: j.kind, realDof: j.realDof, dofs: j.dofs, range: j.range })),
    segments: LEG_SEGMENTS.map((s) => ({ id: s.id, name: s.name, length: s.length, mass: s.mass })),
    trunk: { length: TRUNK.length, pelvisAngle: TRUNK.pelvisAngle, pelvisLength: TRUNK.pelvisLength },
    contacts: CONTACTS.map((c) => ({ id: c.id, name: c.name })),
    pops: sim.net.pops.map((p) => ({ id: p.id, type: p.type, kind: p.kind, side: p.side ?? null, label: p.label, muscle: p.muscle ?? null })),
    edges: sim.net.edges(),
    shoulderHeight: sim.mech.shoulderHeight,
    hindWeight: HIND_WEIGHT,
    ndt: NDT,
  };
}

export function createSimServer(post) {
  let sim = null;
  let settings = { ...DEFAULTS };
  let stepsSent = 0;
  const beltPos = [0, 0];

  function build() {
    sim = new Sim({ seed: settings.seed, speed: settings.speed });
    stepsSent = 0;
    beltPos[0] = 0;
    beltPos[1] = 0;
    apply();
  }

  // put the Lab settings into the model
  function apply() {
    const s = settings;
    sim.speed = s.speed;
    sim.split = s.split ? [s.splitL, s.splitR] : null;
    sim.mech.bws = s.bws;
    sim.paralyse('*', false);
    if (s.curare) sim.paralyse('*', true);
    for (const m of BLOCKS[s.block] ?? []) sim.paralyse(m, true, ['L']);
    sim.deafferent = !!s.deafferent;
    sim.spinalized = !!s.spinal;
    sim.drug = s.spinal ? s.drug : 0;
    // curare: the cat is held in a frame with its legs off the belt, and the
    // brainstem is driven as for walking at the chosen speed
    if (s.curare) {
      sim.mech.hipHold = { y0: 0.31, k: 3000, c: 60 };
      sim.drive = driveForSpeed(s.speed, sim.spinal.w);
      sim.split = [0, 0];
    } else {
      sim.mech.hipHold = null;
      sim.drive = null;
    }
    sim.holdHip(0, s.hipHold === null || s.hipHold === undefined ? null : (s.hipHold * Math.PI) / 180);
  }

  function frame(nSteps, emg, ang, ph, load) {
    const b = sim.mech.body;
    const muscles = sim.mech.muscles;
    // muscle paths, packed
    const off = new Int16Array(muscles.length + 1);
    const pts = [];
    muscles.forEach((m, k) => {
      m.geometry(b, true);
      off[k] = pts.length / 2;
      for (const v of m.draw) pts.push(v);
    });
    off[muscles.length] = pts.length / 2;
    const path = Float32Array.from(pts);
    const act = Float32Array.from(muscles, (m) => m.act);
    const force = Float32Array.from(muscles, (m) => m.force);
    const len = Float32Array.from(muscles, (m) => (m.lm - m.lmRef) * 1000);
    const pads = new Float32Array(sim.mech.pads.length * 4);
    sim.mech.pads.forEach((p, k) => {
      pads[k * 4] = p.x;
      pads[k * 4 + 1] = p.y;
      pads[k * 4 + 2] = p.fn;
      pads[k * 4 + 3] = p.ft;
    });
    const jx = Float32Array.from(b.jx);
    const jy = Float32Array.from(b.jy);
    const f = Float32Array.from(sim.net.f);
    const newSteps = sim.steps.slice(stepsSent);
    stepsSent = sim.steps.length;
    if (stepsSent > 300) {
      sim.steps.splice(0, stepsSent - 100);
      stepsSent = sim.steps.length;
    }
    const msg = {
      type: 'frame',
      t: sim.t,
      n: nSteps,
      jx,
      jy,
      trunk: b.q[1],
      path,
      off,
      act,
      force,
      len,
      pads,
      f,
      belt: [sim.mech.belt[0], sim.mech.belt[1]],
      beltPos: [beltPos[0], beltPos[1]],
      phase: [sim.phase[0], sim.phase[1]],
      stance: [sim.state[0].stance, sim.state[1].stance],
      blocked: sim.pools.map((p) => p.blocked),
      ia: Float32Array.from(sim.ia),
      ii: Float32Array.from(sim.ii),
      ib: Float32Array.from(sim.ib),
      emg,
      ang,
      ph,
      load,
      steps: newSteps,
      drive: sim.spinalized ? 0 : sim.drive ?? driveForSpeed(sim.driveSpeed(), sim.spinal.w),
      fell: b.jy[1] < 0.12,
    };
    post(msg, [jx.buffer, jy.buffer, path.buffer, off.buffer, act.buffer, force.buffer, len.buffer, pads.buffer, f.buffer, emg.buffer, ang.buffer, ph.buffer, load.buffer]);
  }

  function advance(ms) {
    const n = Math.max(1, Math.min(400, Math.round(ms / 1000 / NDT)));
    const emg = new Float32Array(n * 2 * NMUS);
    const ang = new Float32Array(n * 8);
    const ph = new Uint8Array(n * 2);
    const load = new Float32Array(n * 2);
    const joints = [];
    for (const S of ['L', 'R']) for (const id of ['hip', 'knee', 'ankle', 'mtp']) joints.push(sim.mech.joint(S, id));
    const D = 180 / Math.PI;
    for (let i = 0; i < n; i++) {
      sim.step();
      for (let k = 0; k < 2 * NMUS; k++) emg[i * 2 * NMUS + k] = sim.pools[k].raw;
      for (let k = 0; k < 8; k++) ang[i * 8 + k] = joints[k].angle * D;
      ph[i * 2] = sim.phase[0];
      ph[i * 2 + 1] = sim.phase[1];
      load[i * 2] = sim.mech.load('L');
      load[i * 2 + 1] = sim.mech.load('R');
      beltPos[0] += sim.mech.belt[0] * NDT;
      beltPos[1] += sim.mech.belt[1] * NDT;
    }
    frame(n, emg, ang, ph, load);
  }

  return function handle(msg) {
    try {
      switch (msg.type) {
        case 'init':
          settings = { ...DEFAULTS, ...(msg.settings ?? {}) };
          build();
          post({ type: 'ready', info: describe(sim), settings: { ...settings } });
          advance(0.5);
          break;
        case 'reset':
          if (msg.settings) settings = { ...settings, ...msg.settings };
          build();
          post({ type: 'reset', settings: { ...settings } });
          advance(0.5);
          break;
        case 'set':
          settings = { ...settings, ...msg.settings };
          apply();
          post({ type: 'settings', settings: { ...settings } });
          break;
        case 'advance':
          advance(msg.ms);
          break;
        case 'tap':
          sim.tapPaw(msg.side ?? 0);
          break;
        case 'stim':
          sim.stimulateIb(msg.side ?? 0, msg.seconds ?? 0.3);
          break;
        default:
          break;
      }
    } catch (err) {
      post({ type: 'error', message: String(err?.message ?? err) });
    }
  };
}
