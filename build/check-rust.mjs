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
//   crate (package name, 'hello' by default), deps (lines for [dependencies]), devDeps ([dev-dependencies]), files (other source
//   files of the same project: { 'src/parse.rs': '...' }), fragment (not compiled: a piece of a file),
//   db (SQL run against the local Postgres before the block is built and run, to reset its tables),
//   run.env (environment variables for the run; null removes one),
//   run.serve: { port, requests: [[curl args…] or { wait: ms } or { command: [laravel args…] }, …] } for a server: the program is started, each request is
//   sent with curl, the responses are recorded (without the Date header, which changes every second), and
//   the server is stopped with Ctrl-C (SIGINT); its log is recorded too.
//   app: true (Week 6) for a file of a Laravel Rust application: the block is built inside a copy of
//   build/fixtures/laravel-app (the official skeleton, laravel-rust pinned to 0.1.4), with `files`
//   laid over it. Its database is dropped and created again for each run, and run.commands
//   ([[args…], …]) runs the application's own commands (`laravel migrate` …) and records their output;
//   run.setup ([[args…]]) runs commands first without showing them; run.serve starts `serve`.
// PHP blocks marked `lint: true` are checked with php -l (they are never run: no Laravel here).
//
// Week 4 and 5 programs also need:
//   - Postgres at $CHECK_DATABASE_URL (default postgres://postgres@127.0.0.1:5432/nordic);
//   - the fixture API (build/fixtures/api.mjs), which this script starts on 127.0.0.1:8000 by itself.

import { readdirSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { spawnSync, spawn, fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rustBlocks, blockKey, filePathOf, codeBlocks } from './blocks.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'content', 'generated', 'outputs.json');
const ALL = process.argv.includes('--all');
const WORK = join(tmpdir(), 'rust-playbook-check');
const TARGET = join(WORK, 'target');                       // one shared target dir: dependencies build once
const APP = join(ROOT, 'build', 'fixtures', 'laravel-app');
const APP_DB = 'nordic_app';
const APP_DATABASE_URL = DATABASE_URL_FOR(APP_DB);
function DATABASE_URL_FOR(db) { return (process.env.CHECK_DATABASE_URL || 'postgres://postgres@127.0.0.1:5432/nordic').replace(/\/[^/]*$/, `/${db}`); }
// The .env every Week 6 block runs with: the skeleton's example, with a fixed key and port 3000
// (the fixture API already uses 8000, as it will on a reader's machine who runs it).
const APP_ENV = readFileSync(join(APP, '.env.example'), 'utf8')
  .replace(/^APP_KEY=.*$/m, 'APP_KEY=base64:7oQjO1Tf0pZJkq2WcRj1oV3o6m3cE8qJm1pSxM0yK2A=')
  .replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${APP_DATABASE_URL}`) + '\nSERVER_PORT=3000\n';
mkdirSync(WORK, { recursive: true });

const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const DATABASE_URL = process.env.CHECK_DATABASE_URL || 'postgres://postgres@127.0.0.1:5432/nordic';

// The stand-in Laravel API, for programs that make HTTP calls. Stopped when this script ends.
const api = fork(join(ROOT, 'build', 'fixtures', 'api.mjs'), [], { stdio: 'ignore' });
await new Promise((resolve, reject) => { api.once('message', resolve); api.once('exit', code => reject(new Error(`fixture API exited (${code}): is port 8000 free?`))); });
process.on('exit', () => api.kill());

// Resets the block's tables. Postgres must be running; say so plainly if it is not.
const resetDb = sql => spawnSync('psql', [DATABASE_URL, '-q', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8', env: { ...process.env, PGOPTIONS: '--client-min-messages=warning' } });
const results = {};
let checked = 0, reused = 0;
const failures = [];

const files = ['00-setup.mjs', ...readdirSync(join(ROOT, 'content', 'lessons')).filter(f => f !== '00-setup.mjs').sort()]
  .filter(f => existsSync(join(ROOT, 'content', 'lessons', f)));

// The environment a reader has: no RUST_BACKTRACE or RUST_LOG left over from this machine.
const { RUST_BACKTRACE, RUST_LIB_BACKTRACE, RUST_LOG, ...env } = process.env;
const cargo = (args, cwd, input, extra = {}, app = false) => {
  const vars = { ...env, DATABASE_URL: app ? APP_DATABASE_URL : DATABASE_URL, CARGO_TARGET_DIR: TARGET, CARGO_TERM_COLOR: 'never' };
  // App blocks share one target dir across many copies of the skeleton; incremental builds there have
  // crashed rustc (an incremental-compilation ICE), so they build without it.
  if (app) vars.CARGO_INCREMENTAL = '0';
  for (const [k, v] of Object.entries(extra)) { if (v === null) delete vars[k]; else vars[k] = v; }
  return spawnSync('cargo', args, { cwd, input, encoding: 'utf8', env: vars, timeout: 600_000 });
};

// cargo's own progress lines are noise in a lesson; the diagnostics and the final verdict stay.
// Colour codes (tracing writes them even into a pipe) are removed: the page shows the text.
const clean = text => text.replace(/\x1b\[[0-9;]*m/g, '').split('\n')
  .filter(l => !/^\s*(Compiling|Finished|Running|Blocking|Updating|Downloading|Downloaded|Locking|Adding|Checking)\b/.test(l))
  .join('\n').replace(/\s+$/, '');

for (const file of files) {
  const lesson = (await import(pathToFileURL(join(ROOT, 'content', 'lessons', file)).href)).default;
  for (const b of rustBlocks(lesson)) {
    const key = blockKey(b);
    const where = `${file}: ${b.path || 'src/main.rs'}`;
    if (!ALL && previous[key]) { results[key] = previous[key]; reused++; continue; }

    const name = b.app ? 'nordic' : b.crate || 'hello';
    const dir = join(WORK, createHash('sha256').update(key).digest('hex').slice(0, 12), name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, 'src'), { recursive: true });
    if (b.app) {
      cpSync(APP, dir, { recursive: true });
      writeFileSync(join(dir, '.env'), APP_ENV);
    } else writeFileSync(join(dir, 'Cargo.toml'), `[package]\nname = "${name}"\nversion = "0.1.0"\nedition = "2024"\n\n[dependencies]\n${(b.deps || []).join('\n')}\n${b.devDeps ? `\n[dev-dependencies]\n${b.devDeps.join('\n')}\n` : ''}`);
    const sources = { ...(b.files || {}), [filePathOf(b)]: b.code };
    for (const [p, src] of Object.entries(sources)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), src.replace(/\n?$/, '\n')); }
    if (!b.app && !sources['src/main.rs'] && !sources['src/lib.rs']) writeFileSync(join(dir, 'src', 'lib.rs'), '');

    // A Week 6 block starts from an empty database of its own, as after `laravel new`.
    if (b.app) {
      const fresh = resetDb(`drop database if exists ${APP_DB} with (force);\ncreate database ${APP_DB};\n`);
      if (fresh.status !== 0) { failures.push(`${where}: cannot create the database ${APP_DB} (is Postgres running?):\n${fresh.stderr}`); continue; }
    }
    if (b.db) {
      const reset = resetDb(b.db);
      if (reset.status !== 0) { failures.push(`${where}: cannot reset the database at ${DATABASE_URL} (is Postgres running?):\n${reset.stderr}`); continue; }
    }
    const build = cargo(['build', '--quiet'], dir, undefined, {}, b.app);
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
    // A block that runs the tests has its tests linted too.
    const lint = cargo(['clippy', '--quiet', '--message-format=short', ...(b.test ? ['--all-targets'] : [])], dir, undefined, {}, b.app);
    const found = [...new Set(lint.stderr.split('\n').filter(l => /: warning: /.test(l)).map(l => l.replace(/^.*?: warning: /, '')))];
    if (found.length && !b.clippy && !b.allowWarnings) { failures.push(`${where}: clippy warnings:\n  ${found.join('\n  ')}`); continue; }
    if (b.clippy && !found.length) { failures.push(`${where}: expects clippy warnings, but clippy is happy`); continue; }

    const result = {};
    if (b.clippy) result.clippy = clean(lint.stderr);   // shown on the page, labelled with the command that prints it
    if (stderr) result.warnings = stderr;          // allowWarnings: the warning is part of the lesson, so it is shown
    // The application's own commands (`laravel migrate`, `laravel route:list` …), run with the built
    // binary, as the Laravel CLI does after compiling. setup commands run first and are not shown.
    const appVars = { ...env, DATABASE_URL: APP_DATABASE_URL, CARGO_TERM_COLOR: 'never', NO_COLOR: '1' };
    for (const [k, v] of Object.entries((b.run && b.run.env) || {})) { if (v === null) delete appVars[k]; else appVars[k] = v; }
    const runApp = args => spawnSync(join(TARGET, 'debug', name), args, { cwd: dir, env: appVars, encoding: 'utf8', timeout: 120_000 });
    if (b.app && b.run) {
      let failed = false;
      for (const args of b.run.setup || []) {
        const r = runApp(args);
        if (r.status !== 0) { failures.push(`${where}: setup \`laravel ${args.join(' ')}\` failed:\n${r.stdout}${r.stderr}`); failed = true; break; }
      }
      if (failed) continue;
      if (b.run.commands) {
        result.commands = [];
        for (const c of b.run.commands) {
          const { args, exit = 0 } = Array.isArray(c) ? { args: c } : c;
          const r = runApp(args);
          if (r.status !== exit) { failures.push(`${where}: \`laravel ${args.join(' ')}\` exited with ${r.status}, expected ${exit}:\n${r.stdout}${r.stderr}`); failed = true; break; }
          result.commands.push({ args, out: clean(r.stdout + r.stderr), exit: r.status });
        }
        if (failed) continue;
      }
    }
    if (b.run && !b.run.serve && !b.app) {
      const run = b.run === true ? {} : b.run;
      for (const [p, content] of Object.entries(run.files || {})) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), content); }
      const exec = cargo(['run', '--quiet', '--', ...(run.args || [])], dir, run.stdin, run.env || {});
      const exit = exec.status;
      if ((run.exit ?? 0) !== exit) { failures.push(`${where}: exited with ${exit}, expected ${run.exit ?? 0}:\n${exec.stdout}${exec.stderr}`); continue; }
      result.stdout = exec.stdout.replace(/\s+$/, '');
      let err = clean(exec.stderr);
      if (stderr && err.startsWith(stderr)) err = err.slice(stderr.length).replace(/^\s+/, ''); // cargo run repeats the build warnings
      if (err) result.stderr = err;
      result.exit = exit;
    }
    if (b.run && b.run.serve) {
      const run = b.run;
      const vars = { ...env, DATABASE_URL, CARGO_TARGET_DIR: TARGET, CARGO_TERM_COLOR: 'never' };
      for (const [k, v] of Object.entries(run.env || {})) { if (v === null) delete vars[k]; else vars[k] = v; }
      for (const [p, content] of Object.entries(run.files || {})) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), content); }
      // The built binary itself, not `cargo run`: Ctrl-C must reach the server, not cargo.
      if (b.app) { vars.DATABASE_URL = APP_DATABASE_URL; vars.NO_COLOR = '1'; }
      const server = spawn(join(TARGET, 'debug', name), b.app ? ['serve'] : [], { cwd: dir, env: vars, stdio: ['ignore', 'pipe', 'pipe'] });
      let log = '';
      server.stdout.on('data', d => { log += d; });
      server.stderr.on('data', d => { log += d; });
      const exited = new Promise(resolve => server.on('exit', resolve));
      let up = false;
      for (let i = 0; i < 100 && !up; i++) {
        // A bare TCP connection, not an HTTP request, so the probe leaves no line in the server's log.
        up = await new Promise(resolve => {
          const socket = connect(run.serve.port, '127.0.0.1', () => { socket.destroy(); resolve(true); });
          socket.on('error', () => resolve(false));
        });
        if (!up) await new Promise(r => setTimeout(r, 200));
      }
      if (!up) { server.kill('SIGKILL'); failures.push(`${where}: the server did not start on port ${run.serve.port}:\n${log}`); continue; }
      const responses = [];
      for (const args of run.serve.requests) {
        // { wait: ms } pauses between requests, to let background work finish before the next one.
        if (!Array.isArray(args) && args.wait) { await new Promise(r => setTimeout(r, args.wait)); responses.push({ wait: args.wait }); continue; }
        // { command: [args…] } runs one of the application's own commands while the server keeps running,
        // such as a queue worker between two requests. spawnSync would block the server's log, so it is async.
        if (!Array.isArray(args) && args.command) {
          const r = await new Promise(resolve => {
            const p = spawn(join(TARGET, 'debug', name), args.command, { cwd: dir, env: appVars, stdio: ['ignore', 'pipe', 'pipe'] });
            let text = '';
            p.stdout.on('data', d => { text += d; });
            p.stderr.on('data', d => { text += d; });
            p.on('exit', code => resolve({ code, text }));
          });
          if (r.code !== (args.exit ?? 0)) failures.push(`${where}: \`laravel ${args.command.join(' ')}\` exited with ${r.code}:\n${r.text}`);
          responses.push({ command: args.command, out: clean(r.text), exit: r.code });
          continue;
        }
        const out = spawnSync('curl', args, { encoding: 'utf8', timeout: 30_000 });
        const text = (out.stdout + out.stderr).replace(/\r/g, '').split('\n').filter(l => !/^date: /i.test(l)).join('\n').replace(/\s+$/, '');
        responses.push({ args, out: text });
      }
      server.kill('SIGINT');
      const code = await Promise.race([exited, new Promise(r => setTimeout(() => r('timeout'), 25_000))]);
      if (code === 'timeout') { server.kill('SIGKILL'); failures.push(`${where}: the server did not stop within 25 s of Ctrl-C`); continue; }
      result.serve = responses;
      const serverLog = clean(log);
      if (serverLog) result.log = serverLog;
      results[key] = result;
      continue;
    }
    if (b.test) {
      const t = b.test === true ? {} : b.test;
      const exec = cargo(['test', ...(t.args || [])], dir, undefined, {}, b.app);
      if ((t.exit ?? 0) !== exec.status) { failures.push(`${where}: cargo test exited with ${exec.status}, expected ${t.exit ?? 0}:\n${exec.stdout}${exec.stderr}`); continue; }
      // Keep the test report; drop cargo's progress and the empty doc-test section of a library.
      result.test = clean(exec.stdout).replace(/\n+running 0 tests\n+test result: ok\. 0 passed[^\n]*/g, '').replace(/^\n+/, '').replace(/\s+$/, '');
      result.exit = exec.status;
    }
    results[key] = result;
  }
}

// PHP that calls the Rust tools: syntax-checked, never executed (there is no Laravel app here).
for (const file of files) {
  const lesson = (await import(pathToFileURL(join(ROOT, 'content', 'lessons', file)).href)).default;
  for (const b of codeBlocks(lesson)) {
    if (b.lang !== 'php' || !b.lint) continue;
    const path = join(WORK, 'lint.php');
    writeFileSync(path, b.code);
    const lint = spawnSync('php', ['-l', path], { encoding: 'utf8' });
    if (lint.status !== 0) failures.push(`${file}: ${b.path}: php -l failed:\n${lint.stdout}${lint.stderr}`);
  }
}

if (failures.length) {
  console.error(`\n${failures.length} problem${failures.length > 1 ? 's' : ''}:\n\n${failures.join('\n\n')}`);
  process.exit(1);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 2) + '\n');
console.log(`Rust blocks: ${checked} compiled, ${reused} unchanged. Results in content/generated/outputs.json.`);
process.exit(0);
