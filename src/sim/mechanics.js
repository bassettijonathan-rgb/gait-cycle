// The body with its muscles, joints and paws: one physics step at a time.
// The nervous system (spinal.js) only sets how strongly each motor neuron
// pool fires; everything else here follows from forces.

import { Body, SIDES, JOINT_IDS, jointCoords, NQ } from './body.js';
import { createMuscles } from './muscle.js';
import { createPads } from './contact.js';
import { JOINTS, REFERENCE_POSTURE, MUSCLES, TRUNK, HIND_WEIGHT } from './anatomy.js';

export const DT = 1e-4; // s, physics step

// the front support: a slider holding the shoulder in place, as the front
// legs standing on their platform do
const SUPPORT_K = 3000; // N/m
const SUPPORT_C = 120; // N s/m

const LIMIT_K = 0.08; // N m, joint-limit torque scale
const LIMIT_W = 4 * Math.PI / 180; // rad, how fast it stiffens

export class Mechanics {
  constructor() {
    // find the rail height that puts the paws on the belt at the reference
    // posture
    const probe = new Body({ shoulderHeight: 0 });
    const ref = REFERENCE_POSTURE;
    probe.setPosture(0, ref.pitch, [ref, ref]);
    const pads = createPads();
    let low = Infinity;
    for (const p of pads) low = Math.min(low, probe.pointY(p.k, p.s, p.h));
    this.shoulderHeight = -low - 0.0004;
    this.body = new Body({ shoulderHeight: this.shoulderHeight });
    this.body.setPosture(0, ref.pitch, [ref, ref]);
    this.pads = pads;
    this.muscles = createMuscles(this.body);
    for (const m of this.muscles) m.calibrate(this.body, m.def.restLength ?? 1);
    this.joints = [];
    for (const side of SIDES) {
      for (const def of JOINTS) {
        this.joints.push({ side, def, jc: jointCoords(side, def.id), angle: 0, rate: 0, torque: 0, lock: null });
      }
    }
    this.belt = [0, 0]; // m/s, left and right belts
    this.x0 = 0; // where the support holds the shoulder
    this.extra = []; // Lab: extra forces [{k, s, h, fx, fy}] or torques
    this.bws = 0; // Lab: share of the hind weight carried by a harness at the hips
    this.hipHold = null; // tests: {y0, k, c} holds the hips at a height
    this.supportForce = 0;
    this.t = 0;
  }

  muscle(side, id) {
    return this.muscles[(side === 'R' ? MUSCLES.length : 0) + MUSCLES.findIndex((m) => m.id === id)];
  }

  joint(side, id) {
    return this.joints.find((j) => j.side === side && j.def.id === id);
  }

  step(dt = DT) {
    const b = this.body;
    b.kinematics();
    b.Q.fill(0);
    // front support
    const fs = -SUPPORT_K * (b.q[0] - this.x0) - SUPPORT_C * b.qd[0];
    b.Q[0] += fs;
    this.supportForce = fs;
    // joints: capsule and ligaments, limits, and Lab locks
    for (const j of this.joints) {
      const a = b.jointAngle(j.jc);
      const w = b.jointRate(j.jc);
      j.angle = a;
      j.rate = w;
      const d = j.def;
      let tau = -d.stiffness * (a - d.rest) - d.damping * w;
      if (a < d.range[0]) tau += LIMIT_K * (Math.exp((d.range[0] - a) / LIMIT_W) - 1) - 0.01 * Math.min(0, w);
      else if (a > d.range[1]) tau -= LIMIT_K * (Math.exp((a - d.range[1]) / LIMIT_W) - 1) + 0.01 * Math.max(0, w);
      if (j.lock !== null) tau += -1.5 * (a - j.lock) - 0.02 * w;
      j.torque = tau;
      b.applyJointTorque(j.jc.plus, j.jc.minus, tau);
    }
    // muscles
    for (const m of this.muscles) {
      m.geometry(b);
      m.update(dt);
      m.apply(b);
    }
    // paws on the belts
    for (const p of this.pads) p.step(b, dt, this.belt[p.side === 'L' ? 0 : 1]);
    // harness (body weight support)
    if (this.bws) b.applyForce(0, TRUNK.length, 0, 0, this.bws * HIND_WEIGHT);
    if (this.hipHold) {
      const h = this.hipHold;
      const y = b.jy[1];
      const vy = b.jvy[1];
      b.applyForce(0, TRUNK.length, 0, 0, h.k * (h.y0 - y) - h.c * vy);
    }
    // Lab forces
    for (const f of this.extra) {
      if (f.torque) b.applyJointTorque(f.plus, f.minus, f.torque);
      else b.applyForce(f.k, f.s, f.h, f.fx, f.fy);
    }
    b.accelerations();
    b.integrate(dt);
    this.t += dt;
  }

  // put both paws on the belt with the given hip angles: the foot and toes
  // keep their standing orientation, the knee and ankle bend to fit
  stand(hips, pitch = 0) {
    const ref = REFERENCE_POSTURE;
    const b = this.body;
    b.setPosture(this.x0, ref.pitch, [ref, ref]);
    const thFoot = b.q[1 + 3];
    const thToes = b.q[1 + 4];
    const yAnkle = b.jy[3];
    const legs = [];
    b.setPosture(this.x0, pitch, [ref, ref]);
    const yHip = b.jy[1];
    for (let side = 0; side < 2; side++) {
      const hip = hips[side];
      const thThigh = pitch + TRUNK.pelvisAngle - hip;
      const Lth = b.L[1];
      const Lsh = b.L[2];
      const yKnee = yHip + Lth * Math.sin(thThigh);
      const sa = Math.max(-1, Math.min(1, (yKnee - yAnkle) / Lsh));
      const thShank = -Math.PI + Math.asin(sa);
      legs.push({
        hip,
        knee: Math.PI + thShank - thThigh,
        ankle: Math.PI + thShank - thFoot,
        mtp: Math.PI + thFoot - thToes,
      });
    }
    b.setPosture(this.x0, pitch, legs);
    for (const p of this.pads) p.on = false;
    return legs;
  }

  // vertical load on each side's paw (N)
  load(side) {
    let s = 0;
    for (const p of this.pads) if (p.side === side) s += p.fn;
    return s;
  }
}

export { SIDES, JOINT_IDS, NQ };
