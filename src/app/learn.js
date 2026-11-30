// The Learn tab: ten short chapters. Each one asks you to predict what will
// happen, runs the experiment on the treadmill for you ("Show me") and then
// explains the run with the numbers measured in it.

import { vcheck } from './vdata.js';

export const HEALTHY = { speed: 0.6, split: false, splitL: 0.4, splitR: 0.8, bws: 0, curare: false, block: 'none', deafferent: false, spinal: false, drug: 0, hipHold: null };

const NDT = 5e-4;
const M = { IP: 0, SAm: 1, SAa: 2, RF: 3, VA: 4, ST: 5, BF: 6, TA: 7, GA: 8, SOL: 9 };

const ms = (s) => (Number.isFinite(s) ? `${Math.round(s * 1000)} ms` : '–');
const sec = (s) => (Number.isFinite(s) ? `${s.toFixed(2)} s` : '–');
const mean = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);

// a value measured when the page was built, for explanations read before any
// run of your own (marked with ~)
function typical(id, digits = 2) {
  const c = vcheck(id);
  return c && Number.isFinite(c.value) ? `~${c.value.toFixed(digits)}` : '–';
}

// mean |EMG| of a muscle over a window centred on t
function level(tr, side, m, t, half = 0.01) {
  const j0 = tr.index(t - half);
  const j1 = tr.index(t + half);
  let s = 0;
  for (let j = j0; j <= j1; j++) s += Math.abs(tr.e(j, side, m));
  return s / Math.max(1, j1 - j0 + 1);
}

// how long before touchdown a muscle switched on: first time in the step its
// activity passes 20 % of its peak in early stance
function onsetBefore(tr, side, m, step) {
  let peak = 0;
  for (let t = step.tTD; t < Math.min(step.tEnd, step.tTD + 0.15); t += 0.005) peak = Math.max(peak, level(tr, side, m, t));
  if (peak <= 0) return NaN;
  const thr = 0.2 * peak;
  const start = step.tLO + 0.5 * (step.tTD - step.tLO);
  for (let t = start; t < step.tTD + 0.1; t += 0.002) if (level(tr, side, m, t) >= thr) return step.tTD - t;
  return NaN;
}

function timing(steps) {
  return {
    n: steps.length,
    swing: mean(steps.map((s) => s.tTD - s.tLO)),
    stance: mean(steps.map((s) => s.tEnd - s.tTD)),
    cycle: mean(steps.map((s) => s.tEnd - s.tLO)),
  };
}

// correlation of two muscles' smoothed activity over a stretch of time
function corr(tr, side, a, b, t0, t1) {
  const xs = [];
  const ys = [];
  for (let t = t0; t < t1; t += 0.005) {
    xs.push(level(tr, side, a, t));
    ys.push(level(tr, side, b, t));
  }
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}

// bursts of a muscle: times its activity rises through half its peak
// bursts: the level rises through 60 % of its range, then falls below 40 %
function bursts(tr, side, m, t0, t1) {
  let peak = 0;
  let trough = Infinity;
  for (let t = t0; t < t1; t += 0.005) {
    const v = level(tr, side, m, t, 0.02);
    if (v > peak) peak = v;
    if (v < trough) trough = v;
  }
  const on = [];
  let active = false;
  const up = trough + 0.6 * (peak - trough);
  const down = trough + 0.4 * (peak - trough);
  if (peak > 0 && peak - trough > 0.2 * peak) {
    for (let t = t0; t < t1; t += 0.005) {
      const v = level(tr, side, m, t, 0.02);
      if (!active && v > up) {
        active = true;
        on.push(t);
      } else if (active && v < down) active = false;
    }
  }
  return { on, period: on.length > 2 ? (on[on.length - 1] - on[0]) / (on.length - 1) : NaN, peak };
}

const CHAPTERS = [
  {
    kicker: 'The step cycle',
    title: 'Four phases, two halves',
    body: `<p>Watch one hind leg. It spends part of each step in the air, the <b>swing</b>, and part on the belt carrying weight, the <b>stance</b>. Philippson divided the step into four phases in 1905, and Kandel's Figure 33-4 still uses them:</p>
<p><b class="flex-t">F</b> (flexion): the paw lifts and the knee and ankle bend. <b class="flex-t">E1</b>: still in the air, the leg starts to open toward the belt. <b class="ext-t">E2</b>: the paw lands and the knee and ankle give a little under the weight. <b class="ext-t">E3</b>: the leg pushes back until the paw lifts again.</p>`,
    q: 'At a slow walk, which half of the step lasts longer?',
    opts: ['The swing, in the air', 'The stance, on the belt', 'They take the same time'],
    right: 1,
    why: 'A walking cat keeps each paw on the ground for 60 to 70 % of the cycle, so that at least one hind paw always carries the weight.',
    watch: 'Slowed to a quarter. The chart switches to the average step: the colored band on top marks F, E1, E2 and E3.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.25, chart: 'avg' });
      await ctx.wait(2.2);
      const s = ctx.steps(0, ctx.t0 + 0.5);
      return timing(s.length ? s : ctx.steps(0, 0));
    },
    explain: (m) => {
      if (!m || !(m.n > 0)) return `<p>In the default run a step takes about ${typical('cycle-slow')} s at 0.4 m/s, with stance ${typical('duty')} of the cycle at 0.6 m/s. Press Show me to measure your own.</p>`;
      const duty = m.stance / m.cycle;
      return `<div class="split-bar" role="img" aria-label="Swing ${sec(m.swing)}, stance ${sec(m.stance)}"><span style="flex:${m.swing};background:var(--swing)">swing ${sec(m.swing)}</span><span style="flex:${m.stance};background:var(--stance)">stance ${sec(m.stance)}</span></div>
<p>In your run a step of the left leg took <b>${sec(m.cycle)}</b>: <b>${sec(m.swing)}</b> in the air and <b>${sec(m.stance)}</b> on the belt, so the paw was down <b>${Math.round(duty * 100)} %</b> of the time. Walking cats measure 60–70 %.</p>
<p>The phases are not set by a clock in the leg. The switch from stance to swing waits for the hip to be extended and the paw to be unloaded; the switch from swing to stance comes when the paw meets the belt. The next chapters take these apart.</p>`;
    },
  },
  {
    kicker: 'Muscles in the step',
    title: 'Getting ready to land',
    body: `<p>Look at the blue rows of the chart: the extensors that carry the weight. Their bursts do not wait for the paw to touch the belt.</p>
<p>Late in swing (<b class="flex-t">E1</b>) the knee and ankle are already opening, and the vasti (VL/VM/VI) and the ankle extensors (LG/MG, SOL) switch on in the air. When the paw lands, in <b class="ext-t">E2</b>, these muscles are pulling while the joints give way under the load: they stretch as they contract, like springs.</p>`,
    q: 'When do the ankle extensors switch on?',
    opts: ['When the paw touches the belt', 'Shortly before the paw lands', 'Only in the middle of stance'],
    right: 1,
    why: 'Engberg and Lundberg (1969) found the extensor bursts starting in E1, before contact. The command comes from the spinal rhythm, not from the touch.',
    watch: 'Quarter speed, average step of the left leg. Find where the blue bursts begin relative to the dashed line at touchdown.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.25, chart: 'avg' });
      await ctx.wait(2.2);
      const steps = ctx.steps(0, ctx.t0 + 0.4);
      const use = steps.length ? steps : ctx.steps(0, 0);
      return {
        n: use.length,
        ga: mean(use.map((s) => onsetBefore(ctx.tr, 0, M.GA, s)).filter(Number.isFinite)),
        va: mean(use.map((s) => onsetBefore(ctx.tr, 0, M.VA, s)).filter(Number.isFinite)),
        yield: mean(use.map((s) => (s.yield * 180) / Math.PI)),
      };
    },
    explain: (m) => {
      if (!m || !(m.n > 0)) return `<p>In the default run the ankle extensors start ${typical('extensor-early', 0)} ms before touchdown and the vasti ${typical('knee-ext-early', 0)} ms before; the knee then yields by ${typical('yield', 1)}°.</p>`;
      return `<p>In your run the gastrocnemius switched on <b>${ms(m.ga)}</b> before the paw landed and the vasti <b>${ms(m.va)}</b> before. Then, in E2, the knee gave way by <b>${m.yield.toFixed(1)}°</b> while they pulled.</p>
<p>In the model this early start comes from the touch-down unit (PF-TD) of the pattern formation layer: it takes over late in swing, once the lift-off unit has faded, and drives the knee and ankle extensors. A spinal circuit that plans the landing ahead is why cats rarely stumble on landing.</p>`;
    },
  },
  {
    kicker: 'Speed',
    title: 'Faster belt, shorter stance',
    body: `<p>When a cat walks faster it does not swing its legs faster. Almost all the change is in the stance: the paw is carried back by a faster belt, the hip reaches its extended position sooner, and swing starts sooner.</p>
<p>In the model two things change with the belt: the brainstem drive to the rhythm generator grows with speed, and the senses report the extended hip and the unloaded paw earlier.</p>`,
    q: 'The belt goes from 0.4 to 0.8 m/s. What changes most?',
    opts: ['The swing gets much shorter', 'The stance gets much shorter', 'Both shorten by the same share'],
    right: 1,
    why: 'Swing time hardly changes across walking speeds (Goslow et al. 1973; Halbertsma 1983); stance shortens.',
    watch: 'Real time: the cat walks at 0.4 m/s, then the belt speeds up to 0.8 m/s.',
    async run(ctx) {
      await ctx.prepare({ speed: 0.4 }, { rate: 1, chart: 'live', reset: true });
      await ctx.wait(4.5);
      const slow = timing(ctx.steps(0, 2).concat(ctx.steps(1, 2)));
      ctx.set({ speed: 0.8 });
      ctx.status('Now at 0.8 m/s…');
      await ctx.wait(1.5);
      const t1 = ctx.now();
      await ctx.wait(3);
      const fast = timing(ctx.steps(0, t1).concat(ctx.steps(1, t1)));
      return { slow, fast };
    },
    explain: (m) => {
      if (!m) return `<p>In the default run stance shortens by ${typical('stance-shortens', 0)} % from 0.4 to 0.8 m/s while swing changes by ${typical('swing-steady', 0)} %.</p>`;
      const { slow, fast } = m;
      const row = (v, t) => `<div class="split-bar" role="img" aria-label="${v}: swing ${sec(t.swing)}, stance ${sec(t.stance)}"><span style="flex:${t.swing};background:var(--swing)">${sec(t.swing)}</span><span style="flex:${t.stance};background:var(--stance)">${sec(t.stance)}</span></div>`;
      return `<p class="small muted">0.4 m/s</p>${row('0.4 m/s', slow)}<p class="small muted">0.8 m/s</p>${row('0.8 m/s', fast)}
<p>Doubling the speed shortened the stance by <b>${Math.round((1 - fast.stance / slow.stance) * 100)} %</b> (${sec(slow.stance)} → ${sec(fast.stance)}) and changed the swing by ${Math.round((fast.swing / slow.swing - 1) * 100)} % (${sec(slow.swing)} → ${sec(fast.swing)}). Cats on treadmills: stance about 27 % shorter by 0.8 m/s, swing about the same.</p>
<p>The swing is a movement with a set job, lifting the paw over the ground and placing it ahead, so it takes about the same time at any walking speed. The stance has to last as long as the belt needs to carry the paw from front to back.</p>`;
    },
  },
  {
    kicker: 'Central pattern generator',
    title: 'The rhythm comes from the cord',
    body: `<p>In 1911 Thomas Graham Brown cut a cat's spinal cord and the sensory roots of its hind legs, and the legs still made rhythmic, alternating stepping movements. The rhythm must be made inside the spinal cord, by a <b>central pattern generator</b>.</p>
<p>The cleanest test paralyses the muscles with curare, so nothing moves and no sense organ reports movement. The motor nerves are recorded directly (an ENG, electroneurogram).</p>`,
    q: 'With every muscle paralysed, what do the motor nerves do?',
    opts: ['Fall silent', 'Fire steadily, without a rhythm', 'Keep bursting, flexors and extensors in turn'],
    right: 2,
    why: 'This is fictive locomotion (Grillner & Zangger 1979): the bursts alternate as in walking, without any movement.',
    watch: 'Curare blocks the junctions between nerves and muscles; the body is held in a frame. The chart now shows the nerves.',
    async run(ctx) {
      await ctx.prepare({ curare: true }, { rate: 0.5, chart: 'live' });
      await ctx.wait(1);
      const t1 = ctx.now();
      await ctx.wait(2.6);
      const t2 = ctx.now();
      const ip = bursts(ctx.tr, 0, M.IP, t1, t2);
      return { period: ip.period, n: ip.on.length, r: corr(ctx.tr, 0, M.IP, M.VA, t1, t2) };
    },
    extra: [{ label: 'Back to walking', settings: { curare: false } }],
    explain: (m) => {
      if (!m) return `<p>In the default run the paralysed nerves burst every ${typical('fictive')} s, flexor against extensor with a correlation of ${typical('fictive-alternate')}.</p>`;
      return `<p>Without any movement the iliopsoas nerve burst <b>${m.n}</b> times, one every <b>${sec(m.period)}</b>, and its activity ran against the vasti's (correlation <b>${Number.isFinite(m.r) ? m.r.toFixed(2) : '–'}</b>; −1 would be perfect alternation).</p>
<p>The cord's network keeps its rhythm with no feedback at all. In real fictive locomotion the pattern is simpler than in walking: the fine timing within each phase, like the extensors starting before touchdown, needs the senses.</p>`;
    },
  },
  {
    kicker: 'Inside the generator',
    title: 'Two half-centres',
    body: `<p>Look at the spinal cord diagram. The rhythm generator has two <b>half-centres</b>, as Graham Brown proposed: <b class="flex-t">RG-F</b> for flexion and <b class="ext-t">RG-E</b> for extension. Each silences the other through an inhibitory interneuron (In-F, In-E).</p>
<p>Their neurons carry a <b>persistent sodium current</b>: once excited they keep firing on their own, but the current slowly inactivates, so the burst tires. When the active side tires, the silent one escapes and takes over. A commissural interneuron (CIN) crosses the midline so the two legs take turns.</p>`,
    q: 'What ends a burst of the flexor half-centre?',
    opts: ['A command from the brain at every step', 'The flexor side tires and the extensor side escapes, or the senses push it over', 'The muscles run out of energy'],
    right: 1,
    why: 'The persistent sodium current inactivates during a burst; inhibition from the other side and signals from the leg decide exactly when the switch happens.',
    watch: 'Ten times slower. Watch RG-F and RG-E in the diagram take turns, with In-F and In-E glowing with them.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.1, chart: 'live', circuit: true });
      await ctx.wait(0.9);
      return { done: true };
    },
    explain: () => `<p>Each half-centre in the model is a population of neurons with a persistent sodium current that inactivates over a few hundred milliseconds (Rybak, McCrea and colleagues 2006–2015). The brainstem sets how excited RG-F is: more drive, faster stepping.</p>
<p>Below the rhythm generator, the <b>pattern formation</b> layer shapes each phase: PF-LO bursts at lift-off to bend knee and ankle, PF-TD takes over late in swing to prepare the landing. Separating rhythm from pattern explains why a sensory input can change which muscles fire without resetting the rhythm, and the reverse.</p>`,
  },
  {
    kicker: 'Senses: the hip',
    title: 'No swing until the hip is back',
    body: `<p>As the belt carries the paw back, the hip extends and its flexor, iliopsoas, is stretched. Its spindles (Ia and II fibres) excite the flexor half-centre through the hip interneuron.</p>
<p>Grillner and Rossignol (1978) held one hip of a spinal cat so it could not extend. What did the leg do?</p>`,
    q: 'The left hip is held so it cannot extend. What happens to that leg?',
    opts: ['It swings anyway, on time', 'It stays in stance', 'It swings faster'],
    right: 1,
    why: 'Swing waits for the hip-angle signal. Let go, the hip extends and the leg swings almost at once.',
    watch: 'The left hip is held at 96° just after the paw lands, for 2 seconds, then let go.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.5, chart: 'live' });
      await ctx.wait(0.8);
      const before = timing(ctx.steps(0, 0).slice(-3));
      await ctx.waitFor((f) => f.phase[0] === 2, 2);
      const tHold = ctx.now();
      ctx.set({ hipHold: 96 });
      ctx.status('Hip held…');
      await ctx.wait(2);
      const lifted = ctx.steps(0, tHold).length > 0;
      ctx.set({ hipHold: null });
      const tRel = ctx.now();
      ctx.status('Let go…');
      await ctx.waitFor((f) => f.phase[0] === 0, 2);
      return { normal: before.stance, held: ctx.now() - tHold, lifted, toLift: ctx.now() - tRel };
    },
    explain: (m) => {
      if (!m) return `<p>In the default run, held at 96°, the leg stayed in stance ${typical('hip-hold', 1)} times as long as normal, and swung ${typical('hip-release')} s after release.</p>`;
      return `<p>A normal stance lasted <b>${sec(m.normal)}</b>. With the hip held, the leg ${m.lifted ? 'still lifted once' : 'did not lift at all'} for <b>${sec(m.held - m.toLift)}</b>, and swung <b>${sec(m.toLift)}</b> after the hip was let go.</p>
<p>A held hip keeps the iliopsoas short, so its spindles stay quiet and the hip interneuron never excites RG-F enough to escape. This sense of hip position is one of the two main signals that end stance; the other is load.</p>`;
    },
  },
  {
    kicker: 'Senses: load',
    title: 'A loaded leg stays down',
    body: `<p>Golgi tendon organs measure the force in a muscle's tendon (Ib fibres). At rest they inhibit their own muscle. During walking the pathway is reversed: they excite the extensors and the extensor half-centre, so a leg that carries weight keeps pushing (Pearson 1995).</p>
<p>Whelan, Hiebert and Pearson (1995) shocked the nerve of the ankle extensors during stance, firing their Ib (and Ia) fibres as a heavy load would.</p>`,
    q: 'What does that shock in stance do to the step?',
    opts: ['Ends the stance early', 'Makes the stance last longer', 'Nothing'],
    right: 1,
    why: 'The signal says "the leg is loaded": the switch to swing is delayed, and the extensors fire harder.',
    watch: 'A train of shocks (0.35 s) to the left gastrocnemius and soleus nerve, early in a left stance.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.5, chart: 'live' });
      await ctx.wait(0.6);
      await ctx.waitFor((f) => f.phase[0] === 0, 2);
      await ctx.waitFor((f) => f.phase[0] >= 2, 2);
      const normal = timing(ctx.steps(0, 0).slice(-3)).stance;
      await ctx.wait(0.08);
      const t = ctx.now();
      ctx.stim(0, 0.35);
      await ctx.waitFor((f) => f.phase[0] === 0, 3);
      await ctx.wait(0.05);
      const s = ctx.steps(0, t - 0.6).filter((x) => x.tTD < t && x.tEnd > t);
      return { normal, stim: s.length ? s[0].tEnd - s[0].tTD : NaN };
    },
    explain: (m) => {
      if (!m) return `<p>In the default run the shocks made stance ${typical('ib-stance', 0)} % longer.</p>`;
      return `<p>A normal stance lasted <b>${sec(m.normal)}</b>; the shocked one lasted <b>${sec(m.stim)}</b>, <b>${Math.round((m.stim / m.normal - 1) * 100)} %</b> longer.</p>
<p>In the model the Ib signal excites the load interneuron, which drives RG-E and, through In-E, holds RG-F off. When the paw unloads at the end of a normal stance, the tendon organs fall quiet and this brake comes off. Cats on a treadmill whose weight is partly carried by a harness show the reverse: weaker extensor bursts.</p>`;
    },
  },
  {
    kicker: 'Reflex reversal',
    title: 'One touch, two answers',
    body: `<p>Something hits the top of the paw: a stick, a step. What the cord should do depends on the phase. In swing, lifting the leg higher clears the obstacle. In stance, lifting the leg would drop the cat.</p>
<p>The same skin signal reaches flexor and extensor motor neurons through two gates, opened by the flexor and the extensor parts of the pattern generator.</p>`,
    q: 'A tap on the top of the paw in the middle of swing makes the leg…',
    opts: ['Extend and push', 'Flex more, lifting the paw over', 'Stop moving'],
    right: 1,
    why: 'This is the stumbling corrective reaction (Forssberg 1979). The same tap in stance excites the extensors instead.',
    watch: 'Quarter speed: the left paw is tapped just after it lifts. Watch the knee bend deeper. The second button taps in stance.',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.25, chart: 'live' });
      await ctx.wait(0.5);
      const before = ctx.steps(0, 0).slice(-3).map((s) => (s.kneeMin * 180) / Math.PI);
      await ctx.waitFor((f) => f.phase[0] >= 2, 2);
      await ctx.waitFor((f) => f.phase[0] === 0, 2);
      await ctx.wait(0.05);
      const t = ctx.now();
      ctx.tap(0);
      await ctx.waitFor((f) => f.phase[0] >= 2, 2);
      await ctx.waitFor((f) => f.phase[0] === 0, 2);
      const s = ctx.steps(0, t - 0.3).find((x) => x.tLO <= t && x.tTD >= t);
      return { normal: mean(before), tapped: s ? (s.kneeMin * 180) / Math.PI : NaN };
    },
    extra: [{ label: 'Tap in stance', tapIn: 'stance' }],
    explain: (m) => {
      if (!m) return `<p>In the default run a tap in swing bent the knee ${typical('stumble-swing', 1)}° more, and a tap in stance raised extensor EMG by ${typical('stumble-stance', 0)} %.</p>`;
      return `<p>Untapped, the knee bent to <b>${m.normal.toFixed(0)}°</b> in swing. Tapped, it bent to <b>${m.tapped.toFixed(0)}°</b>: ${(m.normal - m.tapped).toFixed(0)}° deeper, lifting the paw higher over the obstacle.</p>
<p>The touch reaches semitendinosus, sartorius, iliopsoas and tibialis anterior only through a gate that the flexor pattern formation unit holds open during swing. In stance the other gate is open, and the same touch strengthens the extensors. This is <b>phase-dependent reflex reversal</b>.</p>`;
    },
  },
  {
    kicker: 'Left and right',
    title: 'Split belts',
    body: `<p>Put the left hind paw on a slow belt and the right on a fast one. Forssberg, Grillner, Halbertsma and Rossignol (1980) did this with spinal kittens, and Frigon and colleagues with intact cats.</p>`,
    q: 'Left belt 0.4 m/s, right belt 0.8 m/s. What do the legs do?',
    opts: ['Each leg steps at its own pace', 'They keep one rhythm, and the slow leg stands longer', 'The cat cannot walk'],
    right: 1,
    why: 'Commissural coupling keeps both legs on one cycle; each leg adapts its stance to its own belt through its own senses.',
    watch: 'Real time: the left belt slows to 0.4 m/s and the right one speeds up to 0.8 m/s.',
    async run(ctx) {
      await ctx.prepare({ split: true, splitL: 0.4, splitR: 0.8 }, { rate: 1, chart: 'live' });
      await ctx.wait(2.5);
      const t1 = ctx.now();
      await ctx.wait(4);
      const L = timing(ctx.steps(0, t1));
      const R = timing(ctx.steps(1, t1));
      return { L, R };
    },
    extra: [{ label: 'Back to one belt', settings: { split: false } }],
    explain: (m) => {
      if (!m) return `<p>In the default run the slow leg stood ${typical('split-stance')} s longer, with cycles in a ratio of ${typical('split-cycle', 3)}.</p>`;
      return `<p>Left (slow): cycle <b>${sec(m.L.cycle)}</b>, stance <b>${sec(m.L.stance)}</b>. Right (fast): cycle <b>${sec(m.R.cycle)}</b>, stance <b>${sec(m.R.stance)}</b>.</p>
<p>The two legs kept one rhythm while the left one, on the slow belt, stood ${sec(m.L.stance - m.R.stance)} longer. Each half of the cord reads its own leg's hip and load, so each leg ends its stance when its own hip is back; the crossed inhibition keeps the two legs alternating.</p>`;
    },
  },
  {
    kicker: 'Spinal cord injury',
    title: 'A spinal cat walks again',
    body: `<p>Cut the spinal cord above the lumbar segments: the brainstem's drive and its monoamines (noradrenaline, serotonin) no longer reach the hind-leg network.</p>
<p>Drugs such as clonidine or L-DOPA stand in for the monoamines. With them, and with training, cats with a cut cord walk on a treadmill with their hind legs, part of their weight supported (Barbeau & Rossignol 1987). Here a harness carries a fifth of the hind weight from the cut on.</p>`,
    q: 'Right after the cut, what do the hind legs do on the moving belt?',
    opts: ['Keep walking as before', 'Stop stepping', 'Step faster'],
    right: 1,
    why: 'Without drive and monoamines the rhythm generator falls silent. A drug that excites the cord brings the stepping back.',
    watch: 'The cord is cut. Then press "Give the drug".',
    async run(ctx) {
      await ctx.prepare({}, { rate: 0.5, chart: 'live' });
      await ctx.wait(0.4);
      const t = ctx.now();
      ctx.set({ spinal: true, drug: 0, bws: 0.2 });
      ctx.status('Cord cut…');
      await ctx.wait(2.5);
      return { cut: ctx.steps(0, t + 0.6).length + ctx.steps(1, t + 0.6).length };
    },
    extra: [
      {
        label: 'Give the drug',
        async run(ctx, m) {
          ctx.set({ spinal: true, drug: 1 });
          ctx.status('Drug given…');
          const t = ctx.now();
          await ctx.wait(3.5);
          return { ...m, drug: ctx.steps(0, t + 0.5).length + ctx.steps(1, t + 0.5).length };
        },
      },
      { label: 'Undo the cut', settings: { spinal: false, drug: 0, bws: 0 } },
    ],
    explain: (m) => {
      if (!m) return `<p>In the default run the legs made ${typical('spinal-stop', 0)} steps in 2.5 s after the cut, and ${typical('spinal-drug', 0)} steps in 3.5 s with the drug.</p>`;
      return `<p>After the cut the legs took <b>${m.cut}</b> steps${m.cut ? '' : ': they stopped'}. ${m.drug !== undefined ? `With the drug: <b>${m.drug}</b> steps in 3.5 s.` : 'Now press Give the drug.'}</p>
<p>In the model the drug excites both half-centres and restores the gain of the relays from the senses. The spinal network still has everything it needs to walk; what it lost was the brainstem's permission. That is why treadmill training and drugs are studied for people with spinal cord injury.</p>`;
    },
  },
];

export function createLearn(el, app) {
  let cur = 0;
  try {
    cur = Math.max(0, Math.min(CHAPTERS.length - 1, Number(localStorage.getItem('gait-cycle-chapter') ?? 0) || 0));
  } catch {
    /* storage can be unavailable */
  }
  const pick = {};
  const opened = new Set();
  const measured = {};
  const statusText = {};
  let token = 0;

  function save() {
    try {
      localStorage.setItem('gait-cycle-chapter', String(cur));
    } catch {
      /* storage can be unavailable */
    }
  }

  // --------------------------------------------------------- run context
  function makeCtx(k, my) {
    const alive = () => my === token;
    const frameWaiters = [];
    const off = app.on('frame', (f) => {
      for (const w of frameWaiters.slice()) w(f);
    });
    const ctx = {
      dispose: off,
      tr: app.traces,
      t0: 0,
      now: () => app.state.frame?.t ?? 0,
      status(text) {
        if (!alive()) return;
        statusText[k] = text;
        const s = el.querySelector('[data-status]');
        if (s && cur === k) s.textContent = text;
      },
      set(partial) {
        if (alive()) app.setSettings(partial);
      },
      tap(side) {
        if (alive()) app.tap(side);
      },
      stim(side, s) {
        if (alive()) app.stim(side, s);
      },
      steps(side, t0) {
        return app.traces.stepsOf(side).filter((s) => s.tLO >= t0);
      },
      waitFor(pred, maxSec = 3) {
        return new Promise((resolve, reject) => {
          const tEnd = ctx.now() + maxSec;
          const w = (f) => {
            if (!alive()) {
              frameWaiters.splice(frameWaiters.indexOf(w), 1);
              reject(new Error('stopped'));
            } else if (pred(f) || f.t >= tEnd) {
              frameWaiters.splice(frameWaiters.indexOf(w), 1);
              resolve(f);
            }
          };
          frameWaiters.push(w);
        });
      },
      wait(s) {
        const tEnd = ctx.now() + s;
        return ctx.waitFor((f) => f.t >= tEnd, s + 1);
      },
      // healthy settings plus the chapter's, then the view
      async prepare(settings, { rate, chart, reset = false, circuit = false } = {}) {
        const want = { ...HEALTHY, ...settings };
        const s = app.state.settings;
        const diff = {};
        for (const [key, v] of Object.entries(want)) if (s[key] !== v) diff[key] = v;
        const wasBroken = app.state.fallen || s.curare || s.spinal || s.deafferent || (s.block && s.block !== 'none');
        if (reset || wasBroken) {
          app.reset(want);
          await ctx.waitFor(() => true, 1);
          await ctx.wait(1.2);
        } else if (Object.keys(diff).length) app.setSettings(diff);
        if (rate) app.setRate(rate);
        if (chart) app.setChartMode(chart);
        app.setChartLeg(0);
        app.setPlaying(true);
        if (circuit) document.getElementById('circuit')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        else app.scrollToStage();
        ctx.t0 = ctx.now();
      },
    };
    return ctx;
  }

  async function go(k, fn, base) {
    token += 1;
    const my = token;
    const ctx = makeCtx(k, my);
    ctx.status(CHAPTERS[k].watch);
    try {
      const m = await fn(ctx, base);
      if (my !== token) return;
      measured[k] = m;
      ctx.status('Done. Press Explain to read what happened in your run.');
      if (opened.has(k) && cur === k) render();
    } catch (err) {
      if (my === token && err?.message !== 'stopped') ctx.status(`Could not finish: ${err?.message ?? err}`);
    } finally {
      ctx.dispose();
    }
  }

  // --------------------------------------------------------- view
  function render() {
    const ch = CHAPTERS[cur];
    const chosen = pick[cur];
    const open = opened.has(cur);
    const m = measured[cur];
    const opts = ch.opts
      .map((o, k) => {
        let cls = 'opt';
        if (open && k === ch.right) cls += ' right';
        else if (open && k === chosen) cls += ' wrong';
        return `<button type="button" class="${cls}" data-opt="${k}" aria-pressed="${chosen === k}">${o}</button>`;
      })
      .join('');
    let verdict = '';
    if (open) {
      if (chosen === undefined) verdict = `<div class="verdict">Answer: ${ch.opts[ch.right].toLowerCase()}. ${ch.why}</div>`;
      else if (chosen === ch.right) verdict = `<div class="verdict right">Right. ${ch.why}</div>`;
      else verdict = `<div class="verdict wrong">Not quite: ${ch.opts[ch.right].toLowerCase()}. ${ch.why}</div>`;
    } else if (chosen !== undefined) verdict = '<div class="verdict">Now press Show me to find out.</div>';
    const extra = (ch.extra ?? []).map((x, k) => `<button type="button" class="btn small" data-extra="${k}">${x.label}</button>`).join('');
    el.innerHTML = `
<ol class="chapters" aria-label="Chapters">${CHAPTERS.map((c, k) => `<li><button type="button" data-ch="${k}" title="${c.title}" aria-label="Chapter ${k + 1}: ${c.title}" aria-current="${k === cur}" class="${opened.has(k) ? 'done' : ''}">${k + 1}</button></li>`).join('')}</ol>
<p class="kicker">Chapter ${cur + 1} · ${ch.kicker}</p>
<h3>${ch.title}</h3>
${ch.body}
<div class="predict">
  <div class="q">Predict first: ${ch.q}</div>
  <div class="opts">${opts}</div>
  ${verdict}
</div>
<div class="row">
  <button type="button" class="btn primary" data-show>Show me</button>
  <button type="button" class="btn" data-explain aria-expanded="${open}">${open ? 'Hide explanation' : 'Explain'}</button>
  ${extra}
</div>
<p class="small muted" data-status>${statusText[cur] ?? ch.watch}</p>
<div class="explain" ${open ? '' : 'hidden'}>${open ? ch.explain(m) : ''}${open && !m ? '<p class="small muted">Numbers marked ~ come from the Validation runs; press Show me to measure your own.</p>' : ''}</div>
<div class="nav">
  <button type="button" class="btn ghost" data-prev ${cur === 0 ? 'disabled' : ''}>← Back</button>
  <button type="button" class="btn" data-next ${cur === CHAPTERS.length - 1 ? 'disabled' : ''}>Next →</button>
</div>`;
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    const ch = CHAPTERS[cur];
    if (b.dataset.ch !== undefined) {
      cur = Number(b.dataset.ch);
      save();
      render();
    } else if (b.dataset.opt !== undefined) {
      if (opened.has(cur)) return;
      pick[cur] = Number(b.dataset.opt);
      render();
    } else if (b.hasAttribute('data-show')) {
      go(cur, ch.run);
    } else if (b.dataset.extra !== undefined) {
      const x = ch.extra[Number(b.dataset.extra)];
      const k = cur;
      if (x.settings) {
        app.setSettings(x.settings);
        statusText[k] = 'Done.';
        render();
      } else if (x.tapIn === 'stance') {
        go(k, async (ctx) => {
          await ctx.waitFor((f) => f.phase[0] < 2, 2);
          await ctx.waitFor((f) => f.phase[0] >= 2, 2);
          await ctx.wait(0.12);
          ctx.tap(0);
          ctx.status('Tapped in stance: watch the extensors (blue) fire harder for a moment, and the paw stay down.');
          await ctx.wait(0.4);
          return measured[k];
        });
      } else if (x.run) go(k, (ctx) => x.run(ctx, measured[k]));
    } else if (b.hasAttribute('data-explain')) {
      if (opened.has(cur)) opened.delete(cur);
      else opened.add(cur);
      render();
    } else if (b.hasAttribute('data-prev')) {
      cur = Math.max(0, cur - 1);
      save();
      render();
    } else if (b.hasAttribute('data-next')) {
      cur = Math.min(CHAPTERS.length - 1, cur + 1);
      save();
      render();
    }
  });

  render();
  return {
    chapters: CHAPTERS.length,
    show(k) {
      cur = Math.max(0, Math.min(CHAPTERS.length - 1, k));
      save();
      render();
    },
    run(k) {
      return go(k, CHAPTERS[k].run);
    },
    measured,
  };
}
