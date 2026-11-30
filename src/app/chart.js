// The step-cycle chart, laid out like Kandel's Figure 33-4 (after Engberg
// and Lundberg 1969): the phases F, E1, E2, E3 on top, the hip, knee and
// ankle angles under them, then the electrical activity (EMG) of the flexors
// (yellow) and the extensors (blue).
//
// Live: the last seconds of the run scroll from right to left, raw EMG as an
// electrode records it. Average step: the last steps of one leg stretched to
// the same length and averaged, EMG rectified and smoothed, as in the figure.

import { rgba } from './colors.js';
import { fitCanvas } from './colors.js';

// rows in the order of the figure; the last one is not in the figure
const ROWS = [
  { m: 0, label: 'IP', group: 'flex' },
  { m: 1, label: 'Sart m', group: 'flex' },
  { m: 2, label: 'Sart a', group: 'flex' },
  { m: 5, label: 'ST/PB', group: 'flex' },
  { m: 7, label: 'TA', group: 'flex' },
  { m: 4, label: 'VL/VM/VI', group: 'ext' },
  { m: 3, label: 'RF', group: 'ext' },
  { m: 8, label: 'LG/MG', group: 'ext' },
  { m: 9, label: 'SOL', group: 'ext' },
  { m: 6, label: 'BFA/SM', group: 'ext' },
];
export const CHART_ROWS = ROWS;

const PHASES = ['F', 'E1', 'E2', 'E3'];
const LIVE_WINDOW = 1.6; // s
const A_LO = 40;
const A_HI = 180;

export function createChart(canvas, { colors }) {
  let C = colors;
  let mode = 'live';
  let side = 0;
  let curare = false;
  let lastAvg = null;

  function setColors(c) {
    C = c;
  }

  function layout(w) {
    const narrow = w < 520;
    const labelW = narrow ? 62 : 78;
    const right = narrow ? 8 : 14;
    const rowH = narrow ? 19 : 22;
    const L = {
      w,
      x0: labelW,
      x1: w - right,
      phaseY: 6,
      phaseH: 20,
      angY: 34,
      angH: narrow ? 104 : 124,
      rowH,
      narrow,
    };
    L.emgY = L.angY + L.angH + 12;
    // two group headers of 15 px
    L.rowsY = [];
    let y = L.emgY;
    ROWS.forEach((r, k) => {
      if (k === 0 || ROWS[k - 1].group !== r.group) y += 15;
      L.rowsY.push(y);
      y += rowH;
    });
    L.axisY = y + 6;
    L.h = L.axisY + 26;
    return L;
  }

  // the height the canvas needs at a width
  function height(w) {
    return layout(w).h;
  }

  function frameBox(ctx, L) {
    ctx.fillStyle = C['chart-bg'];
    ctx.fillRect(0, 0, L.w, L.h);
  }

  function labels(ctx, L) {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 10.5px ${C.fontBody}`;
    ctx.fillStyle = C.muted;
    ctx.fillText('PHASE', 8, L.phaseY + L.phaseH / 2);
    ctx.fillText('ANGLES', 8, L.angY + 8);
    // joint legend under ANGLES
    ctx.font = `500 11.5px ${C.fontBody}`;
    const js = [
      ['Hip', C.hip],
      ['Knee', C.knee],
      ['Ankle', C.ankle],
    ];
    js.forEach(([n, col], k) => {
      const y = L.angY + 26 + k * 16;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(20, y);
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.fillText(n, 24, y);
    });
    // EMG row labels and group headers
    ROWS.forEach((r, k) => {
      const y = L.rowsY[k];
      if (k === 0 || ROWS[k - 1].group !== r.group) {
        ctx.font = `600 10.5px ${C.fontBody}`;
        ctx.fillStyle = r.group === 'flex' ? C['flex-ink'] : C['ext-ink'];
        const t = r.group === 'flex' ? 'FLEXORS' : 'EXTENSORS';
        ctx.fillText(curare ? `${t} · nerve` : t, 8, y - 8);
      }
      ctx.font = `500 12px ${C.fontMono}`;
      ctx.fillStyle = r.m === 6 ? C.faint : C.ink;
      ctx.fillText(r.label, 8, y + L.rowH / 2);
    });
  }

  function angleGrid(ctx, L) {
    const Y = (a) => L.angY + L.angH - ((a - A_LO) / (A_HI - A_LO)) * L.angH;
    ctx.strokeStyle = C['chart-grid'];
    ctx.lineWidth = 1;
    ctx.font = `500 10px ${C.fontMono}`;
    ctx.fillStyle = C.faint;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    for (const a of [60, 90, 120, 150, 180]) {
      const y = Math.round(Y(a)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(L.x0, y);
      ctx.lineTo(L.x1, y);
      ctx.stroke();
      // tick labels inside the plot, at its right edge
      if (!L.narrow || a % 60 === 0) ctx.fillText(`${a}°`, L.x1 - 2, y - 1);
    }
    ctx.textAlign = 'left';
    return Y;
  }

  function rowBase(ctx, L) {
    ctx.strokeStyle = C['chart-grid'];
    ctx.lineWidth = 1;
    ROWS.forEach((r, k) => {
      const y = Math.round(L.rowsY[k] + L.rowH - 2) + 0.5;
      ctx.beginPath();
      ctx.moveTo(L.x0, y);
      ctx.lineTo(L.x1, y);
      ctx.stroke();
    });
  }

  // phase band from a list of runs [{a, b, p}] in pixels
  function phaseBand(ctx, L, runs) {
    for (const r of runs) {
      const swing = r.p < 2;
      ctx.fillStyle = swing ? C.swing : C.stance;
      ctx.fillRect(r.a, L.phaseY, r.b - r.a, L.phaseH);
      if (r.b - r.a > 18) {
        ctx.fillStyle = C.ink;
        ctx.font = `600 11px ${C.fontMono}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(PHASES[r.p], (r.a + r.b) / 2, L.phaseY + L.phaseH / 2 + 0.5);
      }
    }
    ctx.textAlign = 'left';
    // boundaries as dashed lines down the whole chart
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(C.ink, 0.28);
    ctx.lineWidth = 1;
    for (let k = 1; k < runs.length; k++) {
      const x = Math.round(runs[k].a) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, L.phaseY + L.phaseH);
      ctx.lineTo(x, L.axisY - 4);
      ctx.stroke();
    }
    ctx.restore();
    // swing and stance bars at the bottom, as in the figure
    for (const r of runs) {
      ctx.fillStyle = r.p < 2 ? C['flex-ink'] : C['ext-ink'];
      ctx.fillRect(r.a, L.axisY - 2, r.b - r.a, 4);
    }
  }

  function scaleBar(ctx, L, pxPerS, text) {
    const len = 0.1 * pxPerS;
    const x1 = L.x1;
    const x0 = x1 - len;
    const y = L.axisY + 15;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y - 3);
    ctx.lineTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.lineTo(x1, y - 3);
    ctx.stroke();
    ctx.fillStyle = C.muted;
    ctx.font = `500 11px ${C.fontMono}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0.1 s', x0 - 6, y - 1);
    ctx.textAlign = 'left';
    if (text) ctx.fillText(text, L.x0, y - 1);
  }

  function empty(ctx, L, text) {
    ctx.fillStyle = C.muted;
    ctx.font = `500 13px ${C.fontBody}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, (L.x0 + L.x1) / 2, L.angY + L.angH / 2);
    ctx.textAlign = 'left';
  }

  // ---------------------------------------------------------------- live
  function drawLive(ctx, L, tr) {
    if (!tr || tr.total < 4) {
      empty(ctx, L, 'Waiting for the first steps…');
      return;
    }
    const W = LIVE_WINDOW;
    const tEnd = tr.tEnd;
    const t0 = tEnd - W;
    const pw = L.x1 - L.x0;
    const pxPerS = pw / W;
    const X = (t) => L.x0 + (t - t0) * pxPerS;
    const jFirst = tr.first;
    // phase runs
    const runs = [];
    for (let px = 0; px < pw; px++) {
      const t = t0 + ((px + 0.5) / pw) * W;
      if (!tr.has(t)) continue;
      const p = tr.phase(tr.index(t), side);
      const last = runs[runs.length - 1];
      if (last && last.p === p && last.b === L.x0 + px) last.b = L.x0 + px + 1;
      else runs.push({ a: L.x0 + px, b: L.x0 + px + 1, p });
    }
    phaseBand(ctx, L, runs);
    const Y = angleGrid(ctx, L);
    rowBase(ctx, L);
    // angles
    const jc = [C.hip, C.knee, C.ankle];
    for (let q = 0; q < 3; q++) {
      ctx.strokeStyle = jc[q];
      ctx.lineWidth = 2;
      ctx.beginPath();
      let on = false;
      for (let px = 0; px <= pw; px += 1) {
        const t = t0 + (px / pw) * W;
        if (!tr.has(t)) {
          on = false;
          continue;
        }
        const a = tr.a(tr.index(t), side, q);
        const y = Y(Math.max(A_LO, Math.min(A_HI, a)));
        if (on) ctx.lineTo(L.x0 + px, y);
        else ctx.moveTo(L.x0 + px, y);
        on = true;
      }
      ctx.stroke();
    }
    // EMG: per pixel column, the min and max of the raw signal
    const j0 = Math.max(jFirst, tr.index(t0));
    const j1 = tr.total - 1;
    const scale = new Float64Array(ROWS.length);
    let top = 0;
    ROWS.forEach((r, k) => {
      let mx = 0;
      for (let j = j0; j <= j1; j++) {
        const v = Math.abs(tr.e(j, side, r.m));
        if (v > mx) mx = v;
      }
      scale[k] = mx;
      if (mx > top) top = mx;
    });
    ROWS.forEach((r, k) => {
      const s = Math.max(scale[k], top * 0.15, 1e-9);
      const mid = L.rowsY[k] + L.rowH / 2 - 1;
      const half = L.rowH / 2 - 2;
      ctx.strokeStyle = r.group === 'flex' ? C['flex-ink'] : C['ext-ink'];
      ctx.lineWidth = 1;
      ctx.beginPath();
      let j = j0;
      for (let px = 0; px < pw; px++) {
        const tA = t0 + (px / pw) * W;
        const tB = t0 + ((px + 1) / pw) * W;
        if (tB < tr.time(jFirst)) continue;
        const jb = Math.min(j1, tr.index(tB));
        let lo = 0;
        let hi = 0;
        for (j = Math.max(j0, tr.index(tA)); j <= jb; j++) {
          const v = tr.e(j, side, r.m);
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        if (hi - lo < 1e-12) continue;
        const x = L.x0 + px + 0.5;
        ctx.moveTo(x, mid - (hi / s) * half);
        ctx.lineTo(x, mid - (lo / s) * half + 0.5);
      }
      ctx.stroke();
    });
    // the present moment
    ctx.strokeStyle = rgba(C.accent, 0.7);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(X(tEnd) - 0.5, L.phaseY);
    ctx.lineTo(X(tEnd) - 0.5, L.axisY + 2);
    ctx.stroke();
    scaleBar(ctx, L, pxPerS, L.narrow ? '' : 'now →');
  }

  // ---------------------------------------------------------------- average
  function drawAverage(ctx, L, avg) {
    if (!avg) {
      empty(ctx, L, 'Average step: waiting for complete steps…');
      return;
    }
    const pw = L.x1 - L.x0;
    const X = (u) => L.x0 + u * pw;
    const ph = avg.phases;
    const cuts = [0, ph.e1, ph.td, ph.e3, 1];
    const runs = [];
    for (let k = 0; k < 4; k++) if (cuts[k + 1] > cuts[k]) runs.push({ a: X(cuts[k]), b: X(cuts[k + 1]), p: k });
    phaseBand(ctx, L, runs);
    const Y = angleGrid(ctx, L);
    rowBase(ctx, L);
    const bins = avg.ang[0].length;
    const jc = [C.hip, C.knee, C.ankle];
    for (let q = 0; q < 3; q++) {
      // dots, as in the figure
      ctx.fillStyle = jc[q];
      for (let b = 0; b < bins; b += L.narrow ? 2 : 1) {
        const a = avg.ang[q][b];
        ctx.beginPath();
        ctx.arc(X((b + 0.5) / bins), Y(Math.max(A_LO, Math.min(A_HI, a))), L.narrow ? 1.9 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    let top = 0;
    const mx = ROWS.map((r) => {
      let m = 0;
      for (let b = 0; b < bins; b++) m = Math.max(m, avg.env[r.m][b]);
      top = Math.max(top, m);
      return m;
    });
    ROWS.forEach((r, k) => {
      const s = Math.max(mx[k], top * 0.15, 1e-9);
      const base = L.rowsY[k] + L.rowH - 2;
      const hgt = L.rowH - 3;
      ctx.beginPath();
      ctx.moveTo(X(0), base);
      for (let b = 0; b < bins; b++) ctx.lineTo(X((b + 0.5) / bins), base - (avg.env[r.m][b] / s) * hgt);
      ctx.lineTo(X(1), base);
      ctx.closePath();
      ctx.fillStyle = r.group === 'flex' ? C.flex : C.ext;
      ctx.globalAlpha = r.m === 6 ? 0.55 : 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = r.group === 'flex' ? C['flex-ink'] : C['ext-ink'];
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    scaleBar(ctx, L, pw / avg.cycle, L.narrow ? '' : `${avg.n} steps · ${avg.cycle.toFixed(2)} s each`);
  }

  function draw(tr, { key } = {}) {
    const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 600;
    const L = layout(w);
    const { ctx } = fitCanvas(canvas, L.h);
    frameBox(ctx, L);
    labels(ctx, L);
    if (mode === 'live') drawLive(ctx, L, tr);
    else {
      lastAvg = tr ? tr.average(side, key) : null;
      drawAverage(ctx, L, lastAvg);
    }
  }

  return {
    draw,
    height,
    setColors,
    setMode(m) {
      mode = m;
    },
    setSide(s) {
      side = s;
    },
    setCurare(on) {
      curare = !!on;
    },
    get mode() {
      return mode;
    },
    get side() {
      return side;
    },
    get average() {
      return lastAvg;
    },
  };
}
