// The page: runs the simulation in a worker, plays it back at the chosen
// speed, draws the treadmill, the step-cycle chart and the spinal network,
// and wires up the controls and the side panels.

import { createHost } from './host.js';
import { createStage } from './stage.js';
import { createChart } from './chart.js';
import { createCircuit } from './circuit.js';
import { readColors, onThemeChange } from './colors.js';
import { Traces } from './traces.js';
import { createNarrator } from './narrator.js';
import { createLearn } from './learn.js';
import { createLab } from './lab.js';
import { createJoints } from './joints.js';
import { createChecks } from './checks.js';
import { createGlossary } from './glossary.js';

const $ = (id) => document.getElementById(id);

const ICONS = {
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>',
  restart: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5a5.5 5.5 0 1 1-5.2 3.7l1.4.5A4 4 0 1 0 8 4v2L4.5 3.2 8 .5z"/></svg>',
};

const RATE_TEXT = { 1: 'real time', 0.5: 'half speed', 0.25: 'quarter speed', 0.1: 'ten times slower' };

// settings that change the gait: steps taken before and after belong to
// different averages
const GAIT_KEYS = ['speed', 'split', 'splitL', 'splitR', 'bws', 'curare', 'block', 'deafferent', 'spinal', 'drug', 'hipHold'];

function main() {
  let colors = readColors();
  const listeners = {};
  const emit = (ev, data) => (listeners[ev] ?? []).forEach((fn) => fn(data));

  const state = {
    ready: false,
    info: null,
    settings: {},
    frame: null,
    playing: true,
    rate: 0.5,
    key: 0, // gait settings version
    tapAt: undefined,
    stimAt: undefined,
    stimFor: 0.3,
    fallen: false,
    resetting: false,
  };
  const traces = new Traces(14);

  const stage = createStage($('stage'), { colors, info: null });
  const chart = createChart($('chart'), { colors });
  const circuit = createCircuit($('circuit'), $('circuit-tip'), { colors, info: null });

  // ---------------------------------------------------------------- host
  let pending = false;
  let reqSent = 0;
  let throughput = 1; // simulated s per wall-clock s, measured
  let simDue = 0;
  let dirtyCharts = true;

  const host = createHost((msg) => {
    if (msg.type === 'ready') {
      state.info = msg.info;
      state.settings = { ...msg.settings };
      stage.setInfo(msg.info);
      circuit.setInfo(msg.info);
      state.ready = true;
      $('busy').hidden = true;
      emit('ready', msg);
      emit('settings', state.settings);
    } else if (msg.type === 'reset') {
      state.settings = { ...msg.settings };
      traces.reset();
      state.resetting = false;
      state.key += 1;
      state.tapAt = undefined;
      state.stimAt = undefined;
      $('busy').hidden = true;
      emit('reset', msg);
      emit('settings', state.settings);
    } else if (msg.type === 'settings') {
      state.settings = { ...msg.settings };
      emit('settings', state.settings);
    } else if (msg.type === 'frame') {
      onFrame(msg);
    } else if (msg.type === 'error') {
      showError(msg.message);
    }
  });

  function showError(text) {
    const el = $('error');
    el.textContent = `Something went wrong: ${text}`;
    el.hidden = false;
  }

  function onFrame(f) {
    pending = false;
    if (state.resetting) return;
    const wall = (performance.now() - reqSent) / 1000;
    const simS = f.n * 5e-4;
    if (wall > 0 && simS > 0.004) throughput = throughput * 0.8 + (simS / wall) * 0.2;
    traces.push(f, { key: state.key });
    state.frame = f;
    stage.draw(f, state.settings, state);
    narrator.update(f);
    updateClock();
    dirtyCharts = true;
    if (f.steps.length) emit('steps', f.steps);
    emit('frame', f);
    if (f.fell && !state.fallen && f.t > 1) {
      state.fallen = true;
      $('fallen').hidden = false;
      setPlaying(false);
      emit('fell', f);
    }
  }

  // ---------------------------------------------------------------- clock
  function updateClock() {
    const t = state.frame?.t ?? 0;
    $('clock-t').textContent = `${t.toFixed(2)} s`;
    $('clock-sub').textContent = !state.ready ? 'starting' : state.playing ? RATE_TEXT[state.rate] ?? `${state.rate}×` : 'paused';
  }

  // ---------------------------------------------------------------- loop
  let lastWall = performance.now();
  let lastCharts = 0;
  const visible = { chart: true, circuit: true };
  function tick(now) {
    const dtWall = Math.min(100, now - lastWall) / 1000;
    lastWall = now;
    if (state.playing && state.ready && !state.resetting) {
      // the most simulated time one request may ask for, so a frame comes
      // back within about 60 ms of wall time
      const budget = Math.max(0.004, Math.min(0.2, throughput * 0.06));
      simDue = Math.min(simDue + dtWall * state.rate, budget * 2);
      if (!pending && simDue >= 0.002) {
        const s = Math.min(simDue, budget);
        pending = true;
        reqSent = now;
        simDue -= s;
        host.send({ type: 'advance', ms: s * 1000 });
      }
    }
    if (dirtyCharts && now - lastCharts > 40) {
      if (visible.chart) chart.draw(traces, { key: state.key });
      if (visible.circuit) circuit.draw(state.frame, state.settings);
      dirtyCharts = false;
      lastCharts = now;
    }
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- actions
  function setPlaying(on) {
    if (on && state.fallen) return;
    state.playing = on;
    $('play').innerHTML = on ? ICONS.pause : ICONS.play;
    $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
    $('play').title = on ? 'Pause' : 'Play';
    simDue = 0;
    updateClock();
    emit('playing', on);
  }

  function setRate(r) {
    state.rate = r;
    for (const b of document.querySelectorAll('#rates .seg-btn')) b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === r));
    simDue = 0;
    updateClock();
    emit('rate', r);
  }

  function gaitChanged(partial) {
    return Object.keys(partial).some((k) => GAIT_KEYS.includes(k) && state.settings[k] !== partial[k]);
  }

  function setSettings(partial) {
    if (gaitChanged(partial)) state.key += 1;
    Object.assign(state.settings, partial);
    host.send({ type: 'set', settings: partial });
    if ('speed' in partial) syncSpeed(partial.speed);
    emit('settings', state.settings);
    dirtyCharts = true;
  }

  // start again from standing, optionally with new settings
  function reset(settings) {
    state.resetting = true;
    pending = false;
    simDue = 0;
    state.fallen = false;
    $('fallen').hidden = true;
    if (settings) {
      Object.assign(state.settings, settings);
      if ('speed' in settings) syncSpeed(settings.speed);
    }
    host.send({ type: 'reset', settings });
    setPlaying(true);
  }

  function tap(side = 0) {
    host.send({ type: 'tap', side });
    state.tapAt = state.frame?.t ?? 0;
  }

  function stim(side = 0, seconds = 0.3) {
    host.send({ type: 'stim', side, seconds });
    state.stimAt = state.frame?.t ?? 0;
    state.stimFor = seconds;
  }

  function syncSpeed(v) {
    $('speed').value = String(v);
    $('speed-out').textContent = `${Number(v).toFixed(2)} m/s`;
  }

  // ---------------------------------------------------------------- controls
  $('play').innerHTML = ICONS.pause;
  $('restart').innerHTML = ICONS.restart;
  $('play').addEventListener('click', () => setPlaying(!state.playing));
  $('restart').addEventListener('click', () => reset());
  $('stand-up').addEventListener('click', () => reset());
  for (const b of document.querySelectorAll('#rates .seg-btn')) b.addEventListener('click', () => setRate(Number(b.dataset.rate)));
  $('speed').addEventListener('input', (e) => {
    $('speed-out').textContent = `${Number(e.target.value).toFixed(2)} m/s`;
  });
  $('speed').addEventListener('change', (e) => {
    const v = Number(e.target.value);
    const partial = { speed: v };
    if (state.settings.split) partial.split = false;
    setSettings(partial);
    narrator.note(`The belt changes to ${v.toFixed(2)} m/s. The brainstem drive follows it, and the stance adjusts within a step or two.`, 5);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === ' ' && !e.target.closest('button')) {
      e.preventDefault();
      setPlaying(!state.playing);
    }
  });

  // chart chips
  function setChartMode(m) {
    chart.setMode(m);
    for (const b of document.querySelectorAll('#chart-mode .chip')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
    $('chart-sub').textContent =
      m === 'live'
        ? 'Joint angles and muscle activity (EMG) of one hind leg as they happen, newest on the right.'
        : 'The last steps of one hind leg stretched to the same length and averaged, as in Kandel\'s Figure 33-4.';
    dirtyCharts = true;
  }
  function setChartLeg(s) {
    chart.setSide(s);
    for (const b of document.querySelectorAll('#chart-leg .chip')) b.setAttribute('aria-pressed', String(Number(b.dataset.leg) === s));
    dirtyCharts = true;
  }
  for (const b of document.querySelectorAll('#chart-mode .chip')) b.addEventListener('click', () => setChartMode(b.dataset.mode));
  for (const b of document.querySelectorAll('#chart-leg .chip')) b.addEventListener('click', () => setChartLeg(Number(b.dataset.leg)));

  // a footnote under the chart with the step timing
  listenersOn('frame', () => {
    const steps = traces.stepsOf(chart.side).slice(-4);
    const foot = $('chart-foot');
    if (steps.length < 2) {
      foot.textContent = '';
      return;
    }
    const m = (fn) => steps.reduce((s, x) => s + fn(x), 0) / steps.length;
    const sw = m((s) => s.tTD - s.tLO);
    const st = m((s) => s.tEnd - s.tTD);
    const text = `Last steps of the ${chart.side === 0 ? 'left' : 'right'} leg: swing ${sw.toFixed(2)} s, stance ${st.toFixed(2)} s, cycle ${(sw + st).toFixed(2)} s.`;
    if (foot.textContent !== text) foot.textContent = text;
  });
  function listenersOn(ev, fn) {
    (listeners[ev] ??= []).push(fn);
    return () => {
      const a = listeners[ev];
      const i = a.indexOf(fn);
      if (i >= 0) a.splice(i, 1);
    };
  }

  // stage tags: what the Lab has changed
  listenersOn('settings', (s) => {
    const tags = [];
    if (s.split) tags.push(`split belts ${s.splitL.toFixed(2)} / ${s.splitR.toFixed(2)} m/s`);
    if (s.bws > 0) tags.push(`harness ${Math.round(s.bws * 100)} %`);
    if (s.curare) tags.push('curare: fictive locomotion');
    if (s.block && s.block !== 'none') tags.push('left muscles paralysed');
    if (s.deafferent) tags.push('dorsal roots cut');
    if (s.spinal) tags.push(s.drug > 0 ? `spinal cut + drug ${Math.round(s.drug * 100)} %` : 'spinal cut');
    if (s.hipHold !== null && s.hipHold !== undefined) tags.push(`left hip held at ${s.hipHold}°`);
    $('tags').innerHTML = tags.map((t) => `<span>${t}</span>`).join('');
    chart.setCurare(!!s.curare);
    dirtyCharts = true;
  });

  // ---------------------------------------------------------------- tabs
  const tabs = [...document.querySelectorAll('#tabs [role="tab"]')];
  function showTab(name) {
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === name));
    for (const p of document.querySelectorAll('.panel')) p.hidden = p.dataset.panel !== name;
    emit('tab', name);
    try {
      localStorage.setItem('gait-cycle-tab', name);
    } catch {
      /* storage can be unavailable */
    }
  }
  for (const t of tabs) t.addEventListener('click', () => showTab(t.dataset.tab));

  // ---------------------------------------------------------------- resize, theme, visibility
  const redraw = () => {
    if (state.frame) stage.draw(state.frame, state.settings, state);
    else stage.draw(null, state.settings, state);
    dirtyCharts = true;
  };
  const ro = new ResizeObserver(redraw);
  ro.observe($('stage').parentElement);
  ro.observe($('chart').parentElement);
  onThemeChange(() => {
    colors = readColors();
    stage.setColors(colors);
    chart.setColors(colors);
    circuit.setColors(colors);
    redraw();
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) visible[e.target.id] = e.isIntersecting;
      dirtyCharts = true;
    });
    io.observe($('chart'));
    io.observe($('circuit'));
  }

  // ---------------------------------------------------------------- the app object
  const app = {
    state,
    traces,
    on: listenersOn,
    setSettings,
    reset,
    tap,
    stim,
    setRate,
    setPlaying,
    showTab,
    setChartMode,
    setChartLeg,
    note: (text, s) => narrator.note(text, s),
    task: (job, onProgress) => host.task(job, onProgress),
    scrollToStage: () => $('stage').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }),
    get average() {
      return chart.average;
    },
    get hostMode() {
      return host.mode;
    },
  };
  const narrator = createNarrator($('narrator'), $('phase-chip'), app);
  app.panels = {
    learn: createLearn($('panel-learn'), app),
    lab: createLab($('panel-lab'), app),
    joints: createJoints($('panel-joints'), app),
    checks: createChecks($('panel-check'), app),
    glossary: createGlossary($('panel-words')),
  };

  let startTab = 'learn';
  try {
    startTab = localStorage.getItem('gait-cycle-tab') || 'learn';
  } catch {
    /* storage can be unavailable */
  }
  showTab(['learn', 'lab', 'joints', 'check', 'words'].includes(startTab) ? startTab : 'learn');

  window.__gait = app;
  setRate(0.5);
  syncSpeed(0.6);
  stage.draw(null, {}, state);
  host.send({ type: 'init', settings: { speed: 0.6 } });
  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
else main();
