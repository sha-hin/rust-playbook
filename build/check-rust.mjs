// Compiles every Rust code block in the lessons with cargo, and records what really happens:
//   - a normal block must compile with zero warnings;
//   - a block marked `broken` must fail with the error code in `expect` (e.g. 'E0382');
//   - a block with `run` is executed, and its real output is recorded.
// The recorded compiler errors and program output go to content/generated/outputs.json, and the
// site shows exactly that text. The build refuses to run if a block has no recorded result.
//
//   node build/check-rust.mjs          # only blocks that changed since the last run
//   node build/check-rust.mjs --all    # every block again
//
// Block fields used here:
//   code, path ('src/main.rs' by default), broken + expect, run: true | { args, stdin, files, exit },
//   test: true | { args, exit } (runs cargo test and records its report),
//   crate (package name, 'hello' by default), deps (lines for [dependencies]), files (other source
//   files of the same project: { 'src/parse.rs': '...' }), fragment (not compiled: a piece of a file).

import { readdirSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rustBlocks, blockKey, filePathOf } from './blocks.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'content', 'generated', 'outputs.json');
const ALL = process.argv.includes('--all');
const WORK = join(tmpdir(), 'rust-playbook-check');
const TARGET = join(WORK, 'target');                       // one shared target dir: dependencies build once
mkdirSync(WORK, { recursive: true });

const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const results = {};
let checked = 0, reused = 0;
const failures = [];

const files = ['00-setup.mjs', ...readdirSync(join(ROOT, 'content', 'lessons')).filter(f => f !== '00-setup.mjs').sort()]
  .filter(f => existsSync(join(ROOT, 'content', 'lessons', f)));

// The environment a reader has: no RUST_BACKTRACE or RUST_LOG left over from this machine.
const { RUST_BACKTRACE, RUST_LIB_BACKTRACE, RUST_LOG, ...env } = process.env;
const cargo = (args, cwd, input) => spawnSync('cargo', args, {
  cwd, input, encoding: 'utf8', env: { ...env, CARGO_TARGET_DIR: TARGET, CARGO_TERM_COLOR: 'never' },
});

// cargo's own progress lines are noise in a lesson; the diagnostics and the final verdict stay.
const clean = text => text.split('\n')
  .filter(l => !/^\s*(Compiling|Finished|Running|Blocking|Updating|Downloading|Downloaded|Locking|Adding|Checking)\b/.test(l))
  .join('\n').replace(/\s+$/, '');

for (const file of files) {
  const lesson = (await import(pathToFileURL(join(ROOT, 'content', 'lessons', file)).href)).default;
  for (const b of rustBlocks(lesson)) {
    const key = blockKey(b);
    const where = `${file}: ${b.path || 'src/main.rs'}`;
    if (!ALL && previous[key]) { results[key] = previous[key]; reused++; continue; }

    const name = b.crate || 'hello';
    const dir = join(WORK, createHash('sha256').update(key).digest('hex').slice(0, 12), name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'Cargo.toml'), `[package]\nname = "${name}"\nversion = "0.1.0"\nedition = "2024"\n\n[dependencies]\n${(b.deps || []).join('\n')}\n`);
    const sources = { ...(b.files || {}), [filePathOf(b)]: b.code };
    for (const [p, src] of Object.entries(sources)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), src.replace(/\n?$/, '\n')); }
    if (!sources['src/main.rs'] && !sources['src/lib.rs']) writeFileSync(join(dir, 'src', 'lib.rs'), '');

    const build = cargo(['build', '--quiet'], dir);
    checked++;
    const stderr = clean(build.stderr);

    if (b.broken) {
      if (build.status === 0) { failures.push(`${where}: marked broken, but it compiles`); continue; }
      if (b.expect && !stderr.includes(`error[${b.expect}]`)) { failures.push(`${where}: expected error[${b.expect}], got:\n${stderr}`); continue; }
      results[key] = { compiler: stderr };
      continue;
    }
    if (build.status !== 0) { failures.push(`${where}: does not compile:\n${stderr}`); continue; }
    if (stderr && !b.allowWarnings) { failures.push(`${where}: compiles with warnings:\n${stderr}`); continue; }

    // The code on the site is what `cargo fmt` would produce, and what `cargo clippy` accepts. A block may
    // name the clippy lints it knowingly triggers (`clippy: ['question_mark']`); the lesson then says why.
    const fmt = spawnSync('rustfmt', ['--edition', '2024', '--check', filePathOf(b)], { cwd: dir, encoding: 'utf8' });
    if (fmt.status !== 0) { failures.push(`${where}: not formatted like cargo fmt:\n${fmt.stdout}`); continue; }
    const lint = cargo(['clippy', '--quiet', '--message-format=short'], dir);
    const found = [...new Set(lint.stderr.split('\n').filter(l => /: warning: /.test(l)).map(l => l.replace(/^.*?: warning: /, '')))];
    if (found.length && !b.clippy && !b.allowWarnings) { failures.push(`${where}: clippy warnings:\n  ${found.join('\n  ')}`); continue; }
    if (b.clippy && !found.length) { failures.push(`${where}: expects clippy warnings, but clippy is happy`); continue; }

    const result = {};
    if (b.clippy) result.clippy = clean(lint.stderr);   // shown on the page, labelled with the command that prints it
    if (stderr) result.warnings = stderr;          // allowWarnings: the warning is part of the lesson, so it is shown
    if (b.run) {
      const run = b.run === true ? {} : b.run;
      for (const [p, content] of Object.entries(run.files || {})) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), content); }
      const exec = cargo(['run', '--quiet', '--', ...(run.args || [])], dir, run.stdin);
      const exit = exec.status;
      if ((run.exit ?? 0) !== exit) { failures.push(`${where}: exited with ${exit}, expected ${run.exit ?? 0}:\n${exec.stdout}${exec.stderr}`); continue; }
      result.stdout = exec.stdout.replace(/\s+$/, '');
      const err = clean(exec.stderr);
      if (err) result.stderr = err;
      result.exit = exit;
    }
    if (b.test) {
      const t = b.test === true ? {} : b.test;
      const exec = cargo(['test', ...(t.args || [])], dir);
      if ((t.exit ?? 0) !== exec.status) { failures.push(`${where}: cargo test exited with ${exec.status}, expected ${t.exit ?? 0}:\n${exec.stdout}${exec.stderr}`); continue; }
      // Keep the test report; drop cargo's progress and the empty doc-test section of a library.
      result.test = clean(exec.stdout).replace(/\n+running 0 tests\n+test result: ok\. 0 passed[^\n]*/g, '').replace(/^\n+/, '').replace(/\s+$/, '');
      result.exit = exec.status;
    }
    results[key] = result;
  }
}

if (failures.length) {
  console.error(`\n${failures.length} problem${failures.length > 1 ? 's' : ''}:\n\n${failures.join('\n\n')}`);
  process.exit(1);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 2) + '\n');
console.log(`Rust blocks: ${checked} compiled, ${reused} unchanged. Results in content/generated/outputs.json.`);
