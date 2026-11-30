// The built page follows the Artifact rules: one fragment with its own title,
// fonts from Google only, no external scripts, a safe inline script, and the
// Validation results inside.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { checkList } from '../../src/sim/validation.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = await readFile(join(root, 'dist/index.html'), 'utf8');
const results = JSON.parse(await readFile(join(root, 'dist/validation.json'), 'utf8'));

// checks the model is known to miss with the default seed (see README,
// Validation): any other failure breaks the build
const KNOWN_GAPS = ['grf', 'ip-swing', 'stumble-swing'];

test('the page is a fragment with a short title in its first 8 KB', () => {
  assert.ok(!/<!doctype|<(html|head|body)[\s>]/i.test(html), 'no document skeleton');
  const m = html.slice(0, 8192).match(/<title>([^<]+)<\/title>/);
  assert.ok(m, 'title present');
  assert.equal(m[1], 'Gait Cycle');
  assert.ok(html.includes('name="claude:viewport-fit-sides"'), 'side gutter promise');
  assert.ok(/<meta charset="utf-8">/i.test(html.slice(0, 1024)), 'charset first');
});

test('only Google Fonts is loaded from outside', () => {
  const urls = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
  for (const u of urls) assert.ok(/^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/.test(u), u);
  assert.ok(!/<script[^>]+src=/i.test(html), 'no external scripts');
});

test('the inline script cannot close itself early', () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.ok(!scripts[0][1].includes('<!--'));
});

test('the page stays small', () => {
  assert.ok(html.length < 1024 * 1024, `${html.length} bytes`);
});

test('the Validation results of the build are complete and embedded', () => {
  assert.equal(results.total, checkList().length, 'every check ran');
  assert.ok(html.includes(JSON.stringify(results.checks[0].name).slice(1, -1)), 'results embedded in the page');
  const failed = results.checks.filter((c) => !c.pass).map((c) => c.id);
  assert.deepEqual(failed, KNOWN_GAPS, 'only the known gaps fail');
});
