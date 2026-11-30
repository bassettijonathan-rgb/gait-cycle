// The treadmill stage: a side view of the cat's hind half on the belt, its
// front paws on a still platform. Bones, the muscles colored by how hard
// they pull (amber flexors, blue extensors, as in the textbook figure), the
// angle of each joint of the near (left) leg, and the force under the paws.

import { rgba, mix, fitCanvas } from './colors.js';

const FLEXORS = new Set(['IP', 'SAm', 'SAa', 'ST', 'TA']);
const LABEL_AT = { IP: 0.55, SAm: 0.45, SAa: 0.35, RF: 0.4, VA: 0.45, ST: 0.5, BF: 0.5, TA: 0.5, GA: 0.4, SOL: 0.55 };
const DEG = 180 / Math.PI;

export function createStage(canvas, { colors, info }) {
  let C = colors;
  let view = null;
  let flash = { tap: -1, stim: -1, stimEnd: -1 };
  let t = 0;

  function setColors(c) {
    C = c;
  }

  // world (m) to canvas (px)
  function makeView(w) {
    const narrow = w < 620;
    // the hind legs fill the view; the front of the cat runs off the right
    const x0 = narrow ? -0.47 : -0.56;
    const x1 = narrow ? 0.03 : 0.14;
    const y0 = -0.04;
    const y1 = narrow ? 0.33 : 0.35;
    const s = w / (x1 - x0);
    const h = Math.round((y1 - y0) * s);
    return { x0, x1, y0, y1, s, w, h, narrow, X: (x) => (x - x0) * s, Y: (y) => (y1 - y) * s };
  }

  function draw(frame, settings, extra = {}) {
    const w0 = canvas.clientWidth || 600;
    view = makeView(w0);
    const { ctx, w, h } = fitCanvas(canvas, view.h);
    const V = view;
    const S = V.s;
    t = frame ? frame.t : 0;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = C.panel;
    ctx.fillRect(0, 0, w, h);
    grid(ctx, V);
    if (!frame) return;
    const { jx, jy } = frame;
    const legs = [
      { side: 0, hip: [jx[1], jy[1]], knee: [jx[2], jy[2]], ankle: [jx[3], jy[3]], mtp: [jx[4], jy[4]], tip: [jx[9], jy[9]] },
      { side: 1, hip: [jx[5], jy[5]], knee: [jx[6], jy[6]], ankle: [jx[7], jy[7]], mtp: [jx[8], jy[8]], tip: [jx[10], jy[10]] },
    ];
    const shoulder = [jx[0], jy[0]];
    const th = frame.trunk;
    // trunk frame: a along hip -> shoulder, b up
    const ux = -Math.cos(th);
    const uy = -Math.sin(th);
    const nx = -uy;
    const ny = ux;
    const hip = legs[0].hip;
    const T = (a, b) => [hip[0] + a * ux + b * nx, hip[1] + a * uy + b * ny];

    platformAndBelt(ctx, V, frame, settings);
    // far leg first, behind the body
    leg(ctx, V, frame, legs[1], true, settings);
    body(ctx, V, T, shoulder, frame);
    leg(ctx, V, frame, legs[0], false, settings);
    forces(ctx, V, frame);
    angles(ctx, V, frame, legs[0], T);
    overlays(ctx, V, frame, settings, T, legs, extra);
    // scale bar
    ctx.save();
    ctx.fillStyle = C.faint;
    ctx.font = `11px ${C.fontMono}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('grid 5 cm', w - 8, 6);
    ctx.restore();
  }

  function grid(ctx, V) {
    ctx.save();
    ctx.strokeStyle = rgba(C.line, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(V.x0 / 0.05) * 0.05; x < V.x1; x += 0.05) {
      const px = Math.round(V.X(x)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, V.Y(0));
    }
    for (let y = 0.05; y < V.y1; y += 0.05) {
      const py = Math.round(V.Y(y)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(V.w, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function platformAndBelt(ctx, V, frame, settings) {
    const S = V.s;
    // platform under the front paws
    ctx.fillStyle = C.platform;
    ctx.fillRect(V.X(0.02), V.Y(0.0), V.X(0.4) - V.X(0.02), V.Y(-0.05) - V.Y(0));
    // belts: the far (right) one drawn just behind the near one
    const xa = -0.66;
    const xb = 0.0;
    const th = Math.max(4, 0.012 * S);
    const drawBelt = (yOff, pos, speed, far) => {
      const yTop = V.Y(0) + yOff;
      ctx.fillStyle = far ? mix(C.belt, C.panel, 0.45) : C.belt;
      ctx.beginPath();
      ctx.roundRect(V.X(xa), yTop, V.X(xb) - V.X(xa), th, th / 2);
      ctx.fill();
      // marks move backwards with the belt
      ctx.strokeStyle = far ? mix(C['belt-mark'], C.panel, 0.4) : C['belt-mark'];
      ctx.lineWidth = Math.max(1, S * 0.003);
      const step = 0.04;
      const off = ((pos % step) + step) % step;
      ctx.beginPath();
      for (let x = xb - off; x > xa + 0.01; x -= step) {
        ctx.moveTo(V.X(x), yTop + th * 0.25);
        ctx.lineTo(V.X(x), yTop + th * 0.75);
      }
      ctx.stroke();
    };
    const split = settings?.split;
    drawBelt(-th * 0.45, frame.beltPos[1], frame.belt[1], true);
    drawBelt(0, frame.beltPos[0], frame.belt[0], false);
    // rollers
    ctx.fillStyle = C.roller;
    for (const x of [xa + 0.006, xb - 0.006]) {
      ctx.beginPath();
      ctx.arc(V.X(x), V.Y(0) + th / 2, th * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    // speed labels
    ctx.save();
    ctx.font = `600 12px ${C.fontBody}`;
    ctx.fillStyle = C.muted;
    ctx.textBaseline = 'top';
    const y = V.Y(0) + th + 4;
    const label = split ? `left belt ${frame.belt[0].toFixed(2)} m/s · right belt ${frame.belt[1].toFixed(2)} m/s` : `belt ${frame.belt[0].toFixed(2)} m/s ←`;
    ctx.fillText(label, V.X(xa) + 4, y);
    ctx.restore();
  }

  // a bone: a rod with rounded knobs
  function bone(ctx, V, a, b, width, color, edge) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = edge;
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    ctx.moveTo(V.X(a[0]), V.Y(a[1]));
    ctx.lineTo(V.X(b[0]), V.Y(b[1]));
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function leg(ctx, V, frame, L, far, settings) {
    const S = V.s;
    const side = L.side;
    const alpha = far ? 0.5 : 1;
    const boneC = far ? mix(C.bone, C.panel, 0.45) : C.bone;
    const edgeC = far ? mix(C['bone-edge'], C.panel, 0.45) : C['bone-edge'];
    // haunch: the thigh's bulk of muscle under the fur
    if (!far) {
      ctx.save();
      ctx.fillStyle = C.fur;
      ctx.strokeStyle = C['fur-edge'];
      ctx.lineWidth = 1;
      const [hx, hy] = L.hip;
      const [kx, ky] = L.knee;
      const mx = (hx + kx) / 2;
      const my = (hy + ky) / 2;
      const ang = Math.atan2(ky - hy, kx - hx);
      ctx.beginPath();
      ctx.ellipse(V.X(mx), V.Y(my), Math.hypot(kx - hx, ky - hy) * S * 0.62, 0.032 * S, -ang, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // bones
    const bw = Math.max(2.5, 0.0065 * S);
    bone(ctx, V, L.hip, L.knee, bw, boneC, edgeC);
    bone(ctx, V, L.knee, L.ankle, bw * 0.85, boneC, edgeC);
    // heel bone (calcaneus) sticks out behind the ankle
    const fx = L.mtp[0] - L.ankle[0];
    const fy = L.mtp[1] - L.ankle[1];
    const fl = Math.hypot(fx, fy) || 1;
    const heel = [L.ankle[0] - (fx / fl) * 0.02, L.ankle[1] - (fy / fl) * 0.02];
    bone(ctx, V, heel, L.mtp, bw * 0.7, boneC, edgeC);
    bone(ctx, V, L.mtp, L.tip, bw * 0.55, boneC, edgeC);
    // patella
    const kx = L.knee[0] - L.hip[0];
    const ky = L.knee[1] - L.hip[1];
    const kl = Math.hypot(kx, ky) || 1;
    ctx.fillStyle = boneC;
    ctx.strokeStyle = edgeC;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // it sits in front of the knee: perpendicular to the thigh, toward the head
    ctx.arc(V.X(L.knee[0] - (ky / kl) * 0.009), V.Y(L.knee[1] + (kx / kl) * 0.009), Math.max(1.5, 0.0045 * S), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // muscles
    const muscles = info.muscles;
    const n = muscles.length;
    for (let k = 0; k < n; k++) {
      const idx = side * n + k;
      const m = muscles[k];
      const a = frame.act[idx];
      const force = frame.force[idx];
      const blocked = frame.blocked[idx];
      const o0 = frame.off[idx];
      const o1 = frame.off[idx + 1];
      if (o1 - o0 < 2) continue;
      const flex = FLEXORS.has(m.id);
      const base = flex ? C.flex : C.ext;
      const lvl = Math.min(1, a * 1.6);
      const col = blocked ? C.faint : mix(mix(base, C.panel, 0.62), base, lvl);
      const width = Math.max(1.2, (0.0018 + 0.0016 * Math.sqrt(m.F0 / 50) + 0.004 * Math.min(1, force / m.F0)) * S);
      ctx.save();
      ctx.globalAlpha = alpha * (blocked ? 0.6 : 1);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (blocked) ctx.setLineDash([3, 3]);
      ctx.strokeStyle = col;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let p = o0; p < o1; p++) {
        const X = V.X(frame.path[p * 2]);
        const Y = V.Y(frame.path[p * 2 + 1]);
        if (p === o0) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
      }
      ctx.stroke();
      ctx.restore();
    }
    // joints
    ctx.fillStyle = boneC;
    ctx.strokeStyle = edgeC;
    ctx.lineWidth = 1;
    for (const j of [L.hip, L.knee, L.ankle, L.mtp]) {
      ctx.beginPath();
      ctx.arc(V.X(j[0]), V.Y(j[1]), Math.max(2, bw * 0.62), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // pads
    for (let p = side * 3; p < side * 3 + 3; p++) {
      const x = frame.pads[p * 4];
      const y = frame.pads[p * 4 + 1];
      const fn = frame.pads[p * 4 + 2];
      ctx.fillStyle = fn > 0.2 ? mix(C['bone-edge'], C.exc, Math.min(1, fn / 12)) : C['bone-edge'];
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.ellipse(V.X(x), V.Y(y) - 1, Math.max(2, 0.005 * S), Math.max(1.5, 0.003 * S), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // muscle names on the near leg, when there is room
    if (!far && !V.narrow) {
      ctx.save();
      ctx.font = `600 10.5px ${C.fontBody}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 0; k < n; k++) {
        const idx = side * n + k;
        const m = muscles[k];
        const o0 = frame.off[idx];
        const o1 = frame.off[idx + 1];
        if (o1 - o0 < 2) continue;
        // point a fraction along the path
        let total = 0;
        for (let p = o0 + 1; p < o1; p++) total += Math.hypot(frame.path[p * 2] - frame.path[p * 2 - 2], frame.path[p * 2 + 1] - frame.path[p * 2 - 1]);
        let want = total * (LABEL_AT[m.id] ?? 0.5);
        let px = frame.path[o0 * 2];
        let py = frame.path[o0 * 2 + 1];
        for (let p = o0 + 1; p < o1; p++) {
          const dx = frame.path[p * 2] - frame.path[p * 2 - 2];
          const dy = frame.path[p * 2 + 1] - frame.path[p * 2 - 1];
          const d = Math.hypot(dx, dy);
          if (want <= d) {
            px = frame.path[p * 2 - 2] + (dx * want) / (d || 1);
            py = frame.path[p * 2 - 1] + (dy * want) / (d || 1);
            break;
          }
          want -= d;
        }
        const a = frame.act[idx];
        if (a < 0.12) continue;
        const flex = FLEXORS.has(m.id);
        const label = m.short;
        const tw = ctx.measureText(label).width + 6;
        ctx.globalAlpha = Math.min(1, 0.4 + a * 2);
        ctx.fillStyle = flex ? C['flex-soft'] : C['ext-soft'];
        ctx.beginPath();
        ctx.roundRect(V.X(px) - tw / 2 + 10, V.Y(py) - 7, tw, 14, 4);
        ctx.fill();
        ctx.fillStyle = flex ? C['flex-ink'] : C['ext-ink'];
        ctx.fillText(label, V.X(px) + 10, V.Y(py) + 0.5);
      }
      ctx.restore();
    }
  }

  // body outline (fur), trunk skeleton, forelegs, head and tail
  function body(ctx, V, T, shoulder, frame) {
    const P = (a, b) => {
      const [x, y] = T(a, b);
      return [V.X(x), V.Y(y)];
    };
    const sway = Math.sin(t * 3.1) * 0.006;
    ctx.save();
    // tail
    ctx.strokeStyle = C['fur-edge'];
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, 0.014 * V.s);
    ctx.beginPath();
    let p = P(-0.02, 0.035);
    ctx.moveTo(p[0], p[1]);
    let c1 = P(-0.09, 0.05 + sway);
    let c2 = P(-0.16, -0.01 + sway);
    let e = P(-0.2, -0.09 + sway * 2);
    ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
    ctx.stroke();
    // trunk, neck and head as one outline
    ctx.fillStyle = C.fur;
    ctx.strokeStyle = C['fur-edge'];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const pts = [
      [-0.035, 0.03],
      [-0.01, 0.052],
      [0.06, 0.058],
      [0.15, 0.05],
      [0.24, 0.062],
      [0.3, 0.07],
      [0.35, 0.1],
      [0.38, 0.125],
      [0.42, 0.14],
      [0.46, 0.13],
      [0.49, 0.1],
      [0.48, 0.08],
      [0.44, 0.068],
      [0.39, 0.055],
      [0.34, 0.01],
      [0.3, -0.06],
      [0.25, -0.075],
      [0.17, -0.06],
      [0.09, -0.045],
      [0.03, -0.03],
      [-0.03, -0.01],
    ];
    const q = pts.map(([a, b]) => P(a, b));
    ctx.moveTo((q[0][0] + q[q.length - 1][0]) / 2, (q[0][1] + q[q.length - 1][1]) / 2);
    for (let i = 0; i < q.length; i++) {
      const nx = q[(i + 1) % q.length];
      ctx.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + nx[0]) / 2, (q[i][1] + nx[1]) / 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // ears
    ctx.beginPath();
    for (const [a0, a1, a2] of [
      [
        [0.415, 0.135],
        [0.425, 0.175],
        [0.445, 0.138],
      ],
      [
        [0.44, 0.134],
        [0.458, 0.168],
        [0.465, 0.125],
      ],
    ]) {
      const A = P(...a0);
      const B = P(...a1);
      const Cc = P(...a2);
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.lineTo(Cc[0], Cc[1]);
    }
    ctx.fill();
    ctx.stroke();
    // eye and nose
    ctx.fillStyle = C.muted;
    const eye = P(0.455, 0.112);
    ctx.beginPath();
    ctx.arc(eye[0], eye[1], Math.max(1.2, 0.0035 * V.s), 0, Math.PI * 2);
    ctx.fill();
    // forelegs, standing on the platform
    ctx.strokeStyle = C['fur-edge'];
    ctx.lineWidth = Math.max(4, 0.022 * V.s);
    for (const [dx, col] of [
      [0.018, mix(C.fur.startsWith('rgba') ? C['fur-edge'] : C.fur, C.panel, 0.4)],
      [0, C['fur-edge']],
    ]) {
      ctx.strokeStyle = col;
      const top = P(0.28 + dx, -0.03);
      const elbow = T(0.26 + dx, -0.09);
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(V.X(elbow[0]), V.Y(elbow[1]));
      ctx.lineTo(V.X(elbow[0] + 0.012), V.Y(0.004));
      ctx.stroke();
    }
    // spine and pelvis
    ctx.strokeStyle = rgba(C['bone-edge'], 0.8);
    ctx.lineWidth = Math.max(1.5, 0.004 * V.s);
    ctx.setLineDash([Math.max(2, 0.006 * V.s), Math.max(1.5, 0.003 * V.s)]);
    ctx.beginPath();
    const sp = [
      [-0.06, 0.03],
      [0.0, 0.038],
      [0.12, 0.04],
      [0.24, 0.045],
      [0.33, 0.07],
    ].map(([a, b]) => P(a, b));
    ctx.moveTo(sp[0][0], sp[0][1]);
    for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
    ctx.stroke();
    ctx.setLineDash([]);
    // pelvis: hip joint to iliac crest
    const pel = info.trunk;
    const dirA = frame.trunk - Math.PI + pel.pelvisAngle;
    const hipP = [frame.jx[1], frame.jy[1]];
    const crest = [hipP[0] + pel.pelvisLength * Math.cos(dirA), hipP[1] + pel.pelvisLength * Math.sin(dirA)];
    const isch = [hipP[0] - 0.025 * Math.cos(dirA), hipP[1] - 0.025 * Math.sin(dirA)];
    bone(ctx, V, isch, crest, Math.max(3, 0.009 * V.s), C.bone, C['bone-edge']);
    ctx.restore();
  }

  function forces(ctx, V, frame) {
    const scale = 0.0032; // m per N
    for (let side = 1; side >= 0; side--) {
      let fn = 0;
      let ft = 0;
      let x = 0;
      for (let p = side * 3; p < side * 3 + 3; p++) {
        const f = frame.pads[p * 4 + 2];
        fn += f;
        ft += frame.pads[p * 4 + 3];
        x += frame.pads[p * 4] * f;
      }
      if (fn < 0.5) continue;
      x /= fn;
      const x0 = V.X(x);
      const y0 = V.Y(0);
      const x1 = V.X(x + ft * scale);
      const y1 = V.Y(fn * scale);
      ctx.save();
      ctx.globalAlpha = side === 0 ? 0.95 : 0.45;
      ctx.strokeStyle = C.exc;
      ctx.fillStyle = C.exc;
      ctx.lineWidth = Math.max(2, 0.004 * V.s);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      const a = Math.atan2(y1 - y0, x1 - x0);
      const hs = Math.max(5, 0.012 * V.s);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - hs * Math.cos(a - 0.4), y1 - hs * Math.sin(a - 0.4));
      ctx.lineTo(x1 - hs * Math.cos(a + 0.4), y1 - hs * Math.sin(a + 0.4));
      ctx.closePath();
      ctx.fill();
      if (side === 0) {
        ctx.font = `600 11px ${C.fontMono}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${fn.toFixed(0)} N`, x1 + 6, y1);
      }
      ctx.restore();
    }
  }

  function arc(ctx, V, at, dirA, dirB, r, label, color) {
    const [x, y] = at;
    // canvas angles (y down)
    let a0 = Math.atan2(-(dirA[1] - y), dirA[0] - x);
    let a1 = Math.atan2(-(dirB[1] - y), dirB[0] - x);
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(V.X(x), V.Y(y), r, a0, a0 + d, d < 0);
    ctx.stroke();
    const mid = a0 + d / 2;
    const lx = V.X(x) + Math.cos(mid) * (r + 14);
    const ly = V.Y(y) + Math.sin(mid) * (r + 9);
    ctx.font = `600 11.5px ${C.fontMono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + 6;
    ctx.fillStyle = rgba(C.panel, 0.85);
    ctx.fillRect(lx - tw / 2, ly - 8, tw, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, lx, ly);
    ctx.restore();
  }

  function angles(ctx, V, frame, L, T) {
    const D = (n) => frame.ang[(frame.n - 1) * 8 + n];
    const r = Math.max(10, 0.018 * V.s);
    const pel = info.trunk;
    const dirA = frame.trunk - Math.PI + pel.pelvisAngle;
    const crest = [L.hip[0] + 0.05 * Math.cos(dirA), L.hip[1] + 0.05 * Math.sin(dirA)];
    arc(ctx, V, L.hip, crest, L.knee, r, `${D(0).toFixed(0)}°`, C.hip);
    arc(ctx, V, L.knee, L.hip, L.ankle, r, `${D(1).toFixed(0)}°`, C.knee);
    arc(ctx, V, L.ankle, L.knee, L.mtp, r, `${D(2).toFixed(0)}°`, C.ankle);
  }

  function overlays(ctx, V, frame, settings, T, legs, extra) {
    if (!settings) return;
    const hip = legs[0].hip;
    ctx.save();
    ctx.font = `600 11.5px ${C.fontBody}`;
    ctx.textBaseline = 'middle';
    // harness or frame from above
    if (settings.bws > 0 || settings.curare) {
      const [x, y] = T(0.02, 0.05);
      ctx.strokeStyle = C.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(V.X(x), 0);
      // spring
      const top = 14;
      ctx.lineTo(V.X(x), top);
      for (let k = 0; k < 6; k++) ctx.lineTo(V.X(x) + (k % 2 ? -5 : 5), top + 4 + k * 4);
      ctx.lineTo(V.X(x), top + 28);
      ctx.lineTo(V.X(x), V.Y(y));
      ctx.stroke();
      ctx.fillStyle = C.muted;
      ctx.fillText(settings.curare ? 'held in a frame' : `harness: ${Math.round(settings.bws * 100)} % of hind weight`, V.X(x) + 9, top + 14);
    }
    // a hip held still
    if (settings.hipHold !== null && settings.hipHold !== undefined) {
      const [kx, ky] = legs[0].knee;
      const mx = (hip[0] + kx) / 2;
      const my = (hip[1] + ky) / 2;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(V.X(mx) - 26, V.Y(my) - 26);
      ctx.lineTo(V.X(mx) - 6, V.Y(my) - 6);
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(V.X(mx) - 4, V.Y(my) - 4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillText(`hip held at ${settings.hipHold}°`, V.X(mx) - 30, V.Y(my) - 30);
      ctx.textAlign = 'left';
    }
    // spinal cut and cut roots
    if (settings.spinal) {
      const [a, b] = T(0.17, 0.065);
      const [c, d] = T(0.15, 0.015);
      ctx.strokeStyle = C.bad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(V.X(a), V.Y(b));
      ctx.lineTo(V.X(c), V.Y(d));
      ctx.stroke();
      ctx.fillStyle = C.bad;
      ctx.textAlign = 'center';
      ctx.fillText(settings.drug > 0 ? `spinal cut · drug ${Math.round(settings.drug * 100)} %` : 'spinal cut', V.X(a), V.Y(b) - 10);
      ctx.textAlign = 'left';
    }
    if (settings.deafferent) {
      const [a, b] = T(0.03, 0.06);
      ctx.fillStyle = C.bad;
      ctx.textAlign = 'center';
      ctx.fillText('dorsal roots cut', V.X(a), V.Y(b) - 10);
      ctx.textAlign = 'left';
    }
    // tap on the paw and shock to the nerve
    const now = frame.t;
    if (extra.tapAt !== undefined && now - extra.tapAt < 0.12 && now >= extra.tapAt) {
      const [x, y] = legs[0].mtp;
      ctx.strokeStyle = C.bad;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(V.X(x) + 22, V.Y(y) - 22);
      ctx.lineTo(V.X(x) + 5, V.Y(y) - 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(V.X(x) + 3, V.Y(y) - 3, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = C.bad;
      ctx.fillText('tap', V.X(x) + 24, V.Y(y) - 26);
    }
    if (extra.stimAt !== undefined && now >= extra.stimAt && now < extra.stimAt + (extra.stimFor ?? 0.3)) {
      const [x, y] = legs[0].knee;
      const [ax, ay] = legs[0].ankle;
      const mx = x + (ax - x) * 0.35 - 0.02;
      const my = y + (ay - y) * 0.35;
      ctx.fillStyle = C.warn;
      ctx.beginPath();
      const X = V.X(mx);
      const Y = V.Y(my);
      ctx.moveTo(X - 10, Y - 12);
      ctx.lineTo(X - 2, Y - 1);
      ctx.lineTo(X - 6, Y - 1);
      ctx.lineTo(X + 2, Y + 12);
      ctx.lineTo(X - 1, Y + 2);
      ctx.lineTo(X + 3, Y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillText('group I shocks', X - 12, Y - 10);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  return {
    draw,
    setColors,
    setInfo(i) {
      info = i;
    },
    flash,
  };
}

export { DEG };
