// Paw pads on the treadmill belt. Each pad is a point that presses into the
// belt like a stiff, damped cushion (Hunt-Crossley) and grips it with
// friction. Grip is a tiny spring anchored on the belt: the anchor travels
// with the belt, so a planted paw is carried backward at belt speed, and it
// slips when the sideways pull exceeds friction times the load.

import { CONTACTS, LEG_SEGMENTS } from './anatomy.js';
import { segIndex } from './body.js';

const K_N = 2.5e4; // N/m, pad stiffness
const HC = 4; // s/m, Hunt-Crossley damping (pads are soft and lossy)
const C_N = 25; // N s/m, extra damping so a lightly touching pad does not bounce
const K_T = 1.5e4; // N/m, grip spring
const C_T = 12; // N s/m, grip damping
export const FRICTION = 0.9;

export class Pad {
  constructor(def, side) {
    this.def = def;
    this.id = def.id;
    this.side = side;
    this.k = segIndex(side, LEG_SEGMENTS.findIndex((s) => s.id === def.seg));
    this.s = def.s;
    this.h = def.h;
    this.on = false;
    this.anchor = 0;
    this.fn = 0; // normal force, N
    this.ft = 0; // friction force (x), N
    this.x = 0;
    this.y = 0;
    this.slip = false;
  }

  // belt: speed of the belt surface toward -x (m/s); floor height y0
  step(body, dt, beltSpeed, y0 = 0) {
    const { k, s, h } = this;
    const x = body.pointX(k, s, h);
    const y = body.pointY(k, s, h);
    this.x = x;
    this.y = y;
    const pen = y0 - y;
    if (pen <= 0) {
      this.on = false;
      this.fn = 0;
      this.ft = 0;
      this.slip = false;
      return;
    }
    const vx = body.pointVX(k, s, h);
    const vy = body.pointVY(k, s, h);
    let fn = K_N * pen * (1 - HC * vy) - C_N * vy * Math.min(1, pen / 0.001);
    if (fn < 0) fn = 0;
    if (!this.on) {
      this.on = true;
      this.anchor = x;
    } else this.anchor -= beltSpeed * dt;
    const rel = vx + beltSpeed; // paw speed relative to the belt
    let ft = -K_T * (x - this.anchor) - C_T * rel;
    const lim = FRICTION * fn;
    this.slip = false;
    if (ft > lim || ft < -lim) {
      ft = ft > 0 ? lim : -lim;
      this.anchor = x + ft / K_T;
      this.slip = true;
    }
    this.fn = fn;
    this.ft = ft;
    body.applyForce(k, s, h, ft, fn);
  }
}

export function createPads() {
  const out = [];
  for (const side of ['L', 'R']) for (const def of CONTACTS) out.push(new Pad(def, side));
  return out;
}
