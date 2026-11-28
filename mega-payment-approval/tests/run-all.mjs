// Runs the API suites against a running API. Usage:  npm run seed -- --reset && npm test
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const suites = ['phase2.api.mjs', 'phase3.api.mjs', 'phase5.api.mjs'];
let failed = 0;
for (const s of suites) {
  console.log(`\n━━━━ ${s} ━━━━`);
  const r = spawnSync('node', [path.join(dir, s)], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} suite(s) FAILED` : '\nAll API suites passed');
process.exit(failed ? 1 : 0);
