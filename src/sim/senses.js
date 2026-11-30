// Sensory endings in the muscles and the paw.
//
// Muscle spindle primary (group Ia) and secondary (group II) endings, after
// the model Prochazka and Gorassini (1998) fitted to recordings from walking
// cats; Golgi tendon organs (group Ib) fire in proportion to tendon force.
//
//   Ia = 80 + 4.3 v^0.6 + 2 d + 50 g     impulses/s
//   II = 80 + 13.5 d + 20 g
//   Ib = 333 (F - 0.9 Fpassive) / F0
//
// d: stretch of the muscle fibres beyond their length in the standing pose
// (mm); v: their stretch speed (mm/s, the power keeps its sign); g: the
// fusimotor (gamma) drive, which rises with the muscle's own motor neurons
// (alpha-gamma co-activation). What the spinal cord receives is taken as
// the rate above the resting discharge of 80 impulses/s, in units of 100
// impulses/s.

export const REST_RATE = 80;

export function iaRate(dmm, vmms, gamma) {
  const vt = vmms >= 0 ? vmms ** 0.6 : -((-vmms) ** 0.6);
  const r = REST_RATE + 4.3 * vt + 2 * dmm + 50 * gamma;
  return r > 0 ? r : 0;
}

export function iiRate(dmm, gamma) {
  const r = REST_RATE + 13.5 * dmm + 20 * gamma;
  return r > 0 ? r : 0;
}

// tendon organs are far more sensitive to the force of contracting fibres
// than to passive stretch (Houk & Henneman 1967): passive force counts a
// tenth
export function ibRate(force, F0, passive = 0) {
  const r = (333 * (force - 0.9 * Math.min(force, passive))) / F0;
  return r > 0 ? r : 0;
}

// rate -> input to the network. Ia: only the part above the resting
// discharge counts (stretch velocity signal). II: the length signal keeps a
// tonic part at the standing pose, so shortening also lowers it (this gives
// a resting muscle its tone and makes the stretch reflex a position servo).
export const II_FLOOR = 30;
export const toInput = (rate) => (rate > REST_RATE ? (rate - REST_RATE) / 100 : 0);
export const iiInput = (rate) => (rate > II_FLOOR ? (rate - II_FLOOR) / 100 : 0);
export const ibInput = (rate) => rate / 100;

// paw pads: normal force on the pads, in units of 10 N
export const SKIN_SCALE = 10;
