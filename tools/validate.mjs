// Runs every Validation check in Node and prints the results.
//
//   node tools/validate.mjs [group ...]

import { runValidation } from '../src/sim/validation.js';

const only = process.argv.slice(2);
const r = await runValidation(null, only.length ? only : null);
for (const c of r.checks) {
  const v = c.value === null ? '–' : c.value.toFixed(c.digits);
  console.log(`${c.pass ? 'pass' : 'FAIL'}  ${c.id.padEnd(18)} ${v.padStart(8)} ${c.unit}  [${c.target.join(', ')}]  ${c.name}`);
}
console.log(`\n${r.passed}/${r.total} checks pass (${r.seconds.toFixed(0)} s)`);
