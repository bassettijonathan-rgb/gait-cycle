// Prints each muscle's moment arm at the hip, knee and ankle over the range
// a walking cat uses, from the muscle paths in src/sim/anatomy.js.
// Positive = extends the joint, negative = flexes it (cm).
//
//   node tools/moment-arms.mjs

import { Body } from '../src/sim/body.js';
import { createMuscles } from '../src/sim/muscle.js';
import { REFERENCE_POSTURE, DEG } from '../src/sim/anatomy.js';

const body = new Body({ shoulderHeight: 0.25 });
const muscles = createMuscles(body).filter((m) => m.side === 'L');
const ref = { ...REFERENCE_POSTURE };

function lengthAt(m, legs) {
  body.setPosture(0, 0, [legs, legs]);
  return m.geometry(body);
}

const sweeps = {
  hip: [60, 75, 90, 105, 120, 135],
  knee: [60, 75, 90, 105, 120, 135],
  ankle: [70, 85, 100, 115, 130, 145],
};

for (const joint of Object.keys(sweeps)) {
  console.log(`\n${joint} angle (deg):`.padEnd(14) + sweeps[joint].map((a) => String(a).padStart(7)).join(''));
  for (const m of muscles) {
    const row = sweeps[joint].map((a) => {
      const p = { ...ref, [joint]: a * DEG };
      const d = 0.5 * DEG;
      const Lp = lengthAt(m, { ...p, [joint]: p[joint] + d });
      const Lm = lengthAt(m, { ...p, [joint]: p[joint] - d });
      const r = -(Lp - Lm) / (2 * d);
      return (r * 100).toFixed(2).padStart(7);
    });
    if (row.some((x) => Math.abs(parseFloat(x)) > 0.005)) console.log(`  ${m.id.padEnd(11)}${row.join('')}`);
  }
}

body.setPosture(0, 0, [ref, ref]);
console.log('\nreference posture lengths (cm):');
for (const m of muscles) console.log(`  ${m.id.padEnd(5)} ${(m.geometry(body) * 100).toFixed(2)}  lopt ${(m.lopt * 100).toFixed(1)}`);
const hipY = body.jy[1];
const legs = [1, 2, 3, 4].map((k) => [body.jx[k].toFixed(3), body.jy[k].toFixed(3)]);
console.log('\njoints (hip, knee, ankle, mtp) relative to shoulder rail at 0.25 m:', legs.map((p) => p.join(',')).join('  '));
console.log('hip height above the rail base:', hipY.toFixed(3));
