// Bundled into skill/changemap/scripts/changemap.mjs (yarn build:skill), so the skill needs only node.
//
// node changemap.mjs check <file.json...>          check changemaps, exit 1 on problems
// node changemap.mjs link [--open] <file.json...>  check, then print a viewer link that carries the files
//                                                  (after #, so they never reach a server); --open opens it
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { check } from '../core/check.js';

const VIEWER = process.env.CHANGEMAP_VIEWER ?? 'https://nofuture2077.github.io/changemap/';
const usage = 'usage: changemap.mjs check <file.json...> | link [--open] <file.json...>';

const [command, ...args] = process.argv.slice(2);
const open = args.includes('--open');
const files = args.filter((a) => a !== '--open');
if (!['check', 'link'].includes(command) || files.length === 0) {
  console.error(usage);
  process.exit(2);
}

const docs = [];
let failed = false;
for (const file of files) {
  let doc;
  let problems;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
    problems = check(doc);
  } catch (e) {
    problems = [e.message];
  }
  if (problems.length) {
    failed = true;
    console.error(`✗ ${file}`);
    for (const p of problems) console.error(`  - ${p}`);
  } else {
    if (command === 'check') console.log(`✓ ${file}`);
    docs.push(doc);
  }
}
if (failed) process.exit(1);
if (command === 'check') process.exit(0);

const hash = docs.map((d) => `z=${deflateRawSync(Buffer.from(JSON.stringify(d))).toString('base64url')}`).join('&');
const url = `${VIEWER}#${hash}`;
console.log(url);
if (open) {
  const [cmd, cmdArgs] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  execFile(cmd, cmdArgs, (err) => err && console.error(`could not open a browser: ${err.message}`));
}
