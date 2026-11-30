// The Joints tab: the degrees of freedom of the model against a real cat's
// hind leg, each joint's angle now and over the last step, and the muscles
// that move it.

const CROSSING = {
  hip: { flex: ['Iliopsoas', 'Sartorius (both heads)', 'Rectus femoris'], ext: ['Anterior biceps and semimembranosus', 'Semitendinosus and posterior biceps'] },
  knee: { flex: ['Semitendinosus and posterior biceps', 'Medial sartorius', 'Gastrocnemius'], ext: ['Vasti', 'Rectus femoris', 'Anterior sartorius'] },
  ankle: { flex: ['Tibialis anterior'], ext: ['Gastrocnemius', 'Soleus'] },
  mtp: { flex: [], ext: [] },
};

const NOTE = {
  hip: 'Measured as the angle between the pelvis (hip joint to iliac crest) and the thigh, as in Goslow et al. (1973).',
  knee: 'The angle between thigh and shank: 180° is a straight leg.',
  ankle: 'The angle between shank and foot. Cats walk on their toes, so the "heel" (the hock) is high off the ground.',
  mtp: 'The toes have no muscles of their own here: the digital flexors, the plantar ligaments and the pads act as a spring.',
};

export function createJoints(el, app) {
  let built = false;
  const DEG = 180 / Math.PI;

  function build(info) {
    const totalReal = info.joints.reduce((s, j) => s + j.realDof, 0);
    el.innerHTML = `
<h3>Joints and degrees of freedom</h3>
<p>The model moves in one plane, the side view. It has <b>10 degrees of freedom</b>: the trunk can slide forward and back and tilt (2), and each hind leg bends at the hip, the knee, the ankle and the toes (4 per leg). Every angle comes from the forces of the muscles, gravity and the belt; none is animated.</p>
<p class="small muted">A real cat's hind leg has about ${totalReal} degrees of freedom in these four joints, more counting the many small joints of the foot. The model keeps the one that matters most for walking at each joint: bending and straightening in the plane of the step.</p>
${info.joints
  .map((j) => {
    const c = CROSSING[j.id];
    const muscles =
      c.flex.length || c.ext.length
        ? `<p class="small"><span class="flex-t">Bend it:</span> ${c.flex.join(', ') || '–'}<br><span class="ext-t">Straighten it:</span> ${c.ext.join(', ') || '–'}</p>`
        : '';
    return `<div class="joint" data-j="${j.id}">
  <div class="joint-head"><b>${j.name}</b><span class="small muted">${j.kind}</span></div>
  <div class="dof" role="img" aria-label="1 of ${j.realDof} degrees of freedom moves in the model">${Array.from({ length: j.realDof }, (_, k) => `<i class="${k === 0 ? 'on' : ''}"></i>`).join('')}</div>
  <ul>${j.dofs.map((d) => `<li>${d}</li>`).join('')}</ul>
  <div class="gauge" aria-hidden="true"><i data-span></i><b data-now></b></div>
  <div class="gauge-key"><span>${Math.round(j.range[0] * DEG)}°</span><span data-read class="mono"></span><span>${Math.round(j.range[1] * DEG)}°</span></div>
  ${muscles}
  <p class="small muted">${NOTE[j.id]}</p>
</div>`;
  })
  .join('')}`;
    built = true;
  }

  let last = 0;
  function update() {
    const info = app.state.info;
    const f = app.state.frame;
    if (!info || !f || el.hidden) return;
    if (!built) build(info);
    const now = performance.now();
    if (now - last < 120) return;
    last = now;
    // range over the left leg's last complete step
    const steps = app.traces.stepsOf(0);
    const s = steps[steps.length - 1];
    info.joints.forEach((j, q) => {
      const box = el.querySelector(`[data-j="${j.id}"]`);
      if (!box) return;
      const lo = j.range[0] * DEG;
      const hi = j.range[1] * DEG;
      const pos = (a) => `${Math.max(0, Math.min(100, ((a - lo) / (hi - lo)) * 100))}%`;
      const a = f.ang[(f.n - 1) * 8 + q];
      box.querySelector('[data-now]').style.left = pos(a);
      let mn = Infinity;
      let mx = -Infinity;
      if (s && app.traces.has(s.tLO)) {
        for (let t = s.tLO; t <= s.tEnd; t += 0.005) {
          const v = app.traces.a(app.traces.index(t), 0, q);
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
      const span = box.querySelector('[data-span]');
      if (Number.isFinite(mn)) {
        span.style.left = pos(mn);
        span.style.width = `calc(${pos(mx)} - ${pos(mn)})`;
      }
      box.querySelector('[data-read]').textContent = Number.isFinite(mn) ? `now ${Math.round(a)}° · last step ${Math.round(mn)}–${Math.round(mx)}°` : `now ${Math.round(a)}°`;
    });
  }

  app.on('ready', (m) => build(m.info));
  app.on('frame', update);
  app.on('tab', (t) => {
    if (t === 'joints') {
      last = 0;
      update();
    }
  });
  return { update };
}
