// Formats every Rust block in the lessons with rustfmt (2024 edition), in place, so the code on the site
// is exactly what `cargo fmt` produces. Run it before check-rust.mjs whenever you change Rust code.
//
//   node build/fmt-rust.mjs
//
// A block's code is replaced where it appears verbatim in its lesson file (inside String.raw`…`).
// Fragments (pieces of a file) are skipped: rustfmt needs a whole file.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { codeBlocks, langOf } from './blocks.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'content', 'lessons');
let changed = 0;
const problems = [];

for (const name of readdirSync(DIR).filter(f => f.endsWith('.mjs')).sort()) {
  const file = join(DIR, name);
  let src = readFileSync(file, 'utf8');
  const lesson = (await import(`${pathToFileURL(file).href}?t=${Date.now()}`)).default;
  for (const b of codeBlocks(lesson)) {
    // An indented fragment (a method shown inside its impl) keeps its indentation, so it is left as written.
    if (langOf(b) !== 'rust' || (b.fragment && /^\s/.test(b.code))) continue;
    const fmt = spawnSync('rustfmt', ['--edition', '2024', '--emit', 'stdout', '--quiet', ...(b.app ? ['--config', 'max_width=120'] : [])], { input: b.code.replace(/\n?$/, '\n'), encoding: 'utf8' });
    // A fragment is formatted only if it is made of whole items (a struct, an impl, functions);
    // a piece of a function body does not parse on its own and is left as written.
    if (fmt.status !== 0) { if (!b.fragment) problems.push(`${name}: rustfmt failed:\n${fmt.stderr}`); continue; }
    const out = fmt.stdout.replace(/\n$/, '');
    if (out === b.code.replace(/\n$/, '')) continue;
    if (!src.includes(b.code) && src.includes(out)) continue;   // the same code in another block, already formatted
    if (src.includes(b.code)) {
      src = src.split(b.code).join(out);
      changed++;
      continue;
    }
    // The block is built from shared constants (String.raw`…${NAME}…`): put the placeholders back and try again.
    const consts = [...src.matchAll(/const (\w+) = String\.raw`([\s\S]*?)`;/g)].map(m => [m[1], m[2]]);
    const template = text => consts.reduce((t, [n, v]) => (v.length > 20 ? t.split(v).join(`\${${n}}`) : t), text);
    const before = template(b.code), after = template(out);
    if (before !== b.code && src.includes(before)) {
      src = src.split(before).join(after);
      changed++;
      continue;
    }
    problems.push(`${name}: a block's code is not written verbatim in the file; format it by hand:\n${b.code.slice(0, 120)}…`);
  }
  writeFileSync(file, src);
}

if (problems.length) { console.error(problems.join('\n\n')); process.exit(1); }
console.log(`rustfmt: ${changed} block${changed === 1 ? '' : 's'} reformatted.`);
