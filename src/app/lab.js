// The Lab tab: change the belts, the load, the muscles, the senses and the
// spinal cord, poke the paw, and read the log of steps.

import { HEALTHY } from './learn.js';

const BLOCK_OPTIONS = [
  ['none', 'None'],
  ['ankleExt', 'Ankle extensors (gastrocnemius, soleus)'],
  ['kneeExt', 'Knee extensors (vasti, rectus femoris)'],
  ['hipFlex', 'Hip flexors (iliopsoas, sartorius)'],
  ['kneeFlex', 'Knee flexor (semitendinosus)'],
  ['ankleFlex', 'Ankle flexor (tibialis anterior)'],
];

export function createLab(el, app) {
  el.innerHTML = `
<h3>Lab</h3>
<p class="small muted">Change the belts, the load, the muscles, the senses or the spinal cord, and watch how the step changes. Changes act at once; the restart button in the bar starts again from standing.</p>

<h4>Belts and load</h4>
<label class="switch"><input type="checkbox" data-k="split"><span>Split belts<small>The left and right paws on belts running at different speeds.</small></span></label>
<div class="ctl" data-split-ctl hidden>
  <label for="lab-splitL">Left belt</label><span class="val" data-v="splitL"></span>
  <input type="range" id="lab-splitL" min="0.3" max="0.9" step="0.05" data-k="splitL">
  <label for="lab-splitR">Right belt</label><span class="val" data-v="splitR"></span>
  <input type="range" id="lab-splitR" min="0.3" max="0.9" step="0.05" data-k="splitR">
</div>
<div class="ctl">
  <label for="lab-bws">Harness</label><span class="val" data-v="bws"></span>
  <input type="range" id="lab-bws" min="0" max="0.6" step="0.05" data-k="bws">
  <span class="note">Carries part of the weight on the hind legs, as in body-weight-supported treadmill training.</span>
</div>

<h4>Touch and stimulate the left leg</h4>
<div class="lab-actions">
  <button type="button" class="btn small" data-act="tap-swing">Tap the paw in swing</button>
  <button type="button" class="btn small" data-act="tap-stance">Tap the paw in stance</button>
  <button type="button" class="btn small" data-act="stim">Shock the ankle extensor nerve in stance</button>
</div>
<p class="small muted" data-act-status>Each action waits for the right moment of the left leg's step.</p>

<h4>Muscles, senses and cord</h4>
<div class="ctl">
  <label for="lab-block">Paralyse on the left leg</label><span></span>
  <select id="lab-block" data-k="block">${BLOCK_OPTIONS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
</div>
<label class="switch"><input type="checkbox" data-k="curare"><span>Curare<small>Every muscle paralysed and the body held: the motor nerves still burst (fictive locomotion).</small></span></label>
<label class="switch"><input type="checkbox" data-k="deafferent"><span>Cut the dorsal roots<small>No signal from spindles, tendon organs or paw pads reaches the cord.</small></span></label>
<label class="switch"><input type="checkbox" data-k="spinal"><span>Cut the spinal cord<small>Above the lumbar segments: no drive and no monoamines from the brainstem. The harness then carries at least a fifth of the hind weight, as in treadmill experiments on spinal cats.</small></span></label>
<div class="ctl" data-drug-ctl hidden>
  <label for="lab-drug">Drug (clonidine or L-DOPA)</label><span class="val" data-v="drug"></span>
  <input type="range" id="lab-drug" min="0" max="1" step="0.1" data-k="drug">
</div>
<label class="switch"><input type="checkbox" data-k="hipHoldOn"><span>Hold the left hip<small>A clamp stops the hip at an angle.</small></span></label>
<div class="ctl" data-hip-ctl hidden>
  <label for="lab-hip">Hip held at</label><span class="val" data-v="hipHold"></span>
  <input type="range" id="lab-hip" min="80" max="125" step="1" data-k="hipHold">
</div>
<div class="row"><button type="button" class="btn small" data-normal>Back to a normal cat</button></div>

<h4>Step log</h4>
<div class="table-wrap"><table>
  <thead><tr><th>Leg</th><th class="num">Swing</th><th class="num">Stance</th><th class="num">Cycle</th><th class="num">Knee in swing</th><th class="num">Paw clears</th></tr></thead>
  <tbody data-log><tr><td colspan="6" class="muted">No complete steps yet.</td></tr></tbody>
</table></div>
<p class="small muted">Knee in swing: its smallest angle. Paw clears: how high the lowest point of the paw rises above the belt.</p>`;

  const q = (s) => el.querySelector(s);
  let hipAngle = 100;

  function sync(s) {
    q('[data-k="split"]').checked = !!s.split;
    q('[data-split-ctl]').hidden = !s.split;
    q('[data-k="splitL"]').value = String(s.splitL);
    q('[data-k="splitR"]').value = String(s.splitR);
    q('[data-v="splitL"]').textContent = `${Number(s.splitL).toFixed(2)} m/s`;
    q('[data-v="splitR"]').textContent = `${Number(s.splitR).toFixed(2)} m/s`;
    q('[data-k="bws"]').value = String(s.bws);
    q('[data-v="bws"]').textContent = `${Math.round(s.bws * 100)} % of the hind weight`;
    q('[data-k="block"]').value = s.block ?? 'none';
    q('[data-k="curare"]').checked = !!s.curare;
    q('[data-k="deafferent"]').checked = !!s.deafferent;
    q('[data-k="spinal"]').checked = !!s.spinal;
    q('[data-drug-ctl]').hidden = !s.spinal;
    q('[data-k="drug"]').value = String(s.drug ?? 0);
    q('[data-v="drug"]').textContent = `${Math.round((s.drug ?? 0) * 100)} %`;
    const held = s.hipHold !== null && s.hipHold !== undefined;
    q('[data-k="hipHoldOn"]').checked = held;
    q('[data-hip-ctl]').hidden = !held;
    if (held) hipAngle = s.hipHold;
    q('[data-k="hipHold"]').value = String(hipAngle);
    q('[data-v="hipHold"]').textContent = `${hipAngle}°`;
  }

  el.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    const v = e.target.value;
    if (k === 'splitL' || k === 'splitR') q(`[data-v="${k}"]`).textContent = `${Number(v).toFixed(2)} m/s`;
    if (k === 'bws') q('[data-v="bws"]').textContent = `${Math.round(Number(v) * 100)} % of the hind weight`;
    if (k === 'drug') q('[data-v="drug"]').textContent = `${Math.round(Number(v) * 100)} %`;
    if (k === 'hipHold') q('[data-v="hipHold"]').textContent = `${v}°`;
  });

  el.addEventListener('change', (e) => {
    const t = e.target;
    const k = t.dataset.k;
    if (!k) return;
    if (k === 'split') {
      app.setSettings({ split: t.checked });
      app.note(t.checked ? `Split belts: left ${app.state.settings.splitL.toFixed(2)} m/s, right ${app.state.settings.splitR.toFixed(2)} m/s.` : 'Both belts run together again.', 4);
    } else if (k === 'splitL' || k === 'splitR' || k === 'bws' || k === 'drug') {
      app.setSettings({ [k]: Number(t.value) });
    } else if (k === 'block') app.setSettings({ block: t.value });
    else if (k === 'curare' || k === 'deafferent') app.setSettings({ [k]: t.checked });
    // spinal cats walk on a treadmill with part of their weight carried
    else if (k === 'spinal') app.setSettings({ spinal: t.checked, drug: t.checked ? app.state.settings.drug ?? 0 : 0, bws: t.checked ? Math.max(app.state.settings.bws ?? 0, 0.2) : app.state.settings.bws });
    else if (k === 'hipHoldOn') app.setSettings({ hipHold: t.checked ? hipAngle : null });
    else if (k === 'hipHold') {
      hipAngle = Number(t.value);
      app.setSettings({ hipHold: hipAngle });
    }
    sync(app.state.settings);
  });

  // actions that wait for a phase of the left leg
  let waiting = null;
  function status(text) {
    q('[data-act-status]').textContent = text;
  }
  function when(test, act, label) {
    if (waiting) waiting();
    let seen = false;
    const off = app.on('frame', (f) => {
      const ok = test(f, seen);
      if (ok === 'arm') {
        seen = true;
        return;
      }
      if (ok) {
        off();
        waiting = null;
        act();
        status(label);
      }
    });
    waiting = off;
    if (!app.state.playing) app.setPlaying(true);
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'tap-swing') {
      status('Waiting for the left paw to lift…');
      let tLO = null;
      when(
        (f, seen) => {
          if (f.phase[0] >= 2) return 'arm';
          if (!seen) return false;
          if (tLO === null) tLO = f.t;
          return f.t - tLO > 0.04;
        },
        () => app.tap(0),
        'Tapped in swing: the knee and hip flex harder and the paw rises over the "obstacle".',
      );
    } else if (a === 'tap-stance') {
      status('Waiting for the left paw to land…');
      let tTD = null;
      when(
        (f, seen) => {
          if (f.phase[0] < 2) return 'arm';
          if (!seen) return false;
          if (tTD === null) tTD = f.t;
          return f.t - tTD > 0.1;
        },
        () => app.tap(0),
        'Tapped in stance: the same touch now excites the extensors, and the paw stays down.',
      );
    } else if (a === 'stim') {
      status('Waiting for the left paw to land…');
      let tTD = null;
      when(
        (f, seen) => {
          if (f.phase[0] < 2) return 'arm';
          if (!seen) return false;
          if (tTD === null) tTD = f.t;
          return f.t - tTD > 0.08;
        },
        () => app.stim(0, 0.35),
        'Shocked the gastrocnemius and soleus nerve for 0.35 s: the stance lasts longer and the extensors fire harder.',
      );
    } else if (b.hasAttribute('data-normal')) {
      const s = app.state.settings;
      const diff = {};
      for (const [k, v] of Object.entries(HEALTHY)) if (k !== 'speed' && s[k] !== v) diff[k] = v;
      if (app.state.fallen || s.curare || s.spinal) app.reset({ ...HEALTHY, speed: s.speed });
      else if (Object.keys(diff).length) app.setSettings(diff);
      sync(app.state.settings);
      status('Back to a normal cat.');
    }
  });

  // step log
  const fmt = (x) => (Number.isFinite(x) ? x.toFixed(2) : '–');
  function log() {
    if (el.hidden) return;
    const steps = app.traces.steps.slice(-10).reverse();
    const body = q('[data-log]');
    if (!steps.length) {
      body.innerHTML = '<tr><td colspan="6" class="muted">No complete steps yet.</td></tr>';
      return;
    }
    body.innerHTML = steps
      .map((s) => `<tr><td>${s.side === 'L' ? 'Left' : 'Right'}</td><td class="num">${fmt(s.tTD - s.tLO)} s</td><td class="num">${fmt(s.tEnd - s.tTD)} s</td><td class="num">${fmt(s.tEnd - s.tLO)} s</td><td class="num">${Math.round((s.kneeMin * 180) / Math.PI)}°</td><td class="num">${Math.round(s.clear * 1000)} mm</td></tr>`)
      .join('');
  }
  app.on('steps', log);
  app.on('reset', log);
  app.on('tab', (t) => {
    if (t === 'lab') log();
  });
  app.on('settings', sync);
  sync({ ...HEALTHY, ...app.state.settings });
  return { sync };
}
