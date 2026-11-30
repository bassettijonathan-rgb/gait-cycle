// The left leg's locomotor network as a wiring diagram. Each circle is a
// population of neurons and glows with its activity in the latest frame;
// lines carry excitation (arrow) or inhibition (dot). Tap a circle to read
// what it does.

import { fitCanvas, mix, rgba } from './colors.js';

// x in 0..1 of the width, y in 0..1 of the height
const NODES = [
  { id: 'BS.F', x: 0.3, y: 0.06, tone: 'accent', label: 'Drive F', name: 'Brainstem drive to RG-F', text: 'From the mesencephalic locomotor region through reticulospinal neurons. More drive, faster stepping: here it follows the belt speed.' },
  { id: 'BS.M', x: 0.5, y: 0.06, tone: 'accent', label: 'Monoamines', name: 'Monoamines from the brainstem', text: 'Noradrenaline and serotonin. They set the gain of the relays that carry the senses to the rhythm generator. A spinal cut removes them; clonidine or L-DOPA can stand in.' },
  { id: 'BS.E', x: 0.7, y: 0.06, tone: 'accent', label: 'Drive E', name: 'Brainstem drive to RG-E', text: 'A steady drive that keeps the extensor half-centre ready to fire.' },
  { id: 'HipIN', x: 0.06, y: 0.4, tone: 'exc', label: 'Hip IN', name: 'Hip interneuron', text: 'Excited by the hip flexor\'s spindles, which stretch as the hip extends late in stance. It excites the flexor half-centre: the hip-angle signal that ends stance (Grillner & Rossignol 1978).' },
  { id: 'RGF', x: 0.27, y: 0.29, tone: 'flex', label: 'RG-F', name: 'Rhythm generator, flexor half-centre', text: 'Neurons with a persistent sodium current: they can burst on their own, then tire. While it fires, the leg swings.' },
  { id: 'InF', x: 0.43, y: 0.21, tone: 'inh', label: 'In-F', name: 'Flexor half-centre\'s inhibitory interneuron', text: 'During swing it silences the extensor half-centre and the extensor motor neurons.' },
  { id: 'InE', x: 0.57, y: 0.37, tone: 'inh', label: 'In-E', name: 'Extensor half-centre\'s inhibitory interneuron', text: 'During stance it silences the flexor half-centre and the swing muscles. Load on the leg excites it too, so a loaded leg cannot start to swing.' },
  { id: 'RGE', x: 0.73, y: 0.29, tone: 'ext', label: 'RG-E', name: 'Rhythm generator, extensor half-centre', text: 'Active through stance. Load on the leg excites it.' },
  { id: 'LoadIN', x: 0.94, y: 0.4, tone: 'exc', label: 'Load IN', name: 'Load interneuron', text: 'Excited by the paw pads and the extensors\' tendon organs (Ib). While the leg carries weight it keeps stance going (Duysens & Pearson 1980).' },
  { id: 'CIN', x: 0.14, y: 0.13, tone: 'inh', label: 'CIN', name: 'Commissural interneuron', text: 'Its axon crosses the midline. It inhibits the right leg\'s flexor half-centre while this leg swings, so the two legs alternate.' },
  { id: 'PFF', x: 0.22, y: 0.53, tone: 'flex', label: 'PF-F', name: 'Pattern formation, flexor', text: 'Relays the rhythm to the flexors for the whole swing.' },
  { id: 'PFLO', x: 0.37, y: 0.53, tone: 'flex', label: 'PF-LO', name: 'Lift-off unit', text: 'Bursts at the start of swing (phase F) and fades: it bends the knee and ankle (ST, TA, Sart m) to lift the paw.' },
  { id: 'InLO', x: 0.5, y: 0.53, tone: 'inh', label: 'In-LO', name: 'Lift-off unit\'s interneuron', text: 'Holds off the touch-down unit and the extensor motor neurons in early swing.' },
  { id: 'PFTD', x: 0.63, y: 0.53, tone: 'ext', label: 'PF-TD', name: 'Touch-down unit', text: 'Takes over late in swing (E1) when In-LO lets go: it starts the knee and ankle extensors before the paw lands.' },
  { id: 'PFE', x: 0.78, y: 0.53, tone: 'ext', label: 'PF-E', name: 'Pattern formation, extensor', text: 'Relays the rhythm to the extensors for the whole stance.' },
  { id: 'aff.hip', x: 0.03, y: 0.93, tone: 'sens', label: 'IP Ia/II', group: ['Ia.IP', 'II.IP'], name: 'Hip flexor spindles (Ia, II)', text: 'Stretch receptors in iliopsoas. They fire more and more as the hip extends.' },
  { id: 'aff.all', x: 0.3, y: 0.93, tone: 'sens', label: 'Ia/II', group: 'Ia/II', name: 'Spindles of every muscle (Ia, II)', text: 'Each muscle\'s spindles excite its own motor neurons (the stretch reflex) and, through Ia interneurons, inhibit its antagonists.' },
  { id: 'Tap', x: 0.55, y: 0.93, tone: 'sens', label: 'Paw top', name: 'Touch on the top of the paw', text: 'An obstacle hitting the paw. In swing it lifts the leg higher (the stumbling corrective reaction); in stance it strengthens extension. The phase decides through two gates.' },
  { id: 'aff.ib', x: 0.8, y: 0.93, tone: 'sens', label: 'Ib', group: ['Ib.GA', 'Ib.SOL', 'Ib.VA'], name: 'Tendon organs (Ib) of GA, SOL and the vasti', text: 'Force sensors. In walking they excite their own motor neurons (positive force feedback) and the load interneuron.' },
  { id: 'Skin', x: 0.97, y: 0.93, tone: 'sens', label: 'Pads', name: 'Paw pads', text: 'Pressure under the paw: the load signal.' },
];

const MN_ORDER = ['IP', 'SAm', 'SAa', 'ST', 'TA', 'VA', 'RF', 'BF', 'GA', 'SOL'];
const MN_LABEL = { IP: 'IP', SAm: 'Sm', SAa: 'Sa', ST: 'ST', TA: 'TA', VA: 'VA', RF: 'RF', BF: 'BF', GA: 'GA', SOL: 'SOL' };
const FLEX = new Set(['IP', 'SAm', 'SAa', 'ST', 'TA']);

// lines drawn: [from, to, sign]; MN.* stands for groups of motor neurons
const EDGES = [
  ['BS.F', 'RGF', 1],
  ['BS.E', 'RGE', 1],
  ['BS.M', 'HipIN', 0.5],
  ['BS.M', 'LoadIN', 0.5],
  ['RGF', 'InF', 1],
  ['RGE', 'InE', 1],
  ['InF', 'RGE', -1],
  ['InE', 'RGF', -1],
  ['RGF', 'CIN', 1],
  ['RGF', 'PFF', 1],
  ['RGF', 'PFLO', 1],
  ['RGF', 'PFTD', 1],
  ['RGE', 'PFE', 1],
  ['PFLO', 'InLO', 1],
  ['InLO', 'PFTD', -1],
  ['HipIN', 'RGF', 1],
  ['LoadIN', 'RGE', 1],
  ['LoadIN', 'InE', 1],
  ['aff.hip', 'HipIN', 1, -1],
  ['Skin', 'LoadIN', 1, 1],
  ['aff.ib', 'LoadIN', 1, 1],
];

export function createCircuit(canvas, tipEl, { colors, info }) {
  let C = colors;
  let I = info;
  let nodes = [];
  let mns = [];
  let selected = null;
  let lastF = null;
  let geo = null;

  function setColors(c) {
    C = c;
  }

  function idx(id) {
    return I.pops.findIndex((p) => p.id === id);
  }

  function setInfo(info2) {
    I = info2;
    nodes = NODES.map((n) => {
      const ids = n.group === 'Ia/II' ? I.pops.filter((p) => p.side === 'L' && /^L\.(Ia|II)\./.test(p.id)).map((p) => p.id) : n.group ? n.group.map((g) => `L.${g}`) : [n.id.startsWith('BS.') ? n.id : `L.${n.id}`];
      return { ...n, ix: ids.map(idx).filter((i) => i >= 0) };
    });
    const mDesc = Object.fromEntries(I.muscles.map((m) => [m.id, m]));
    mns = MN_ORDER.map((m, k) => ({
      id: `MN.${m}`,
      muscle: m,
      x: 0.13 + (k * 0.72) / 9,
      y: 0.73,
      tone: FLEX.has(m) ? 'flex' : 'ext',
      label: MN_LABEL[m],
      name: `${mDesc[m]?.name ?? m}: motor neurons`,
      text: `It ${mDesc[m]?.actions ?? ''}. Driven by the pattern formation units and its own spindles; held down by Renshaw cells, by the antagonists' Ia interneurons and by the half-centre of the other phase.`,
      ix: [idx(`L.MN.${m}`)],
    }));
  }

  // value 0..1 of a node in the frame
  function value(n, f) {
    if (!f || !n.ix.length) return 0;
    let s = 0;
    for (const i of n.ix) s += f[i];
    const v = s / n.ix.length;
    return Math.max(0, Math.min(1, n.id === 'aff.all' || n.id === 'aff.hip' || n.id === 'aff.ib' || n.id === 'Skin' ? v / 1.5 : v));
  }

  function toneColor(t) {
    return t === 'flex' ? C.flex : t === 'ext' ? C.ext : t === 'inh' ? C.inh : t === 'exc' ? C.exc : t === 'sens' ? C.sens : C.accent;
  }

  function height(w) {
    return w < 520 ? 380 : 400;
  }

  function place(w, h) {
    const padX = w < 520 ? 22 : 34;
    const top = 26;
    const bottom = 28;
    const P = (n) => [padX + n.x * (w - 2 * padX), top + n.y * (h - top - bottom)];
    const r = w < 520 ? 11 : 14;
    return { P, r, w, h };
  }

  // a straight line, or a curve bowed toward the side `bow` (-1 left, 1 right)
  function arrow(ctx, a, b, r, sign, col, alpha, width, bow = 0) {
    let c = null;
    if (bow) c = [bow < 0 ? Math.min(a[0], b[0]) - 18 : Math.max(a[0], b[0]) + 18, (a[1] + b[1]) / 2];
    const from = c ?? b;
    const to = c ?? a;
    let dx = from[0] - a[0];
    let dy = from[1] - a[1];
    let d = Math.hypot(dx, dy) || 1;
    const s = [a[0] + (dx / d) * r, a[1] + (dy / d) * r];
    dx = b[0] - to[0];
    dy = b[1] - to[1];
    d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const e = [b[0] - ux * (r + 2), b[1] - uy * (r + 2)];
    ctx.strokeStyle = rgba(col, alpha);
    ctx.fillStyle = rgba(col, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(s[0], s[1]);
    if (c) ctx.quadraticCurveTo(c[0], c[1], e[0], e[1]);
    else ctx.lineTo(e[0], e[1]);
    ctx.stroke();
    if (sign > 0) {
      const h = 6;
      ctx.beginPath();
      ctx.moveTo(e[0], e[1]);
      ctx.lineTo(e[0] - ux * h - uy * h * 0.55, e[1] - uy * h + ux * h * 0.55);
      ctx.lineTo(e[0] - ux * h + uy * h * 0.55, e[1] - uy * h - ux * h * 0.55);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(e[0], e[1], 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function circle(ctx, n, p, r, v, f) {
    const col = toneColor(n.tone);
    if (v > 0.25) {
      ctx.save();
      ctx.shadowColor = rgba(col, 0.9);
      ctx.shadowBlur = 6 + 14 * v;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fillStyle = mix(C.panel, col, 0.2 + 0.8 * v);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
    ctx.fillStyle = mix(C.panel, col, 0.12 + 0.88 * v);
    ctx.fill();
    ctx.lineWidth = selected === n.id ? 3 : 1.5;
    ctx.strokeStyle = selected === n.id ? C.ink : col;
    ctx.stroke();
    // label under the circle
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${r < 13 ? 10.5 : 11.5}px ${C.fontMono}`;
    ctx.fillText(n.label, p[0], p[1] + r + 3);
    if (f && n.blocked) {
      ctx.strokeStyle = C.bad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p[0] - r * 0.7, p[1] - r * 0.7);
      ctx.lineTo(p[0] + r * 0.7, p[1] + r * 0.7);
      ctx.stroke();
    }
  }

  function draw(frame, settings = {}) {
    const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 600;
    const h = height(w);
    const { ctx } = fitCanvas(canvas, h);
    geo = place(w, h);
    const { P, r } = geo;
    ctx.fillStyle = C['chart-bg'];
    ctx.fillRect(0, 0, w, h);
    if (!nodes.length) return;
    const f = frame?.f ?? lastF;
    if (frame?.f) lastF = frame.f;
    const all = [...nodes, ...mns];
    const byId = Object.fromEntries(all.map((n) => [n.id, n]));
    const val = (n) => value(n, f);
    // bands
    ctx.font = `600 10.5px ${C.fontBody}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const band = (y, t) => {
      const yy = P({ x: 0, y })[1];
      ctx.fillText(t, 6, yy - r - 9);
    };
    band(0.06, settings.spinal ? 'BRAINSTEM · CUT OFF' : 'BRAINSTEM');
    band(0.73, 'MOTOR NEURONS');
    band(0.93, settings.deafferent ? 'SENSES · DORSAL ROOTS CUT' : 'SENSES');
    // spinal cut: a red line under the brainstem
    if (settings.spinal) {
      const y = (P({ x: 0, y: 0.06 })[1] + P({ x: 0, y: 0.13 })[1]) / 2 + 2;
      ctx.strokeStyle = C.bad;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // edges among nodes
    for (const [a, b, sign, bow] of EDGES) {
      const na = byId[a];
      const nb = byId[b];
      if (!na || !nb) continue;
      const v = val(na);
      const col = sign > 0 ? C.exc : C.inh;
      arrow(ctx, P(na), P(nb), r, sign, sign === 0.5 ? C.accent : col, 0.18 + 0.7 * v, 1 + 2 * v, bow ?? 0);
    }
    // crossing the midline: this CIN to the right leg, the right CIN to here
    {
      ctx.fillStyle = C.faint;
      ctx.font = `500 10px ${C.fontBody}`;
      ctx.textAlign = 'left';
      const pc = P(byId.CIN);
      const vc = val(byId.CIN);
      arrow(ctx, pc, [2, pc[1]], r, -1, C.inh, 0.18 + 0.7 * vc, 1 + 2 * vc);
      ctx.textBaseline = 'bottom';
      ctx.fillText('to the right leg', 4, pc[1] - 5);
      const p = P(byId.RGF);
      const from = [2, pc[1] + 18];
      const fR = f ? f[idx('R.CIN')] ?? 0 : 0;
      arrow(ctx, from, p, 0, -1, C.inh, 0.18 + 0.7 * fR, 1 + 2 * fR);
      ctx.textBaseline = 'top';
      ctx.fillText('from the right CIN', 4, from[1] + 5);
    }
    // pattern formation onto motor neurons, one line per unit and muscle
    const w2 = I.edges;
    const pfIds = ['PFF', 'PFLO', 'PFTD', 'PFE'];
    for (const pf of pfIds) {
      const src = byId[pf];
      const si = idx(`L.${pf}`);
      const v = val(src);
      for (const mn of mns) {
        const ti = mn.ix[0];
        const e = w2.find((x) => x.from === si && x.to === ti);
        if (!e || e.w < 0.1) continue;
        arrow(ctx, P(src), P(mn), r, 1, pf === 'PFF' || pf === 'PFLO' ? C['flex-ink'] : C['ext-ink'], 0.08 + 0.55 * v, 0.8 + 1.6 * v);
      }
    }
    // In-F onto extensor motor neurons, In-E onto swing ones: one bundle each
    {
      const inF = byId.InF;
      const inE = byId.InE;
      const vF = val(inF);
      const vE = val(inE);
      const pE = P(mns[7]);
      const pF = P(mns[2]);
      arrow(ctx, P(inF), [pE[0], pE[1] - r - 8], r, -1, C.inh, 0.1 + 0.6 * vF, 1 + 1.5 * vF);
      arrow(ctx, P(inE), [pF[0], pF[1] - r - 8], r, -1, C.inh, 0.1 + 0.6 * vE, 1 + 1.5 * vE);
    }
    // spindles onto every motor neuron; tendon organs onto VA, GA, SOL
    {
      const s = byId['aff.all'];
      const v = val(s);
      const ps = P(s);
      for (const mn of mns) arrow(ctx, ps, P(mn), r, 1, C.sens, 0.06 + 0.4 * v, 0.8 + v);
      const ib = byId['aff.ib'];
      const vb = val(ib);
      for (const m of ['VA', 'GA', 'SOL']) arrow(ctx, P(ib), P(mns.find((x) => x.muscle === m)), r, 1, C.sens, 0.08 + 0.5 * vb, 0.8 + 1.2 * vb);
      // the tap goes to flexors in swing and to extensors in stance (gated)
      const tp = byId.Tap;
      const vt = val(tp);
      if (vt > 0.01) {
        for (const m of ['ST', 'SAm', 'IP', 'TA', 'VA', 'GA', 'SOL']) arrow(ctx, P(tp), P(mns.find((x) => x.muscle === m)), r, 1, C.sens, 0.5 * vt, 1.5);
      }
    }
    // the two layers of the generator, labelled in the middle of their rows
    {
      ctx.font = `600 10.5px ${C.fontBody}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tag = (x, y, t) => {
        const [px, py] = P({ x, y });
        const tw = ctx.measureText(t).width + 10;
        ctx.fillStyle = rgba(C['chart-bg'], 0.9);
        ctx.fillRect(px - tw / 2, py - 8, tw, 16);
        ctx.fillStyle = C.muted;
        ctx.fillText(t, px, py);
      };
      tag(0.5, 0.29, 'RHYTHM GENERATOR');
      tag(0.5, 0.445, 'PATTERN FORMATION');
      ctx.textAlign = 'left';
    }
    // circles last
    for (const n of all) {
      const v = val(n);
      const blocked = n.muscle && frame?.blocked ? frame.blocked[I.muscles.findIndex((m) => m.id === n.muscle)] : false;
      circle(ctx, { ...n, blocked }, P(n), n.id.startsWith('MN.') ? r * 0.92 : r, v, frame);
    }
    if (selected) showTip(byId[selected], f);
  }

  function pick(x, y, slop = 6) {
    if (!geo) return null;
    let best = null;
    let bd = Infinity;
    for (const n of [...nodes, ...mns]) {
      const p = geo.P(n);
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < geo.r + slop && d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  function showTip(n, f) {
    if (!n || !geo) {
      tipEl.hidden = true;
      return;
    }
    const p = geo.P(n);
    const v = value(n, f);
    tipEl.innerHTML = `<b>${n.name}</b><br>${n.text}<br><span class="mono">activity ${Math.round(v * 100)} %</span>`;
    const w = geo.w;
    tipEl.style.left = `${Math.max(140, Math.min(w - 140, p[0]))}px`;
    tipEl.style.top = `${p[1] - geo.r}px`;
    tipEl.hidden = false;
  }

  canvas.addEventListener('click', (e) => {
    const rc = canvas.getBoundingClientRect();
    const n = pick(e.clientX - rc.left, e.clientY - rc.top, e.pointerType === 'touch' ? 14 : 6);
    selected = n && n.id !== selected ? n.id : null;
    if (!selected) tipEl.hidden = true;
    draw(null, lastSettings);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const rc = canvas.getBoundingClientRect();
    const n = pick(e.clientX - rc.left, e.clientY - rc.top);
    canvas.style.cursor = n ? 'pointer' : 'default';
  });

  let lastSettings = {};
  if (info) setInfo(info);

  return {
    draw(frame, settings) {
      lastSettings = settings ?? lastSettings;
      draw(frame, lastSettings);
    },
    height,
    setColors,
    setInfo,
    select(id) {
      selected = id;
    },
  };
}
