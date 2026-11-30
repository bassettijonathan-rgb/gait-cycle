# Gait Cycle

Watch a cat's hind legs walk on a treadmill, from the spinal network that makes the rhythm to the muscles that pull on the joints, and see the step cycle of Kandel's Figure 33-4 drawn as it happens.

**Play:** https://claude.ai/artifact/J2uwBV1h4P5U5YzeSthcDb

A browser simulation of the hind half of a walking cat. Twenty muscles made of motor units pull on a planar skeleton with ten degrees of freedom; a spinal locomotor network of 141 neuron populations drives them, and reads back what the muscle spindles, tendon organs and paw pads report. Nothing is animated or scripted: the four phases of the step (F, E1, E2, E3), the extensors firing before the paw lands, the knee yielding under the weight, stance shortening on a faster belt, the legs alternating, and what happens after curare, a spinal cut or a held hip all come out of the cells, the muscles and the physics.

## What you can do

- **Watch it walk.** Belt speed from 0.3 to 0.9 m/s, time at 1×, ½×, ¼× or 1/10×. Muscles are drawn along their real paths and glow as they contract; the paw pads show their load. A narrator says what is happening in each phase, and the phase chip names the phase of each leg.
- **The step-cycle chart.** Joint angles of the hip, knee and ankle over the EMG of nine muscles, as in Kandel's Figure 33-4 (after Engberg & Lundberg 1969). Live, newest on the right, or the last steps averaged and stretched to one length. Left or right leg.
- **The spinal network.** A diagram of the left half of the cord: brainstem drive, the rhythm generator's two half-centres, the pattern formation layer, ten motor neuron pools and the sensory relays. Each population glows with its activity; tap one for what it does.
- **Learn.** Ten chapters: the four phases, getting ready to land, faster belt and shorter stance, the rhythm comes from the cord (curare), two half-centres, no swing until the hip is back, a loaded leg stays down, one touch two answers, split belts, a spinal cat walks again. Each asks you to predict first, runs the experiment for you (Show me), then explains it with the numbers measured in your run.
- **Lab.** Split belts, a harness that carries part of the weight, taps on the paw in swing or stance, a shock to the ankle extensors' nerve, paralysed muscle groups, curare, cut dorsal roots, a cut spinal cord and a drug, a clamp on the hip. A log keeps every step's timing, knee flexion and paw clearance.
- **Joints.** The model's ten degrees of freedom, and the four it keeps per leg against the seven a real cat's hip, knee, ankle and toes have: each joint's angle now and its range over the last step, and the muscles that move it.
- **Validation.** 26 checks of the model against numbers measured in cats, with sources. The results computed at build time show at once; Run again repeats them in your browser.
- **Glossary.** 48 terms, searchable.

## The model

**Body.** A side view of the hind half of a 4 kg cat. The front of the body rests on a still platform: the shoulder slides along a rail at a fixed height, so the trunk can slide and tilt (2 degrees of freedom). Each hind leg bends at the hip, knee, ankle and the toes (metatarsophalangeal joint), one degree of freedom each (8). Segment lengths after Prilutsky et al. (2022), masses after Hoy & Zernicke (1985); the hind legs carry about 42% of the weight. The equations of motion of this planar tree of bodies (Lagrange, with absolute segment angles) are integrated every 0.1 ms. Each paw has three contact points (main pad, toe pads, heel) that press into the belt like stiff, damped cushions and grip it with friction; a planted paw is carried back at belt speed. Joint capsules and ligaments give soft limits.

**Muscles.** Ten per leg: iliopsoas, medial and anterior sartorius, rectus femoris, the vasti, semitendinosus with posterior biceps, anterior biceps with semimembranosus, tibialis anterior, gastrocnemius and soleus. Each is a Hill-type muscle-tendon unit (Zajac 1989; curves after Thelen 2003, Millard et al. 2013), with an elastic tendon where it matters (rectus femoris, vasti, tibialis anterior, gastrocnemius, soleus). Paths run from origin to insertion through via points and pulleys at the joints, so the moment arms and their change with angle follow from the anatomy. Strength, fibre length and pennation after Sacks & Roy (1982) and Prilutsky, Herzog & Allinger (1996). Each muscle is made of 60 motor units (Fuglevand, Winter & Patla 1993): small units first, each spike adds a twitch, and the EMG is the sum of the units' action potentials.

**Senses.** Spindle primary (Ia) and secondary (II) endings after the model Prochazka & Gorassini (1998) fitted to walking cats, with fusimotor drive that follows the muscle's own motor neurons; Golgi tendon organs (Ib) respond to active force (Houk & Henneman 1967); the paw pads report load; a tap on the top of the paw excites its skin.

**Spinal network.** The two-level central pattern generator of Rybak, McCrea and colleagues (Rybak et al. 2006; McCrea & Rybak 2008; Markin et al. 2010), as activity-based populations. Per leg: a rhythm generator with flexor and extensor half-centres (persistent sodium current, mutual inhibition through interneurons), a pattern formation layer (flexors, extensors, a lift-off unit for phase F and a touch-down unit that drives the knee and ankle extensors before contact, phase E1), motor neuron pools with Ia inhibitory interneurons and Renshaw cells. Commissural interneurons make the legs alternate. Sensory pathways: the hip flexor's stretch excites the flexor half-centre (the hip-angle signal that ends stance); load from the paw pads and the extensors' tendon organs excites the extensor half-centre and holds off swing; stretch reflexes; positive force feedback to the extensors in stance; the stumbling corrective reaction. The brainstem sends a drive that sets the pace and monoamines that set the gain of the sensory relays.

The model runs in a Web Worker: physics every 0.1 ms, neurons every 0.5 ms. The same seed gives the same motor units and the same run.

## Validation

With the default seed (the one the page uses), 23 of the 26 checks pass:

| Check | Model | Real | Source |
| --- | --- | --- | --- |
| **Step timing and speed** | | | |
| Step cycle at 0.4 m/s | 0.78 s | 0.65 to 0.9 s | Cats on a treadmill at 0.4 m/s: 0.71–0.83 s per cycle (Prilutsky, Herzog & Allinger 1996). |
| Step cycle at 0.8 m/s | 0.64 s | 0.5 to 0.65 s | Same cats at 0.8 m/s: 0.57–0.62 s per cycle (Prilutsky, Herzog & Allinger 1996). |
| Faster belt: stance gets shorter | 26 % shorter, 0.4 → 0.8 m/s | 18 to 45 % shorter, 0.4 → 0.8 m/s | Hind legs walking with the front paws on a platform: stance 40 % shorter from 0.4 to 1.0 m/s, so about 27 % by 0.8 m/s (Harnie et al. 2022; Halbertsma 1983). |
| Faster belt: swing stays about the same | -1 % change, 0.4 → 0.8 m/s | -15 to 15 % change, 0.4 → 0.8 m/s | Swing duration has no significant speed effect (Harnie et al. 2022; Goslow et al. 1973; Halbertsma 1983). |
| Share of the cycle spent in stance at 0.6 m/s | 0.58 | 0.55 to 0.72 | Walking cats: stance about 60–70 % of the cycle (Goslow et al. 1973; Halbertsma 1983). |
| Left and right legs alternate | 0.49 of a cycle apart | 0.45 to 0.55 of a cycle apart | In a walk the two hind legs lift half a cycle apart (English 1979; Kandel, Principles of Neural Science, ch. 33). |
| Peak downward force under a hind paw | 56 % of body weight ✗ | 30 to 52 % of body weight | Cats walking at 0.7 m/s: 41 ± 7 % of body weight per hind paw (Schnabl-Feichter et al. 2018); about 40 % (Corbee et al. 2014). |
| Knee bends most in early swing (F) | 69 ° (smallest knee angle) | 55 to 85 ° (smallest knee angle) | Knee angle falls to about 60–70° in swing (Engberg & Lundberg 1969, Kandel Fig. 33-4; Goslow et al. 1973). |
| Knee gives way a little as the paw takes weight (E2) | 4.6 ° of knee flexion | 4 to 20 ° of knee flexion | Knee and ankle flex by roughly 5–15° just after contact while their extensors fire (Engberg & Lundberg 1969; Goslow et al. 1973). |
| Hip swings through | 45 ° per step | 22 to 50 ° per step | Hip (thigh) excursion in walking: about 30–45° (Goslow et al. 1973; Harnie et al. 2022). |
| **Which muscles fire when** | | | |
| Ankle extensors switch on before the paw lands (E1) | 92 ms before contact | 15 to 120 ms before contact | Extensor EMG starts in late swing, tens of milliseconds before contact (Engberg & Lundberg 1969; Kandel Fig. 33-4). |
| Knee extensors (vasti) switch on before the paw lands | 95 ms before contact | 5 to 120 ms before contact | Vastus EMG begins at the end of E1 (Engberg & Lundberg 1969; Kandel Fig. 33-4). |
| Hip flexor (iliopsoas) fires in swing | 0.55 of its activity ✗ | 0.7 to 1 of its activity | Iliopsoas is a swing-phase muscle (Engberg & Lundberg 1969; Kandel Fig. 33-4). |
| Hip flexor and knee extensor take turns | -0.92 correlation | -1 to -0.3 correlation | Flexors burst in swing, extensors in stance (Sherrington; Engberg & Lundberg 1969). |
| **The rhythm comes from the cord** | | | |
| Paralysed with curare, the motor nerves still burst in rhythm | 0.56 s per cycle | 0.4 to 1.5 s per cycle | Fictive locomotion: with no movement at all, flexor and extensor nerves keep alternating (Grillner & Zangger 1979; Brown 1911). |
| In fictive locomotion flexor and extensor nerves alternate | -0.99 correlation | -1 to -0.3 correlation | Grillner & Zangger 1979; McCrea & Rybak 2008. |
| Cutting the cord stops the stepping | 0 steps in 2.5 s | 0 to 1 steps in 2.5 s | Right after a spinal cut, with no drive from the brainstem, the hind legs stop stepping (Kandel ch. 33; Rossignol 1996). |
| A drug that excites the cord brings the stepping back | 11 steps in 3.5 s | 4 to 40 steps in 3.5 s | Spinal cats step on a treadmill after L-DOPA or clonidine, part of their weight supported (Grillner & Zangger 1979; Forssberg & Grillner 1973; Barbeau & Rossignol 1987). Here a fifth of the hind weight is carried from the cut on. |
| **Senses shape the step** | | | |
| A hip that cannot extend does not swing | 6.6 × normal stance | 2 to 100 × normal stance | Swing starts only once the hip is extended; holding it back keeps the leg in stance (Grillner & Rossignol 1978; Andersson & Grillner 1983). |
| Let go, the held leg soon swings | 0.21 s after release | 0 to 0.6 s after release | Grillner & Rossignol 1978. |
| Exciting ankle extensor tendon organs prolongs stance | 23 % longer stance | 15 to 150 % longer stance | Group I stimulation of the gastrocnemius nerve in stance lengthens the extensor burst and delays swing (Whelan, Hiebert & Pearson 1995; Duysens & Pearson 1980). |
| A tap on the paw in swing lifts the leg higher | 0.6 ° more knee flexion ✗ | 4 to 40 ° more knee flexion | Stumbling corrective reaction: in swing, a touch on the top of the paw flexes knee and hip over the obstacle (Forssberg 1979). |
| The same tap in stance excites the extensors instead | 10 % more extensor EMG | 5 to 300 % more extensor EMG | Reflex reversal: in stance the same stimulus excites extensors (Forssberg, Grillner & Rossignol 1975; Forssberg 1979). |
| On split belts both legs keep one rhythm | 1.000 ratio of cycle times | 0.95 to 1.05 ratio of cycle times | Left and right hind legs keep the same cycle on belts at different speeds (Forssberg et al. 1980; Frigon et al. 2013). |
| The leg on the slow belt spends longer in stance | 0.03 s longer | 0.03 to 0.5 s longer | Forssberg et al. 1980; Frigon et al. 2013. |
| Carrying half the weight in a harness weakens the ankle extensors | 20 % less EMG in early stance | 15 to 70 % less EMG in early stance | Load feedback supplies a large part of ankle extensor activity in stance (Hiebert & Pearson 1999; Donelan & Pearson 2004). Measured as gastrocnemius and soleus EMG in the first 150 ms after the paw lands. |

**The three misses.**

- *Peak force under a hind paw:* 56% of body weight, against 30 to 52% in cats. The front of the trunk rides on a rail instead of standing on forelegs, so the hind legs can push against it harder than a free body would let them.
- *Iliopsoas in swing:* only 55% of its activity falls in swing, against at least 70%. The flexor half-centre takes over while the paw is still loaded (the paw lifts only once the other leg carries the weight), and the stretched hip flexor's spindles keep it firing through late stance.
- *A tap in swing:* the knee flexes 0.6° more, against at least 4°. The tap does reach the knee flexors, but in the model the flexor phase is short and the knee is already near its most flexed, so the leg hardly lifts higher.

**Speed beyond the checks.** Stance shortens from 0.4 to 0.6 m/s (0.53 to 0.34 s) but lengthens again above that (0.39 s at 0.8 m/s, 0.42 s at 0.9 m/s), while in cats it keeps shortening. The speed checks compare 0.4 with 0.8 m/s, so they do not show this; the Lab's step log does.

**Other seeds.** With 20 other seeds (other motor units; `npm run seeds`), 22.9 of the 26 checks pass on average. Eighteen seeds miss the same three; one also misses the split-belt stance difference (0.028 s against at least 0.03 s) and one the tendon organ shock (stance 14% longer against at least 15%).

## Simplifications

- **The hind half only, in one plane.** No forelegs, no balance from side to side, no head. The front of the trunk rides on a rail at a fixed height. Each joint keeps only its flexion and extension; the hip's abduction and rotation and the foot's many small joints are left out (the Joints tab counts them).
- **Muscles are grouped.** The vasti are one muscle, the two heads of gastrocnemius one, semitendinosus with posterior biceps one, anterior biceps with semimembranosus one. The toes have no muscles: the digital flexors, plantar ligaments and pads are a spring.
- **Neurons are populations, motor units spike.** The network computes each population's average activity (Rybak's activity-based model), not single spikes. Only the motor units spike, for force and EMG.
- **The brainstem is two numbers.** A drive that grows with belt speed and a monoamine level. No cortex, no vision, no anticipation of obstacles, and no learning: the slow adaptation of a split-belt walk over minutes is not modelled.
- **Tuned, then checked.** Thirty-one parameters of the network (connection weights and the brainstem drive) were fitted with an evolution strategy (CMA-ES) so that the Validation checks come into range together at the default seed, with extra costs for an ankle that locks straight and for stance not shortening step by step with speed. The checks therefore show that one mechanism can produce all these behaviours at once; they are not independent predictions. The runs with 20 other seeds (other motor units) show how robust the fit is.
- **Experiments are idealized.** Curare paralyses every muscle completely and the body hangs still in a frame. The spinal cut removes drive and monoamines at once; the drug is one excitation level, and the harness then carries a fifth of the hind weight, as experimenters support spinal cats on the treadmill. The tap is a brief excitation of the paw's skin, not an obstacle.
- **Contact is three points per paw** on a flat, rigid belt, with one friction coefficient.

## Sources

Kandel, Koester, Mack & Siegelbaum, *Principles of Neural Science*, 6th ed., ch. 33 (Fig. 33-4 after Engberg & Lundberg 1969). Philippson 1905 (phases F, E1, E2, E3). Graham Brown 1911 (half-centres). Goslow, Reinking & Stuart 1973 (joint angles, step timing). Halbertsma 1983; Harnie et al. 2022 (step timing and speed). English 1979 (alternation). Grillner & Zangger 1979; Forssberg & Grillner 1973; Barbeau & Rossignol 1987 (spinal cats, drugs). Andersson & Grillner 1983; Grillner & Rossignol 1978 (hip position and swing). Duysens & Pearson 1980; Whelan, Hiebert & Pearson 1995 (load and tendon organs). Forssberg, Grillner & Rossignol 1975; Forssberg 1979 (stumbling corrective reaction, reflex reversal). Forssberg, Grillner, Halbertsma & Rossignol 1980; Frigon et al. 2013 (split belts). Hiebert & Pearson 1999; Donelan & Pearson 2004 (unloading). Prochazka & Gorassini 1998 (spindles). Houk & Henneman 1967 (tendon organs). Fuglevand, Winter & Patla 1993 (motor units). Rybak et al. 2006; McCrea & Rybak 2008; Markin et al. 2010 (two-level CPG). Prilutsky, Herzog & Allinger 1996; Sacks & Roy 1982; Hoy & Zernicke 1985; Prilutsky et al. 2022 (anatomy).

## Run it

Requires Node 20 or later.

```sh
npm ci
npm test              # unit tests: muscle curves, senses, determinism, first steps, worker protocol, page rules (seconds)
npm run test:long     # long runs: three speeds, 20 s of walking, curare, spinal cut, held hip, split belts (about a minute)
npm run build         # runs every check, then writes dist/index.html and dist/validation.json
npm run test:browser  # the built page in Chromium at desktop and phone width (CHROMIUM_PATH to use another)
npm run seeds         # every check on 20 other seeds
```

`npm run build:quick` rebuilds the page with the last saved check results. CI runs the tests, rebuilds the page, fails if the committed `dist/` differs from a fresh build, and runs the browser test.

## Layout

- `src/sim/` the model: `anatomy.js` (segments, joints, muscles, pads, with sources), `body.js` and `mechanics.js` (multibody dynamics), `contact.js` (paws and belt), `muscle.js` (muscle-tendon units and their paths), `units.js` (motor units and EMG), `senses.js` (spindles, tendon organs), `neurons.js` (activity-based populations), `spinal.js` (the locomotor network and its weights), `sim.js` (everything together, phases and steps), `server.js` (message interface for the worker), `experiments.js` and `validation.js` (standard runs and the checks).
- `src/app/` the page: `main.js`, `stage.js` (the cat), `chart.js` (the step-cycle chart), `circuit.js` (the network diagram), `narrator.js`, `learn.js`, `lab.js`, `joints.js`, `checks.js`, `glossary.js`, `style.css`, `index.html`.
- `tools/build-artifact.mjs` bundles everything into one HTML fragment (the worker inlined as a Blob) for a claude.ai Artifact; `tools/validate.mjs` prints the checks; `tools/seeds.mjs` runs them on other seeds.
- `test/unit`, `test/long`, `test/browser`.
