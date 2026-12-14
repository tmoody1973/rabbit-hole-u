// Compress every accepted raw model into public/models/ with glTF Transform:
// meshopt geometry, WebP textures capped at 1K, and a per-file simplify ratio
// where a model is over its triangle budget (8,000 building, 1,500 prop).
// Run: node assets/compress.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RAW = 'assets/models/raw';
const OUT = 'public/models';
const BUDGET_BYTES = 6 * 1024 * 1024;

// ponytail: ratios hardcoded from the measured raw triangle counts (2026-12-14);
// recompute if a model is regenerated.
const SIMPLIFY = {
  trophy_case: 0.78, // 9,436 tri
  workshop: 0.95, // 8,403
  registrar: 0.97, // 8,194
  cap: 0.93, // 1,603
  tote: 0.79, // 1,904
  mortarboard: 0.88, // 1,704
};

const MODELS = [
  'library', 'workshop', 'lecture_hall', 'station', 'registrar', 'trophy_case', 'bookstore',
  'cap', 'tote', 'mortarboard',
  'student-walk', 'student-nod',
  'tabs', 'tabs-idle', 'tabs-walk', 'tabs-wave',
];

mkdirSync(OUT, { recursive: true });
let total = 0;
for (const name of MODELS) {
  const out = join(OUT, `${name}.glb`);
  const ratio = SIMPLIFY[name];
  const args = [
    'gltf-transform', 'optimize', join(RAW, `${name}.glb`), out,
    '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '1024',
    ...(ratio ? ['--simplify', 'true', '--simplify-ratio', String(ratio), '--simplify-error', '0.01'] : ['--simplify', 'false']),
  ];
  execFileSync('npx', args, { stdio: ['ignore', 'ignore', 'inherit'] });
  const bytes = statSync(out).size;
  total += bytes;
  console.log(`${name.padEnd(14)} ${(bytes / 1024).toFixed(0).padStart(6)} KB`);
}
console.log(`total          ${(total / 1024).toFixed(0).padStart(6)} KB (budget ${BUDGET_BYTES / 1024} KB)`);
if (total > BUDGET_BYTES) {
  console.error('FAIL: compressed models exceed the 6 MB budget');
  process.exit(1);
}
