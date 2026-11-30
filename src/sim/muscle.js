// Hill-type muscle-tendon units (Zajac 1989; curves after Thelen 2003, with
// the damped-equilibrium trick of Millard et al. 2013 so a resting muscle
// with a springy tendon stays solvable).
//
// A muscle's path runs from origin to insertion through fixed via points and
// round pulleys at joints (the patella at the knee, the pelvic brim at the
// hip). Its length, how fast that length changes, and the forces it puts on
// every bone it touches all come from the same path, so the moment arms at
// each joint (and their change with joint angle) are not typed in: they
// follow from where the muscle attaches.

import { MUSCLES, TRUNK, LEG_SEGMENTS } from './anatomy.js';
import { segIndex } from './body.js';

const LEG_IDS = LEG_SEGMENTS.map((s) => s.id);

// normalized curves
const FL_WIDTH = 0.25; // active force-length: exp(-(l-1)^2 / w)
const PE_K = 4;
const PE_STRAIN = 0.6; // passive force reaches F0 at 1.6 optimal lengths
const FV_K = 0.25; // Hill's curvature (a/F0)
const FV_ECC = 1.8; // lengthening force plateau, times F0
const FV_ECC_C = 0.1;
const DAMP = 0.1; // fibre damping, F0 per vmax
const T_STRAIN = 0.033; // tendon strain at F0
const T_TOE = 0.609 * T_STRAIN;
const T_FTOE = 0.333;
const T_KTOE = 3;
const T_KLIN = 1.712 / T_STRAIN;

export function forceLength(l) {
  const x = l - 1;
  return Math.exp((-x * x) / FL_WIDTH);
}

export function passiveForce(l) {
  if (l <= 1) return 0;
  return (Math.exp((PE_K * (l - 1)) / PE_STRAIN) - 1) / (Math.exp(PE_K) - 1);
}

// v: fibre velocity in vmax (positive = lengthening)
export function forceVelocity(v) {
  if (v <= 0) {
    if (v <= -1) return 0;
    return (1 + v) / (1 - v / FV_K);
  }
  return 1 + ((FV_ECC - 1) * v) / (v + FV_ECC_C);
}

function forceVelocitySlope(v) {
  if (v <= 0) {
    if (v <= -1) return 0;
    const den = 1 - v / FV_K;
    return (den + (1 + v) / FV_K) / (den * den);
  }
  const den = v + FV_ECC_C;
  return ((FV_ECC - 1) * FV_ECC_C) / (den * den);
}

export function tendonForce(strain) {
  if (strain <= 0) return 0;
  if (strain <= T_TOE) return (T_FTOE / (Math.exp(T_KTOE) - 1)) * (Math.exp((T_KTOE * strain) / T_TOE) - 1);
  return T_KLIN * (strain - T_TOE) + T_FTOE;
}

// a node of a path, resolved to a segment index and local coordinates
function resolvePoint(p, side, body) {
  if (p.seg === 'trunk') return { k: 0, s: TRUNK.length - p.X, h: -p.Y };
  const j = LEG_IDS.indexOf(p.seg);
  if (j < 0) throw new Error(`bad segment ${p.seg}`);
  return { k: segIndex(side, j), s: p.s, h: p.h };
}

function resolveWrap(w, side, body) {
  // a pulley centred on a joint, carried by segment w.wrap
  let k;
  let s;
  if (w.at === 'hip') {
    k = 0;
    s = TRUNK.length;
  } else if (w.at === 'knee') {
    k = segIndex(side, 0);
    s = body.L[k];
  } else if (w.at === 'ankle') {
    k = segIndex(side, 1);
    s = body.L[k];
  } else throw new Error(`bad wrap ${w.at}`);
  return { k, s, h: 0, r: w.r, cw: w.dir === 'cw' };
}

const TWO_PI = 2 * Math.PI;
const mod2pi = (a) => {
  a %= TWO_PI;
  return a < 0 ? a + TWO_PI : a;
};

export class Muscle {
  constructor(def, side, body) {
    this.def = def;
    this.id = def.id;
    this.side = side;
    this.F0 = def.F0;
    this.lopt = def.lopt;
    this.vmax = def.vmax * def.lopt; // m/s
    this.thick = def.lopt * Math.sin(def.pen); // constant-thickness pennation
    this.elastic = def.tendon === 'elastic';
    this.strength = 1; // Lab: paralysis sets 0
    // path: segments between consecutive points, some with a pulley
    const pts = [];
    const wraps = [];
    let pendingWrap = null;
    for (const node of def.path) {
      if (node.wrap) pendingWrap = resolveWrap(node, side, body);
      else {
        if (pts.length) wraps.push(pendingWrap);
        pendingWrap = null;
        pts.push(resolvePoint(node, side, body));
      }
    }
    this.pts = pts;
    this.wraps = wraps; // wraps[i] between pts[i] and pts[i+1], or null
    // force application list: points + pulley centres
    this.nApply = pts.length + wraps.filter(Boolean).length;
    this.ak = new Int32Array(this.nApply);
    this.as = new Float64Array(this.nApply);
    this.ah = new Float64Array(this.nApply);
    this.afx = new Float64Array(this.nApply);
    this.afy = new Float64Array(this.nApply);
    let n = 0;
    for (const p of pts) {
      this.ak[n] = p.k;
      this.as[n] = p.s;
      this.ah[n] = p.h;
      n++;
    }
    this.wrapSlot = wraps.map((w) => {
      if (!w) return -1;
      this.ak[n] = w.k;
      this.as[n] = w.s;
      this.ah[n] = w.h;
      return n++;
    });
    // drawing: world coordinates of the path (points, tangent points, arcs)
    this.draw = [];
    // state
    this.L = 0; // muscle-tendon length
    this.Ldot = 0; // its rate of change
    this.lm = def.lopt; // fibre length
    this.vm = 0; // fibre velocity (m/s, + = lengthening)
    this.cosPen = 1;
    this.act = 0; // activation 0..1 (from the motor units)
    this.force = 0; // tendon force, N
    this.passive = 0; // its passive part (stretched fibres), N
    this.Lts = 0; // tendon slack length, set by calibrate()
    this.Lref = 0; // length at the reference posture
    this.lmRef = def.lopt; // fibre length there (spindle "rest")
    this.wrapping = new Uint8Array(wraps.length);
  }

  // path length and unit forces from the current body pose
  geometry(body, keepDrawing = false) {
    const { pts, wraps } = this;
    const draw = keepDrawing ? [] : null;
    this.afx.fill(0);
    this.afy.fill(0);
    let L = 0;
    let ax = body.pointX(pts[0].k, pts[0].s, pts[0].h);
    let ay = body.pointY(pts[0].k, pts[0].s, pts[0].h);
    if (draw) draw.push(ax, ay);
    for (let i = 0; i < pts.length - 1; i++) {
      const b = pts[i + 1];
      const bx = body.pointX(b.k, b.s, b.h);
      const by = body.pointY(b.k, b.s, b.h);
      const w = wraps[i];
      let wrapped = false;
      if (w) {
        const cx = body.pointX(w.k, w.s, w.h);
        const cy = body.pointY(w.k, w.s, w.h);
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1e-9;
        // signed distance of the centre: + when on the side the path must
        // keep it (right of the path for clockwise). A straight line is fine
        // while the centre stays at least r away on that side.
        const cross = (dx * (cy - ay) - dy * (cx - ax)) / len;
        const side = w.cw ? -cross : cross;
        const t = ((cx - ax) * dx + (cy - ay) * dy) / (len * len);
        const dA = Math.hypot(ax - cx, ay - cy);
        const dB = Math.hypot(bx - cx, by - cy);
        if (side < w.r && t > 0 && t < 1 && dA > w.r * 1.001 && dB > w.r * 1.001) {
          // wraps: tangent points and arc
          const bA = Math.atan2(ay - cy, ax - cx);
          const bB = Math.atan2(by - cy, bx - cx);
          const gA = Math.acos(w.r / dA);
          const gB = Math.acos(w.r / dB);
          let t1;
          let t2;
          let arc;
          if (w.cw) {
            t1 = bA - gA;
            t2 = bB + gB;
            arc = mod2pi(t1 - t2);
          } else {
            t1 = bA + gA;
            t2 = bB - gB;
            arc = mod2pi(t2 - t1);
          }
          if (arc < Math.PI * 1.5) {
            wrapped = true;
            const t1x = cx + w.r * Math.cos(t1);
            const t1y = cy + w.r * Math.sin(t1);
            const t2x = cx + w.r * Math.cos(t2);
            const t2y = cy + w.r * Math.sin(t2);
            const l1 = Math.hypot(t1x - ax, t1y - ay) || 1e-9;
            const l2 = Math.hypot(bx - t2x, by - t2y) || 1e-9;
            L += l1 + w.r * arc + l2;
            const u1x = (t1x - ax) / l1;
            const u1y = (t1y - ay) / l1;
            const u2x = (t2x - bx) / l2;
            const u2y = (t2y - by) / l2;
            this.afx[i] += u1x;
            this.afy[i] += u1y;
            this.afx[i + 1] += u2x;
            this.afy[i + 1] += u2y;
            const ws = this.wrapSlot[i];
            this.afx[ws] -= u1x + u2x;
            this.afy[ws] -= u1y + u2y;
            if (draw) {
              draw.push(t1x, t1y);
              const steps = Math.max(1, Math.ceil(arc / 0.3));
              for (let n = 1; n <= steps; n++) {
                const a = w.cw ? t1 - (arc * n) / steps : t1 + (arc * n) / steps;
                draw.push(cx + w.r * Math.cos(a), cy + w.r * Math.sin(a));
              }
            }
          }
        }
        this.wrapping[i] = wrapped ? 1 : 0;
      }
      if (!wrapped) {
        const l = Math.hypot(bx - ax, by - ay) || 1e-9;
        L += l;
        const ux = (bx - ax) / l;
        const uy = (by - ay) / l;
        this.afx[i] += ux;
        this.afy[i] += uy;
        this.afx[i + 1] -= ux;
        this.afy[i + 1] -= uy;
      }
      if (draw) draw.push(bx, by);
      ax = bx;
      ay = by;
    }
    // rate of change: tension does power -T dL/dt on the bodies
    let Ldot = 0;
    for (let n = 0; n < this.nApply; n++) {
      const k = this.ak[n];
      Ldot -= this.afx[n] * body.pointVX(k, this.as[n], this.ah[n]) + this.afy[n] * body.pointVY(k, this.as[n], this.ah[n]);
    }
    this.L = L;
    this.Ldot = Ldot;
    if (draw) this.draw = draw;
    return L;
  }

  // tendon slack length so the fibre sits at `lnorm` optimal lengths with a
  // slack tendon at the current pose
  calibrate(body, lnorm = 1) {
    this.geometry(body);
    const lm = lnorm * this.lopt;
    const along = Math.sqrt(Math.max(1e-12, lm * lm - this.thick * this.thick));
    this.Lts = this.L - along;
    this.Lref = this.L;
    this.lmRef = lm; // spindle reference: fibre length at the standing pose
    this.lm = lm;
    this.vm = 0;
    this.cosPen = along / lm;
  }

  // settle an elastic-tendon fibre to equilibrium at rest (no motion)
  settle() {
    if (!this.elastic) return;
    for (let i = 0; i < 400; i++) this.update(5e-4, true);
  }

  // fibre state and force for the current length; dt advances the fibre
  update(dt, quasiStatic = false) {
    const a = this.act * this.strength;
    const { lopt, thick } = this;
    if (!this.elastic) {
      const along = Math.max(0.3 * lopt, this.L - this.Lts);
      const lm = Math.sqrt(along * along + thick * thick);
      this.lm = lm;
      this.cosPen = along / lm;
      this.vm = (along / lm) * this.Ldot;
      const l = lm / lopt;
      const v = Math.max(-1.2, Math.min(2, this.vm / this.vmax));
      const fp = passiveForce(l);
      const fm = a * forceLength(l) * forceVelocity(v) + fp + DAMP * v;
      this.force = Math.max(0, this.F0 * fm * this.cosPen);
      this.passive = this.F0 * fp * this.cosPen;
      return this.force;
    }
    // elastic tendon: tendon force = fibre force along the tendon; solve for
    // fibre speed, then advance the fibre length
    let lm = Math.max(0.3 * lopt, this.lm);
    const along = Math.sqrt(Math.max(1e-12, lm * lm - thick * thick));
    const cosP = along / lm;
    const Lt = this.L - along;
    const ft = tendonForce((Lt - this.Lts) / this.Lts);
    const l = lm / lopt;
    const fl = forceLength(l);
    const fpe = passiveForce(l);
    const target = ft / cosP - fpe;
    const afl = a * fl;
    let v = quasiStatic ? 0 : this.vm / this.vmax;
    if (v < -1) v = -1;
    for (let it = 0; it < 8; it++) {
      const g = afl * forceVelocity(v) + DAMP * v - target;
      const dg = afl * forceVelocitySlope(v) + DAMP;
      const step = g / dg;
      v -= step;
      if (v < -1.5) v = -1.5;
      if (v > 3) v = 3;
      if (Math.abs(step) < 1e-7) break;
    }
    if (quasiStatic) {
      // relax the fibre toward equilibrium without dynamics
      lm += 0.2 * v * this.vmax * dt;
      this.vm = 0;
    } else {
      this.vm = v * this.vmax;
      lm += this.vm * dt;
    }
    if (lm < 0.3 * lopt) lm = 0.3 * lopt;
    this.lm = lm;
    this.cosPen = cosP;
    this.force = this.F0 * ft;
    // the part of it borne by the stretched passive tissue of the fibres
    this.passive = this.F0 * passiveForce(lm / lopt) * cosP;
    return this.force;
  }

  // put this muscle's current force on the bones
  apply(body) {
    const T = this.force;
    if (T === 0) return;
    for (let n = 0; n < this.nApply; n++) {
      body.applyForce(this.ak[n], this.as[n], this.ah[n], T * this.afx[n], T * this.afy[n]);
    }
  }
}

export function createMuscles(body) {
  const out = [];
  for (const side of ['L', 'R']) for (const def of MUSCLES) out.push(new Muscle(def, side, body));
  return out;
}
