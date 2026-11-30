// The Glossary tab: the words used on the page, searchable.

const WORDS = [
  ['Activity-based neuron model', 'A way to compute a whole population of similar neurons as one unit: its average voltage and its firing rate between 0 and 1, instead of every spike. The rhythm generator here is built this way (Rybak and colleagues).'],
  ['Alpha-gamma co-activation', 'When a motor neuron fires, the gamma motor neurons that tune the spindles of the same muscle fire too, so the spindles keep reporting while the muscle shortens.'],
  ['Brainstem drive', 'The steady excitation from the mesencephalic locomotor region, relayed by reticulospinal neurons, that switches on the spinal stepping network and sets its pace.'],
  ['Central pattern generator (CPG)', 'A network of neurons that produces a rhythmic motor pattern by itself, without rhythmic input. For walking it sits in the lumbar spinal cord.'],
  ['Clonidine', 'A drug that acts like noradrenaline on α2 receptors. Given to cats with a cut spinal cord it brings back stepping on a treadmill.'],
  ['Commissural interneuron (CIN)', 'An interneuron whose axon crosses the midline of the cord. Here it lets each leg\'s flexor half-centre inhibit the other\'s, so the legs alternate.'],
  ['Curare', 'A poison that blocks the junction between nerve and muscle. The muscles go limp, but the motor nerves keep firing; recording them shows fictive locomotion.'],
  ['Decerebrate cat', 'A cat whose brainstem has been cut above the midbrain (under anaesthesia). It can walk on a treadmill when its locomotor region is stimulated, which made many experiments here possible.'],
  ['Degree of freedom', 'One independent way a body can move. A hinge has one (bend or straighten); a ball and socket has three. The model has ten.'],
  ['Dorsal root', 'The bundle of sensory axons entering the back of the cord. Cutting the dorsal roots (deafferentation) removes all sensory input from the leg.'],
  ['Duty factor', 'The share of the step cycle a paw spends on the ground. Walking: above one half; running: below.'],
  ['E1, E2, E3', 'The three extension phases of the step (Philippson 1905). E1: the leg extends in the air before landing. E2: the paw lands and knee and ankle yield under the weight. E3: the leg pushes until lift-off.'],
  ['EMG', 'Electromyogram: the electrical activity of a muscle recorded by an electrode. Here it is the sum of the action potentials of every motor unit near the electrode.'],
  ['ENG', 'Electroneurogram: the activity of a nerve recorded directly. Used when the muscles are paralysed (fictive locomotion).'],
  ['Extensor', 'A muscle that straightens a joint. In walking the extensors carry the weight in stance: vasti, gastrocnemius, soleus.'],
  ['F', 'Flexion: the first phase of swing. The paw lifts and the hip, knee and ankle bend.'],
  ['Fictive locomotion', 'Rhythmic, alternating bursts in flexor and extensor nerves with no movement at all, in a paralysed animal. Proof that the rhythm is made in the cord.'],
  ['Flexor', 'A muscle that bends a joint. In walking the flexors lift and carry the leg forward in swing: iliopsoas, sartorius, semitendinosus, tibialis anterior.'],
  ['Golgi tendon organ', 'A force sensor where a muscle joins its tendon. Its group Ib fibres report how hard the muscle pulls.'],
  ['Group I stimulation', 'Electrical shocks to a muscle nerve just strong enough to fire its thickest sensory fibres, the Ia and Ib groups.'],
  ['Half-centre', 'One of two groups of neurons that inhibit each other, one for flexion and one for extension. Graham Brown proposed in 1911 that they take turns to make the step.'],
  ['Hill-type muscle', 'A muscle model with a contractile part whose force depends on its length and speed (A. V. Hill), in series with an elastic tendon.'],
  ['Hip interneuron', 'In the model, the relay that carries the hip flexor\'s stretch signal to the flexor half-centre: the hip-angle signal that ends stance.'],
  ['Ia fibre', 'The thickest sensory fibre of a muscle spindle. It reports how fast and how far the muscle is stretched.'],
  ['Ia inhibitory interneuron', 'Excited by the Ia fibres of one muscle, it inhibits the motor neurons of the opposing muscle: reciprocal inhibition.'],
  ['Ib fibre', 'The sensory fibre of a Golgi tendon organ. At rest it inhibits its own muscle; during walking it excites the extensors (reflex reversal).'],
  ['II fibre', 'The secondary sensory fibre of a muscle spindle. It reports how long the muscle is, with little regard to speed.'],
  ['L-DOPA', 'A precursor of dopamine and noradrenaline. In spinal cats it can start fictive or real stepping.'],
  ['Load interneuron', 'In the model, the relay that carries the load signal (paw pads and tendon organs) to the extensor half-centre and to In-E.'],
  ['Mesencephalic locomotor region (MLR)', 'An area in the midbrain whose stimulation makes a decerebrate cat walk, then trot and gallop as the current grows.'],
  ['Monoamines', 'Noradrenaline, serotonin and dopamine. Brainstem neurons release them in the cord, where they raise the excitability of the locomotor network and the gain of sensory pathways.'],
  ['Motor neuron pool', 'All the motor neurons that supply one muscle. They are recruited from small to large as their drive grows (the size principle).'],
  ['Motor unit', 'One motor neuron and the muscle fibres it drives. Each muscle here is built from 60 of them, with different sizes and twitch speeds.'],
  ['Muscle spindle', 'A capsule of small muscle fibres inside a muscle, wrapped by sensory endings (Ia and II) that fire when the muscle is stretched.'],
  ['Pattern formation', 'The layer between the rhythm generator and the motor neurons that decides which muscles fire in each part of the phase, and how hard.'],
  ['Persistent sodium current (I_NaP)', 'A sodium current that stays on while the cell is depolarised and slowly inactivates. It lets a half-centre burst on its own and then tire.'],
  ['Positive force feedback', 'During walking, the extensors\' tendon organs excite their own motor neurons: the harder the muscle pulls under load, the more it is driven.'],
  ['Reciprocal inhibition', 'When a muscle is driven, its opponent is inhibited through Ia inhibitory interneurons, so the two do not fight.'],
  ['Reflex reversal', 'The same stimulus producing opposite responses in different phases of the step, like a touch on the paw flexing the leg in swing and extending it in stance.'],
  ['Renshaw cell', 'An inhibitory interneuron excited by the motor neurons\' own axon branches. It feeds back onto the same motor neurons (recurrent inhibition).'],
  ['Rhythm generator', 'The part of the CPG that sets the timing: when each phase starts and how long it lasts.'],
  ['Spinal cat', 'A cat whose spinal cord has been cut, usually at the lower thoracic level. With training, and sometimes drugs, its hind legs walk on a treadmill.'],
  ['Split-belt treadmill', 'A treadmill with one belt per side, so the two legs can walk at different speeds.'],
  ['Stance', 'The part of the step when the paw is on the ground and carries weight: phases E2 and E3.'],
  ['Step cycle', 'One full step of a leg, from one lift-off to the next: swing then stance.'],
  ['Stumbling corrective reaction', 'A touch on the top of the paw in swing makes the leg flex more and lift over the obstacle (Forssberg 1979).'],
  ['Swing', 'The part of the step when the paw is in the air: phases F and E1.'],
  ['Yield', 'The small bending of the knee and ankle in E2, as the paw takes the weight while the extensors already pull.'],
];

export function createGlossary(el) {
  el.innerHTML = `<h3>Glossary</h3>
<input type="search" class="search" placeholder="Search ${WORDS.length} terms" aria-label="Search the glossary">
<dl class="words"></dl>
<p class="small muted" data-none hidden>No term matches.</p>`;
  const list = el.querySelector('.words');
  const none = el.querySelector('[data-none]');
  const input = el.querySelector('.search');
  const items = WORDS.slice()
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([term, text]) => {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = text;
      list.append(dt, dd);
      return { dt, dd, hay: `${term} ${text}`.toLowerCase() };
    });
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    for (const it of items) {
      const on = !q || it.hay.includes(q);
      it.dt.hidden = !on;
      it.dd.hidden = !on;
      if (on) shown += 1;
    }
    none.hidden = shown > 0;
  });
  return {
    find(word) {
      input.value = word;
      input.dispatchEvent(new Event('input'));
    },
  };
}
