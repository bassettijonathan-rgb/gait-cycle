// The narrator under the stage: one or two sentences on what is happening
// now. In slow motion it follows the four phases of the left leg's step;
// at faster speeds it sums up the gait, since the phases fly by. Lab
// actions and settings get a note of their own for a few seconds.

const PHASE_NAMES = ['F', 'E1', 'E2', 'E3'];
const PHASE_LONG = ['flexion', 'first extension', 'second extension', 'third extension'];

const PHASE_TEXT = [
  'The left paw lifts off. Iliopsoas and the sartorius swing the thigh forward; semitendinosus and tibialis anterior bend the knee and ankle so the paw clears the belt.',
  'Still in the air, the knee and ankle start to open. The vasti and the ankle extensors switch on before the paw lands, ready for the weight.',
  'The paw lands and takes the weight. Knee and ankle give a little while their extensors fire: the muscles lengthen as they pull, like springs.',
  'The extensors push as the belt carries the paw back. The hip extends and stretches its flexor; that stretch, and the paw unloading, will end the stance.',
];

const BLOCK_TEXT = {
  ankleExt: 'Gastrocnemius and soleus are paralysed on the left: the ankle collapses under the weight and the stance is short.',
  kneeExt: 'The vasti and rectus femoris are paralysed on the left: the knee buckles as the paw takes weight.',
  hipFlex: 'Iliopsoas and both sartorius heads are paralysed on the left: the thigh barely swings forward and the paw lands short.',
  kneeFlex: 'Semitendinosus is paralysed on the left: the knee bends less in swing and the paw drags closer to the belt.',
  ankleFlex: 'Tibialis anterior is paralysed on the left: the ankle cannot lift the paw in swing, so the toes scuff the belt.',
};

export function createNarrator(textEl, chipEl, app) {
  let note = null; // {text, until (wall ms)}
  let lastText = '';
  let lastChip = '';
  let phaseShown = -1;
  let phaseSince = 0;

  function setText(t) {
    if (t === lastText) return;
    lastText = t;
    textEl.textContent = t;
  }

  function setChip(html) {
    if (html === lastChip) return;
    lastChip = html;
    chipEl.innerHTML = html;
  }

  function stats() {
    const steps = app.traces.stepsOf(0).slice(-3);
    if (steps.length < 2) return null;
    const m = (f) => steps.reduce((s, x) => s + f(x), 0) / steps.length;
    return { swing: m((s) => s.tTD - s.tLO), stance: m((s) => s.tEnd - s.tTD), cycle: m((s) => s.tEnd - s.tLO) };
  }

  function summary(frame) {
    const s = app.state.settings;
    if (s.curare) return 'Curare: every muscle is paralysed and the body is held in a frame, yet the motor nerves still burst in rhythm, flexors and extensors in turn. This is fictive locomotion: the rhythm comes from the spinal cord itself.';
    if (s.spinal && !(s.drug > 0)) return 'The spinal cord is cut above the lumbar segments: no drive and no monoamines arrive from the brainstem. The rhythm generators fall silent and the legs stop stepping.';
    if (s.spinal) return `The drug (${Math.round(s.drug * 100)} %) excites the isolated cord in place of the brainstem, and restores the monoamines that let the senses reach the rhythm generator. The hind legs walk again, a fifth of their weight carried by the harness.`;
    if (s.hipHold !== null && s.hipHold !== undefined) return `The left hip is held at ${s.hipHold}°, short of full extension. The leg stays in stance: swing does not start until the hip extends and its flexor is stretched.`;
    if (s.deafferent) return 'The dorsal roots are cut: no signal from spindles, tendon organs or paw pads reaches the cord. The rhythm runs on, but nothing ties the step to the belt or to the load.';
    if (s.block && s.block !== 'none') return BLOCK_TEXT[s.block] ?? '';
    const st = stats();
    if (s.split) {
      return st
        ? `Split belts: left ${s.splitL.toFixed(2)} m/s, right ${s.splitR.toFixed(2)} m/s. The two legs keep one rhythm, a step every ${st.cycle.toFixed(2)} s, but the leg on the slow belt stands longer.`
        : `Split belts: left ${s.splitL.toFixed(2)} m/s, right ${s.splitR.toFixed(2)} m/s.`;
    }
    const harness = s.bws > 0 ? ` A harness carries ${Math.round(s.bws * 100)} % of the hind weight, so the extensors have less to do.` : '';
    if (!st) return `The belt starts to move at ${s.speed.toFixed(2)} m/s and the legs begin to step.${harness}`;
    return `Walking at ${frame.belt[0].toFixed(2)} m/s: each leg swings for ${st.swing.toFixed(2)} s and stands for ${st.stance.toFixed(2)} s, the two legs half a cycle apart.${harness} Slow the clock down to follow the four phases.`;
  }

  function update(frame) {
    if (!frame) return;
    const p = frame.phase[0];
    const stance = p >= 2;
    const s = app.state.settings;
    const held = s.curare;
    setChip(
      `Left leg <b style="background:var(${stance ? '--stance' : '--swing'})">${PHASE_NAMES[p]}</b> ${held ? 'fictive' : stance ? 'stance' : 'swing'} · right leg <b style="background:var(${frame.phase[1] >= 2 ? '--stance' : '--swing'})">${PHASE_NAMES[frame.phase[1]]}</b>`,
    );
    const now = performance.now();
    if (note && now < note.until) {
      setText(note.text);
      return;
    }
    note = null;
    const special = s.curare || s.spinal || s.deafferent || (s.hipHold !== null && s.hipHold !== undefined) || (s.block && s.block !== 'none') || s.split;
    const slow = app.state.rate <= 0.25 && app.state.playing;
    if (slow && !special) {
      // keep each phase's text up at least 2.5 s of wall time
      if (p !== phaseShown && now - phaseSince > 2500) {
        phaseShown = p;
        phaseSince = now;
      }
      if (phaseShown >= 0) {
        setText(`${PHASE_NAMES[phaseShown]}, ${PHASE_LONG[phaseShown]}: ${PHASE_TEXT[phaseShown]}`);
        return;
      }
    }
    phaseShown = -1;
    setText(summary(frame));
  }

  return {
    update,
    note(text, seconds = 6) {
      note = { text, until: performance.now() + seconds * 1000 };
      setText(text);
    },
    phaseText: PHASE_TEXT,
  };
}
