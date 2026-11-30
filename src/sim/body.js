// Rigid-body mechanics of the hind half of the cat, in the side plane.
//
// Coordinates (generalized, q): the shoulder point's position along its
// horizontal rail, then the absolute angle of every segment: the trunk
// (measured as the direction from the shoulder to the hip joint), and for
// each leg the thigh, shank, foot and toes. That is 2 + 2 x 4 = 10 degrees of
// freedom. With absolute angles the equations of motion of a planar tree of
// bodies take a compact form (Lagrange):
//
//   M(q) q'' = Q - c(q, q') - g(q)
//   M[x][x]   = total mass
//   M[x][i]   = -S_i sin(th_i)
//   M[i][j]   =  A_ij cos(th_i - th_j) + I_i delta_ij
//   c[x]      = -sum_i S_i th_i'^2 cos(th_i)
//   c[j]      = -sum_i A_ij th_i'^2 sin(th_i - th_j)
//   g[j]      =  gravity * S_j cos(th_j)
//
// where l_ik is the lever of segment i on body k (its length if k hangs
// below it, the distance to its centre of mass if k is i itself), A_ij =
// sum_k m_k l_ik l_jk and S_i = sum_k m_k l_ik. External forces (muscles,
// paws, the support) enter Q through the Jacobian of the point they act on.

import { GRAVITY, LEG_SEGMENTS, TRUNK, JOINTS } from './anatomy.js';

export const NQ = 10;
export const NSEG = 9;
export const SIDES = ['L', 'R'];
// segment index for side and leg segment number (0 thigh .. 3 toes)
export const segIndex = (side, j) => 1 + (side === 'R' || side === 1 ? 4 : 0) + j;
export const LEG_SEG_IDS = LEG_SEGMENTS.map((s) => s.id);

// joints: the coordinate whose angle adds to the joint angle and the one
// that subtracts, and the constant: angle = c + q[plus] - q[minus]
export function jointCoords(side, jointId) {
  const t = segIndex(side, 0);
  switch (jointId) {
    case 'hip':
      return { plus: 1, minus: 1 + t, c: TRUNK.pelvisAngle - Math.PI };
    case 'knee':
      return { plus: 1 + t + 1, minus: 1 + t, c: Math.PI };
    case 'ankle':
      return { plus: 1 + t + 1, minus: 1 + t + 2, c: Math.PI };
    case 'mtp':
      return { plus: 1 + t + 2, minus: 1 + t + 3, c: Math.PI };
    default:
      throw new Error(`unknown joint ${jointId}`);
  }
}

export const JOINT_IDS = JOINTS.map((j) => j.id);

function wrapPi(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

export class Body {
  constructor({ shoulderHeight }) {
    this.shoulderHeight = shoulderHeight;
    const L = new Float64Array(NSEG);
    const d = new Float64Array(NSEG);
    const m = new Float64Array(NSEG);
    const I = new Float64Array(NSEG);
    const parent = new Int32Array(NSEG);
    L[0] = TRUNK.length;
    d[0] = TRUNK.comFromShoulder;
    m[0] = TRUNK.mass;
    I[0] = TRUNK.inertia;
    parent[0] = -1;
    for (let side = 0; side < 2; side++) {
      LEG_SEGMENTS.forEach((g, j) => {
        const k = 1 + side * 4 + j;
        L[k] = g.length;
        d[k] = g.com * g.length;
        m[k] = g.mass;
        I[k] = g.mass * (g.gyr * g.length) ** 2;
        parent[k] = j === 0 ? 0 : k - 1;
      });
    }
    this.L = L;
    this.d = d;
    this.m = m;
    this.I = I;
    this.parent = parent;
    this.totalMass = m.reduce((s, x) => s + x, 0);
    // ancestors of each segment (nearest first), not including itself
    this.anc = [];
    for (let k = 0; k < NSEG; k++) {
      const a = [];
      for (let p = parent[k]; p >= 0; p = parent[p]) a.push(p);
      this.anc.push(a);
    }
    // constant inertia sums
    const A = new Float64Array(NSEG * NSEG);
    const S = new Float64Array(NSEG);
    for (let k = 0; k < NSEG; k++) {
      const lev = new Map();
      lev.set(k, d[k]);
      for (const a of this.anc[k]) lev.set(a, L[a]);
      for (const [i, li] of lev) {
        S[i] += m[k] * li;
        for (const [j, lj] of lev) A[i * NSEG + j] += m[k] * li * lj;
      }
    }
    this.A = A;
    this.S = S;

    this.q = new Float64Array(NQ);
    this.qd = new Float64Array(NQ);
    this.qdd = new Float64Array(NQ);
    this.Q = new Float64Array(NQ); // generalized forces, cleared each step
    this.M = new Float64Array(NQ * NQ);
    this.rhs = new Float64Array(NQ);
    // per segment: direction cos/sin, proximal joint position and velocity
    this.c = new Float64Array(NSEG);
    this.s = new Float64Array(NSEG);
    this.jx = new Float64Array(NSEG + 2);
    this.jy = new Float64Array(NSEG + 2);
    this.jvx = new Float64Array(NSEG + 2);
    this.jvy = new Float64Array(NSEG + 2);
  }

  // positions and velocities of every joint, from q and q'
  kinematics() {
    const { q, qd, L, parent, c, s, jx, jy, jvx, jvy } = this;
    for (let k = 0; k < NSEG; k++) {
      c[k] = Math.cos(q[1 + k]);
      s[k] = Math.sin(q[1 + k]);
    }
    jx[0] = q[0];
    jy[0] = this.shoulderHeight;
    jvx[0] = qd[0];
    jvy[0] = 0;
    for (let k = 1; k < NSEG; k++) {
      const p = parent[k];
      jx[k] = jx[p] + L[p] * c[p];
      jy[k] = jy[p] + L[p] * s[p];
      const w = qd[1 + p];
      jvx[k] = jvx[p] - L[p] * w * s[p];
      jvy[k] = jvy[p] + L[p] * w * c[p];
    }
    // the last two points: the tips of the left and right toes (for drawing)
    for (let side = 0; side < 2; side++) {
      const k = 4 + 4 * side;
      jx[NSEG + side] = jx[k] + L[k] * c[k];
      jy[NSEG + side] = jy[k] + L[k] * s[k];
    }
  }

  // world position of a point (s along, h across) on segment k
  pointX(k, ps, ph) {
    return this.jx[k] + ps * this.c[k] - ph * this.s[k];
  }

  pointY(k, ps, ph) {
    return this.jy[k] + ps * this.s[k] + ph * this.c[k];
  }

  pointVX(k, ps, ph) {
    const w = this.qd[1 + k];
    return this.jvx[k] + w * (-ps * this.s[k] - ph * this.c[k]);
  }

  pointVY(k, ps, ph) {
    const w = this.qd[1 + k];
    return this.jvy[k] + w * (ps * this.c[k] - ph * this.s[k]);
  }

  // add the generalized forces of a force (fx, fy) acting at point (ps, ph)
  // of segment k
  applyForce(k, ps, ph, fx, fy) {
    const { Q, L, c, s } = this;
    Q[0] += fx;
    const anc = this.anc[k];
    for (let n = 0; n < anc.length; n++) {
      const i = anc[n];
      Q[1 + i] += L[i] * (-s[i] * fx + c[i] * fy);
    }
    // s n.F - h e.F
    Q[1 + k] += ps * (-s[k] * fx + c[k] * fy) - ph * (c[k] * fx + s[k] * fy);
  }

  // a torque between two coordinates (a joint): +tau on plus, -tau on minus
  applyJointTorque(plus, minus, tau) {
    this.Q[plus] += tau;
    this.Q[minus] -= tau;
  }

  jointAngle(jc) {
    const a = jc.c + this.q[jc.plus] - this.q[jc.minus];
    return wrapPi(a - Math.PI) + Math.PI; // in (0, 2 pi]
  }

  jointRate(jc) {
    return this.qd[jc.plus] - this.qd[jc.minus];
  }

  // solve M q'' = Q - c - g (Q must hold this step's forces)
  accelerations() {
    const { q, qd, A, S, I, M, rhs, Q, c, s, qdd } = this;
    const n = NQ;
    M.fill(0);
    M[0] = this.totalMass;
    for (let i = 0; i < NSEG; i++) {
      const mi = -S[i] * s[i];
      M[1 + i] = mi;
      M[(1 + i) * n] = mi;
      for (let j = i; j < NSEG; j++) {
        const a = A[i * NSEG + j];
        if (a === 0) continue;
        const v = a * (c[i] * c[j] + s[i] * s[j]) + (i === j ? I[i] : 0);
        M[(1 + i) * n + 1 + j] = v;
        M[(1 + j) * n + 1 + i] = v;
      }
    }
    // right-hand side
    let bx = 0;
    for (let i = 0; i < NSEG; i++) bx -= S[i] * qd[1 + i] * qd[1 + i] * c[i];
    rhs[0] = Q[0] - bx;
    for (let j = 0; j < NSEG; j++) {
      let b = GRAVITY * S[j] * c[j];
      for (let i = 0; i < NSEG; i++) {
        const a = A[i * NSEG + j];
        if (a === 0 || i === j) continue;
        const w = qd[1 + i];
        // sin(th_i - th_j)
        b -= a * w * w * (s[i] * c[j] - c[i] * s[j]);
      }
      rhs[1 + j] = Q[1 + j] - b;
    }
    // Cholesky in place (lower triangle), then solve
    for (let j = 0; j < n; j++) {
      let sum = M[j * n + j];
      for (let k = 0; k < j; k++) sum -= M[j * n + k] * M[j * n + k];
      const djj = Math.sqrt(sum);
      M[j * n + j] = djj;
      for (let i = j + 1; i < n; i++) {
        let t = M[i * n + j];
        for (let k = 0; k < j; k++) t -= M[i * n + k] * M[j * n + k];
        M[i * n + j] = t / djj;
      }
    }
    for (let i = 0; i < n; i++) {
      let t = rhs[i];
      for (let k = 0; k < i; k++) t -= M[i * n + k] * qdd[k];
      qdd[i] = t / M[i * n + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let t = qdd[i];
      for (let k = i + 1; k < n; k++) t -= M[k * n + i] * qdd[k];
      qdd[i] = t / M[i * n + i];
    }
    return qdd;
  }

  // semi-implicit Euler: velocities first, then positions
  integrate(dt) {
    const { q, qd, qdd } = this;
    for (let i = 0; i < NQ; i++) {
      qd[i] += dt * qdd[i];
      q[i] += dt * qd[i];
    }
  }

  kineticEnergy() {
    // 1/2 q'^T M q' with M rebuilt (used in tests)
    this.kinematics();
    const saveQ = this.Q.slice();
    this.Q.fill(0);
    const { A, S, I, qd, c, s } = this;
    let T = 0.5 * this.totalMass * qd[0] * qd[0];
    for (let i = 0; i < NSEG; i++) {
      T += qd[0] * -S[i] * s[i] * qd[1 + i];
      for (let j = 0; j < NSEG; j++) {
        const a = A[i * NSEG + j];
        if (a === 0) continue;
        T += 0.5 * a * (c[i] * c[j] + s[i] * s[j]) * qd[1 + i] * qd[1 + j];
      }
      T += 0.5 * I[i] * qd[1 + i] * qd[1 + i];
    }
    this.Q.set(saveQ);
    return T;
  }

  potentialEnergy() {
    let V = 0;
    const { m, d, anc, L, s } = this;
    for (let k = 0; k < NSEG; k++) {
      let y = this.shoulderHeight + d[k] * s[k];
      for (const a of anc[k]) y += L[a] * s[a];
      V += m[k] * GRAVITY * y;
    }
    return V;
  }

  // set the coordinates from joint angles (hip, knee, ankle, mtp) per side
  // and a trunk pitch (positive: nose up), with the shoulder at x0
  setPosture(x0, pitch, legs) {
    const { q, qd } = this;
    qd.fill(0);
    q[0] = x0;
    const th0 = Math.PI + pitch; // shoulder -> hip points backward
    q[1] = th0;
    for (let side = 0; side < 2; side++) {
      const a = legs[side];
      const t = 1 + side * 4;
      const phi = pitch; // forward axis of the trunk
      const thigh = phi + TRUNK.pelvisAngle - a.hip;
      const shank = thigh + a.knee - Math.PI;
      const foot = shank + Math.PI - a.ankle;
      const toes = foot + Math.PI - a.mtp;
      q[1 + t] = thigh;
      q[1 + t + 1] = shank;
      q[1 + t + 2] = foot;
      q[1 + t + 3] = toes;
    }
    this.kinematics();
  }
}
