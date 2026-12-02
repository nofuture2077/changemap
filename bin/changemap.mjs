#!/usr/bin/env node
// changemap validate <file.json...>   check changemaps, exit 1 on problems
// changemap open <file.json...>       serve the viewer with these files and open it
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { check } from '../core/check.js';

const [command, ...files] = process.argv.slice(2);
const usage = 'usage: changemap validate|open <file.json...>';

if (!['validate', 'open'].includes(command) || files.length === 0) {
  console.error(usage);
  process.exit(2);
}

let failed = false;
for (const file of files) {
  let problems;
  try {
    problems = check(JSON.parse(readFileSync(file, 'utf8')));
  } catch (e) {
    problems = [e.message];
  }
  if (problems.length) {
    failed = true;
    console.error(`✗ ${file}`);
    for (const p of problems) console.error(`  - ${p}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
if (failed) process.exit(1);
if (command === 'validate') process.exit(0);

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error(`viewer not built: run yarn build in ${resolve(dist, '..')}`);
  process.exit(1);
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const served = files.map((f) => resolve(f));

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fileMatch = /^\/files\/(\d+)\.json$/.exec(path);
  const target = fileMatch ? served[Number(fileMatch[1])] : join(dist, path === '/' ? 'index.html' : path);
  if (!target || (!fileMatch && !target.startsWith(dist + '/')) || !existsSync(target)) {
    res.writeHead(404).end();
    return;
  }
  // Files are read on every request, so a reload shows the latest version.
  res.writeHead(200, { 'content-type': types[extname(target)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(target));
});

server.listen(0, '127.0.0.1', () => {
  const query = served.map((_, i) => `file=/files/${i}.json`).join('&');
  const url = `http://127.0.0.1:${server.address().port}/?${query}`;
  console.log(`viewer: ${url}  (Ctrl-C to stop)`);
  execFile('open', [url], (err) => err && console.error(`could not open a browser: ${err.message}`));
});
