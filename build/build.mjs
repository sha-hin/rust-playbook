// Generates the static site from content/course.mjs and content/lessons/<slug>.mjs:
//   index.html (course overview), one folder per published lesson, sitemap.xml, robots.txt, 404.html.
// Compiler errors and program output come from content/generated/outputs.json, written by
// build/check-rust.mjs, so every error and every output on the site is what cargo really printed.
//
//   node build/check-rust.mjs && node build/build.mjs

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { esc, inline, paras, codeHtml, changedFileHtml, svg, markers, registerLessons } from './render.mjs';
import { codeBlocks, langOf, blockKey, filePathOf } from './blocks.mjs';
import { SETUP, WEEKS, LESSONS, weekOf } from '../content/course.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://sha-hin.dev/rust-playbook/';
const REPO = 'https://github.com/sha-hin/rust-playbook';
const BRAND = 'Rust Playbook';
const TODAY = new Date().toISOString().slice(0, 10);
const PUBLISHED = '2026-12-01';
const AUTHOR = { name: 'Mohamed Shahin', url: 'https://sha-hin.dev' };
// Umami Cloud website id (same account as the portfolio). Tracking only runs on sha-hin.dev (and the old sha-hin.github.io).
// The tracker and its events go through the Cloudflare Worker "assets" (static.sha-hin.dev),
// so ad blockers that block cloud.umami.is do not drop visits.
const UMAMI_ID = '37b7903a-c779-475f-b20f-18fe98cd4d70';

const version = file => createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 10);
const V = { css: version('assets/style.css'), js: version('assets/site.js'), icon: version('assets/favicon.svg') };

registerLessons(LESSONS);
const TOTAL = LESSONS.length;
const ready = LESSONS.filter(l => l.ready);
const load = async file => (await import(pathToFileURL(join(ROOT, 'content', file)).href)).default;
const OUTPUTS = existsSync(join(ROOT, 'content/generated/outputs.json')) ? JSON.parse(readFileSync(join(ROOT, 'content/generated/outputs.json'), 'utf8')) : {};

const BODY = {};
for (const l of ready) BODY[l.slug] = await load(`lessons/${l.slug}.mjs`);
const setup = await load(`lessons/${SETUP.slug}.mjs`);
const REMEMBER = await load('remember.mjs');

// Every Rust block must have a recorded result: a compiler error for a broken one, output for one that runs.
const missing = [];
for (const [name, body] of [[SETUP.slug, setup], ...ready.map(l => [l.slug, BODY[l.slug]])]) {
  for (const b of codeBlocks(body)) {
    if (langOf(b) !== 'rust' || b.fragment) continue;
    const r = OUTPUTS[blockKey(b)];
    if (!r) missing.push(`${name}: ${b.path || 'src/main.rs'}`);
    else b.result = r;
  }
}
if (missing.length) throw new Error(`Run node build/check-rust.mjs first. No recorded result for:\n  ${missing.join('\n  ')}`);

// A project followed through several lessons (logstat, csv2json…): when the same file appears again,
// it is shown complete with the lines that changed since its last version marked.
const lastSeen = new Map();
// A Week 6 file starts as the skeleton's: its first appearance is shown as a change to the new application.
const APP_DIR = join(ROOT, 'build', 'fixtures', 'laravel-app');
const skeleton = path => { try { return readFileSync(join(APP_DIR, path), 'utf8'); } catch { return null; } };
for (const [where, body] of [['Day 0', setup], ...ready.map(l => [`lesson ${l.n}`, BODY[l.slug]])]) {
  for (const b of codeBlocks(body)) {
    if (!b.crate || b.crate === 'hello' || b.noTrack || b.fragment || b.hideCode || langOf(b) !== 'rust') continue;
    const key = `${b.crate}/${filePathOf(b)}`;
    const seen = lastSeen.get(key);
    if (!b.broken) {
      if (b.rewrite) b.isRewrite = true;
      else if (seen && seen.code !== b.code) { b.prev = seen.code; b.prevWhere = seen.where === where ? 'the version above' : seen.where; }
      else if (!seen && b.app && skeleton(filePathOf(b)) !== null && skeleton(filePathOf(b)).replace(/\n$/, '') !== b.code.replace(/\n$/, '')) { b.prev = skeleton(filePathOf(b)); b.prevWhere = 'the new application'; }
      else if (!seen && !(b.app && skeleton(filePathOf(b)) !== null)) b.isNew = true;
    }
    lastSeen.set(key, { code: b.code, where });
  }
}

// Concept → the lesson that teaches it (for the search). A concept is listed once, where it is first taught.
const CONCEPTS = [];
for (const l of LESSONS) if (l.kind === 'learn') for (const name of l.tags) {
  if (!CONCEPTS.some(c => c.name.toLowerCase() === name.toLowerCase())) CONCEPTS.push({ name, lesson: l.n, title: l.title, slug: l.slug, ready: l.ready });
}

const courseData = JSON.stringify({
  lessons: [
    { n: 0, title: SETUP.title, tags: SETUP.tags, slug: SETUP.slug, ready: true, label: 'Day 0' },
    ...LESSONS.map(l => ({ n: l.n, title: l.title, tags: l.tags, slug: l.slug, ready: l.ready, label: `Week ${l.week} · Day ${l.day}` })),
  ],
  concepts: CONCEPTS.map(c => ({ name: c.name, lesson: c.lesson, title: c.title, slug: c.slug, ready: c.ready })),
}).replace(/</g, '\\u003c');

const tagHtml = name => `<span class="ptag">${esc(name)}</span>`;

const tools = `<div class="tools">
<button type="button" class="searchbtn" aria-label="Search lessons and concepts (Ctrl K)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><span>Search</span><span class="keys" aria-hidden="true"><kbd class="k-mod">Ctrl</kbd><kbd>K</kbd></span></button>
<button type="button" class="iconbtn theme-toggle" aria-label="Switch to dark mode"><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
</div>`;

function page({ title, description, url, prefix, pageId, type, jsonld, main }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="author" content="${AUTHOR.name}">
<meta name="theme-color" content="#f1f3f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0d1218" media="(prefers-color-scheme: dark)">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${BRAND}: Rust for Laravel developers in 6 weeks">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE}assets/og.png">
<link rel="icon" href="${prefix}assets/favicon.svg?v=${V.icon}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=IBM+Plex+Sans:wght@400;500&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${prefix}assets/style.css?v=${V.css}">
<script defer src="https://static.sha-hin.dev/a.js" data-host-url="https://static.sha-hin.dev" data-website-id="${UMAMI_ID}" data-domains="sha-hin.dev,sha-hin.github.io"></script>
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body data-page="${pageId}" data-prefix="${prefix}">
${markers}
<div class="wrap">
<div class="topbar">
${pageId === 'hub' ? `<span class="brand">${BRAND}</span>` : `<a class="brand" href="${prefix}">${BRAND}</a>`}
${tools}
</div>
<main>
${main}
</main>
<footer class="credit">By <a href="${AUTHOR.url}" data-umami-event="Visit portfolio">${AUTHOR.name}</a> · PHP / Laravel developer · <a href="${REPO}" data-umami-event="View source">Source on GitHub</a></footer>
</div>
<script id="course-data" type="application/json">${courseData}</script>
<script src="${prefix}assets/site.js?v=${V.js}" defer></script>
</body>
</html>
`;
}

const website = { '@type': 'WebSite', '@id': `${SITE}#website`, name: BRAND, url: SITE, inLanguage: 'en' };
const person = { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url };

// ── Building blocks ────────────────────────────────────────────────────
// broken: code the compiler rejects, shown in red with cargo's real error under it.
// prev: the file's previous version in an earlier lesson, so the full file is shown with its changes marked.
function codeBlock(b) {
  const { path, code, broken, prev, prevWhere, isNew, isRewrite } = b;
  const lang = langOf(b);
  if (b.hideCode) return resultHtml(b);            // the same program as above, run again with other input
  let box;
  if (prev !== undefined && prev !== code) {
    const { html, added, removed } = changedFileHtml(prev, code, lang);
    const note = `changed since ${prevWhere}: <span class="plus">+${added}</span>${removed ? ` <span class="minus">−${removed}</span>` : ''}`;
    box = `<div class="codebox changed">
<div class="filehead"><span class="path">${esc(path)}</span><span class="badge">${note}</span></div>
<pre class="code diff" data-copy="${esc(code.replace(/\n$/, ''))}"><code>${html}</code></pre>
</div>`;
  } else {
    const html = codeHtml(code.replace(/\n$/, ''), lang);
    const badge = broken ? '<span class="badge">does not compile</span>' : isNew ? '<span class="badge new">new file</span>' : isRewrite ? '<span class="badge new">rewritten</span>' : '';
    box = `<div class="codebox${broken ? ' broken' : ''}">
<div class="filehead"><span class="path">${esc(path || (lang === 'rust' ? 'src/main.rs' : 'code'))}</span>${badge}</div>
<pre class="code${broken ? ' rejected' : ''}"><code>${html}</code></pre>
</div>`;
  }
  return box + resultHtml(b);
}

// What cargo printed for this block: the compiler error, or the program's output.
function resultHtml(b) {
  const r = b.result;
  if (b.output !== undefined) return outputBox(b.outputLabel || 'Output', esc(b.output), b.outputLang === 'rustc' ? 'compiler' : '');
  if (!r) return '';
  if (r.compiler) return outputBox('cargo build', codeHtml(r.compiler, 'rustc'), 'compiler');
  const warnings = (r.clippy ? outputBox('cargo clippy --message-format=short', codeHtml(r.clippy, 'rustc'), 'failed')
    : r.warnings ? outputBox('cargo build', codeHtml(r.warnings, 'rustc'), 'failed') : '')
    // A Week 6 application's own commands, as the Laravel CLI runs them.
    + (r.commands || []).map(({ args, out, exit }) => outputBox(`$ laravel ${args.join(' ')}`, codeHtml(out, 'text') + (exit ? `\n<span class="exit">exit code ${exit}</span>` : ''), exit ? 'failed' : '')).join('');
  if (r.serve) {
    const quote = a => (/^[\w./:=@-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);   // ? and & need quotes in a shell
    const boxes = r.serve.map(({ args, out, wait, command, exit }) => command ? outputBox(`$ laravel ${command.join(' ')}`, codeHtml(out, 'text') + (exit ? `\n<span class="exit">exit code ${exit}</span>` : ''), exit ? 'failed' : '') : wait ? `<p class="wait">${esc(`${wait / 1000} s later:`)}</p>` : outputBox(`$ curl ${args.map(quote).join(' ')}`, codeHtml(out, 'http'), /^HTTP\/[\d.]+ [45]/.test(out) ? 'failed' : ''));
    return warnings + boxes.join('') + (r.log ? outputBox('the server’s log (stderr), after Ctrl-C', codeHtml(r.log, 'rustc'), '') : '');
  }
  if (r.test !== undefined) {
    const t = b.test === true ? {} : b.test;
    return warnings + outputBox(['$ cargo test', ...(t.args || [])].join(' '), codeHtml(r.test, 'rustc'), r.exit ? 'failed' : '');
  }
  if (r.stdout === undefined) return warnings;
  const run = b.run === true ? {} : b.run;
  const cmd = ['$ cargo run', ...(run.args?.length ? ['--', ...run.args.map(a => /\s/.test(a) ? `"${a}"` : a)] : []), ...(run.stdin !== undefined && run.showStdin ? [`< ${run.showStdin}`] : [])].join(' ');
  const text = [r.stdout, r.stderr].filter(Boolean).join('\n').replace(/^\n+/, '');
  const input = run.showStdin && run.stdin !== undefined ? outputBox(run.showStdin, esc(run.stdin), 'input') : '';
  const exit = r.exit ? `\n<span class="exit">exit code ${r.exit}</span>` : '';
  return warnings + input + outputBox(cmd, codeHtml(text, 'rustc') + exit, r.exit ? 'failed' : '');
}
const outputBox = (label, html, kind) => `<div class="output${kind ? ` ${kind}` : ''}"><span>${esc(label)}</span><pre><code>${html}</code></pre></div>`;

// A block: { title?, text?: string[], code?, path?, lang?, after?: string[], table?: string[][], rule?, solution? }
function blockHtml(b) {
  const head = b.title ? `<h3>${inline(b.title)}</h3>` : '';
  const inner = `${paras(b.text)}${b.table ? tableHtml(b.table) : ''}${b.code ? codeBlock(b) : ''}${paras(b.after)}`;
  const body = b.solution ? `<details class="solution"><summary>${esc(b.solution === true ? 'Show the solution' : b.solution)}</summary>${inner}</details>` : inner;
  return `<div class="block"${b.id ? ` id="${b.id}"` : ''}>${head}${b.rule ? `<p class="rule"><span>Rule</span>${inline(b.rule)}</p>` : ''}${body}</div>`;
}
const blocksHtml = list => (list || []).map(blockHtml).join('');

function tableHtml(rows) {
  const [head, ...body] = rows;
  return `<div class="tablewrap"><table><thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead>
<tbody>${body.map(r => `<tr>${r.map((cell, i) => i === 0 ? `<th scope="row">${inline(cell)}</th>` : `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function drawingHtml(d) {
  return `<div class="panels">
<figure class="panel bad"><figcaption><h3>${esc(d.badTitle || 'Before')}</h3></figcaption>${svg(d.bad, d.badTitle || 'Before')}<p>${inline(d.badCaption)}</p></figure>
<figure class="panel good"><figcaption><h3>${esc(d.goodTitle || 'After')}</h3></figcaption>${svg(d.good, d.goodTitle || 'After')}<p>${inline(d.goodCaption)}</p></figure>
</div>`;
}

const sectionHtml = sec => `<section${sec.id ? ` id="${sec.id}"` : ''}${sec.kind ? ` class="${sec.kind}"` : ''}>${sec.title ? `<h2>${inline(sec.title)}</h2>` : ''}${paras(sec.text)}${sec.drawing ? drawingHtml(sec.drawing) : ''}<div class="blocks">${blocksHtml(sec.blocks)}</div>${paras(sec.after)}</section>`;

// The request that opens a build day: a teammate's message, as the team received it.
function taskHtml(t) {
  return `<section class="incident task" id="task" aria-label="The task">
<p class="inc-head"><span class="inc-dot" aria-hidden="true"></span>${esc(t.channel)}<span class="inc-when">${esc(t.when)}</span></p>
${t.messages.map(([who, text]) => `<p class="inc-msg"><span class="inc-who">${esc(who)}</span>${inline(text)}</p>`).join('')}
</section>`;
}

const label = l => (l.n ? `Day ${l.day}` : 'Day 0');
function pagerHtml(prev, next, upcoming) {
  const link = (l, rel, small) => `<a rel="${rel}" href="../${l.slug}/"><small>${small}</small>${inline(l.title)}</a>`;
  const where = l => (l.n ? `Week ${l.week} · ${label(l)}` : 'Day 0');
  return `<nav class="pager" aria-label="Lessons">
${prev ? link(prev, 'prev', `← ${where(prev)}`) : '<span></span>'}
${next ? link(next, 'next', `${where(next)} →`)
    : upcoming ? `<span class="soon"><small>${where(upcoming)}, coming soon</small>${inline(upcoming.title)}</span>` : '<span></span>'}
</nav>`;
}

// Reading time: prose at 180 words a minute, code at 12 lines a minute; the folded practice is left out
// (the lesson says how long the exercises take).
function minutesOf(body) {
  let words = 0, lines = 0;
  const walk = (o, skip) => {
    if (Array.isArray(o)) return o.forEach(x => walk(x, skip));
    if (typeof o === 'string') { if (!skip) words += o.split(/\s+/).length; return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.code === 'string' && !skip && !o.hideCode) lines += o.prev !== undefined ? Math.min(o.code.split('\n').length, 15) : o.code.split('\n').length;
    for (const [k, v] of Object.entries(o)) if (!['code', 'prev', 'result', 'files', 'db', 'deps', 'devDeps', 'run', 'test', 'crate', 'path', 'expect'].includes(k)) walk(v, skip || k === 'practice');
  };
  walk(body, false);
  return Math.max(5, Math.round((words / 180 + lines / 12) / 5) * 5);
}
const duration = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;

const slugId = t => String(t).toLowerCase().replace(/<[^>]+>|`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const withIds = list => (list || []).map(sec => ({ ...sec, id: sec.id || (sec.title ? slugId(sec.title) : undefined) }));

function lessonHtml(lesson, body, prev, next) {
  const week = weekOf(lesson);
  const sections = withIds(body.sections);
  const toc = [];
  if (body.task) toc.push(['task', 'The task']);
  toc.push(...sections.filter(s => s.id).map(s => [s.id, s.title]));
  if (body.php) toc.push(['php', body.php.title || 'Coming from PHP']);
  if (body.practice) toc.push(['practice', 'Practice']);
  if (REMEMBER[lesson.n]) toc.push(['remember', 'Remember']);
  const s = [`<header class="chead">
<p class="crumbs"><a href="../">Course</a> › Week ${week.n} · ${esc(week.title)} › Day ${lesson.day} · lesson ${lesson.n} of ${TOTAL} · ${duration(minutesOf(body))} reading${body.practiceTime ? ` + ${esc(body.practiceTime)} practice` : ''}</p>
<h1>${inline(lesson.title)}</h1>
<p class="subtitle">${inline(lesson.learn)}</p>
${lesson.tags.length ? `<p class="tags">${lesson.tags.map(tagHtml).join('')}</p>` : ''}
</header>`, `<details class="toc scene-toc"><summary>On this page</summary><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${inline(t)}</a></li>`).join('')}</ol></details>`];
  if (body.intro) s.push(`<section class="lead">${paras(body.intro)}</section>`);
  if (body.task) s.push(taskHtml(body.task));
  s.push(...sections.map(sectionHtml));
  if (body.php) s.push(sectionHtml({ kind: 'laravel', title: body.php.title || 'Coming from PHP', ...body.php, id: 'php' }));
  if (body.practice) s.push(practiceHtml(body.practice));
  if (REMEMBER[lesson.n]) {
    s.push(`<section class="remember" id="remember"><h2>Remember</h2><ul>${REMEMBER[lesson.n].map(r => `<li>${inline(r)}</li>`).join('')}</ul>
<button type="button" class="donebtn" data-scene="${lesson.n}" hidden>Mark this day as done</button></section>`);
  }
  s.push(`<section class="nextup">${body.next ? `<p>${inline(body.next)}</p>` : ''}${pagerHtml(prev, next, LESSONS[lesson.n])}</section>`);
  return `<article class="chapter">${s.join('\n')}</article>`;
}

const practiceHtml = p => `<section class="tests" id="practice"><details${p.open ? ' open' : ''}><summary><span>Practice</span><small>${esc(p.summary)}</small></summary>
<div class="testbody">${paras(p.text)}<div class="blocks">${blocksHtml(p.blocks)}</div></div></details></section>`;

function setupHtml(body) {
  const first = LESSONS[0];
  const sections = withIds(body.sections);
  return `<article class="chapter"><header class="chead">
<p class="crumbs"><a href="../">Course</a> › Before Week 1 · ${duration(minutesOf(body))}</p>
<h1>${esc(SETUP.title)}</h1>
<p class="subtitle">${inline(SETUP.learn)}</p>
</header>
<section class="lead">${paras(body.intro)}</section>
<nav class="toc" aria-label="On this page"><h2>On this page</h2><ol>${sections.filter(s => s.id).map(s => `<li><a href="#${s.id}">${inline(s.title)}</a></li>`).join('')}</ol></nav>
${sections.map(sectionHtml).join('\n')}
<section class="nextup">${body.next ? `<p>${inline(body.next)}</p>` : ''}${pagerHtml(null, first.ready ? first : null, first)}</section></article>`;
}

function hubHtml() {
  const weeks = WEEKS.map(w => {
    const rows = LESSONS.filter(l => l.week === w.n).map(l => {
      const kind = l.kind === 'build' ? 'Build day' : l.kind === 'checkpoint' ? 'Checkpoint' : '';
      const inner = `<span class="cn">${l.day}</span><span class="ct"><span class="ttl">${inline(l.title)}${kind ? `<em class="kind">${kind}</em>` : ''}</span><small>${inline(l.learn)}</small></span>`;
      return l.ready
        ? `<li><a class="crow" href="${l.slug}/" data-scene="${l.n}" data-umami-event="Open lesson" data-umami-event-lesson="${l.n}">${inner}<span class="cs go">${duration(minutesOf(BODY[l.slug]))}</span></a></li>`
        : `<li><div class="crow off">${inner}<span class="cs">Soon</span></div></li>`;
    }).join('');
    return `<section class="day" id="week-${w.n}"><h3><span>Week ${w.n}</span>${esc(w.title)}<small class="dur">builds ${esc(w.tool)}</small></h3><p class="hint">${inline(w.blurb)}</p><ol class="clist">${rows}</ol></section>`;
  }).join('');

  return `<section class="hero">
<p class="eyebrow">Rust 1.100 · 2024 edition · for PHP and Laravel developers</p>
<h1>Rust in 6 weeks, for Laravel developers</h1>
<p class="intro">Learn to read and write Rust, build real command-line tools, and plug Rust into a Laravel app two ways: a fast binary an artisan command runs, and an axum service Laravel calls over HTTP. Then build the same service on Laravel Rust, Laravel’s own framework for Rust. One small concept at a time, every idea compared with the PHP you already know.</p>
<p class="cta"><a class="btn" href="${SETUP.slug}/" data-umami-event="Start course">Start here</a></p>
</section>
<section class="how" aria-label="How each day works">
<div><b>1. One concept</b>Explained in plain words, then shown in a small, complete program.</div>
<div><b>2. The compiler says no</b>The mistake a PHP developer makes, with the real error cargo prints.</div>
<div><b>3. Coming from PHP</b>The same idea in PHP, side by side, so you know where it fits.</div>
<div><b>4. Practice</b>Rustlings and a short exercise, with the solution folded.</div>
</section>
<section id="chapters" class="course"><h2>The plan</h2>
<p class="hint">2 to 3 hours a day. Days 1–5 teach, Day 6 builds the week’s tool, Day 7 is the checkpoint. Every program on this site was compiled with Rust 1.100.1, and every error and output is what cargo really printed. ${ready.length} of ${TOTAL} days are published.</p>
<a class="crow found" href="${SETUP.slug}/"><span class="cn">0</span><span class="ct">${esc(SETUP.title)}<small>${inline(SETUP.learn)}</small></span><span class="cs go">Read</span></a>
${weeks}
</section>
`;
}

// ── Write the pages ────────────────────────────────────────────────────
for (const entry of readdirSync(ROOT)) {
  if (/^\d\d-/.test(entry) && existsSync(join(ROOT, entry, 'index.html'))) rmSync(join(ROOT, entry), { recursive: true, force: true });
}

const hubDescription = 'Free 6-week Rust course for Laravel developers: CLI tools, a queue worker, an axum service, and Laravel Rust, with real compiler output.';
writeFileSync(join(ROOT, 'index.html'), page({
  title: 'Rust for Laravel Developers, from Zero to Laravel Rust | Rust Playbook',
  description: hubDescription,
  url: SITE, prefix: '', pageId: 'hub', type: 'website',
  jsonld: {
    '@context': 'https://schema.org',
    '@graph': [
      { ...website, description: hubDescription, author: person },
      {
        '@type': 'Course', name: 'Rust for Laravel developers in 6 weeks', description: hubDescription, url: SITE,
        inLanguage: 'en', provider: person, isAccessibleForFree: true, educationalLevel: 'Beginner',
        teaches: CONCEPTS.map(c => c.name),
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: 'PT85H' },
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', category: 'Free' },
      },
      {
        '@type': 'ItemList', name: 'Lessons', numberOfItems: ready.length,
        itemListElement: ready.map((l, i) => ({ '@type': 'ListItem', position: i + 1, name: `Week ${l.week}, Day ${l.day}: ${l.title}`, url: `${SITE}${l.slug}/` })),
      },
    ],
  },
  main: hubHtml(),
}));

const articleLd = (headline, description, url, about) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'TechArticle', headline, description, url, mainEntityOfPage: url, image: `${SITE}assets/og.png`, inLanguage: 'en',
      datePublished: PUBLISHED, dateModified: TODAY, author: person, publisher: person, isPartOf: { '@id': `${SITE}#website` },
      about: [...about, 'Rust', 'PHP'], proficiencyLevel: 'Beginner',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [{ '@type': 'ListItem', position: 1, name: BRAND, item: SITE }, { '@type': 'ListItem', position: 2, name: headline, item: url }],
    },
  ],
});

const write = (slug, html) => { mkdirSync(join(ROOT, slug), { recursive: true }); writeFileSync(join(ROOT, slug, 'index.html'), html); };

{
  const url = `${SITE}${SETUP.slug}/`;
  write(SETUP.slug, page({
    title: `Install Rust, rust-analyzer and Rustlings | ${BRAND}`, description: setup.description, url,
    prefix: '../', pageId: SETUP.slug, type: 'article',
    jsonld: articleLd(SETUP.title, setup.description, url, SETUP.tags),
    main: setupHtml(setup),
  }));
}

for (const lesson of ready) {
  const body = BODY[lesson.slug];
  const prev = lesson.n === 1 ? { ...SETUP, n: 0 } : LESSONS[lesson.n - 2];
  const after = LESSONS[lesson.n];
  const next = after && after.ready ? after : null;
  const url = `${SITE}${lesson.slug}/`;
  write(lesson.slug, page({
    title: lesson.week === 6
      ? `Laravel Rust tutorial for PHP developers: ${lesson.title.replace(/^Laravel Rust: /, '')} | ${BRAND}`
      : `${lesson.title}: Rust for PHP developers, week ${lesson.week} day ${lesson.day} | ${BRAND}`, description: body.description, url,
    prefix: '../', pageId: lesson.slug, type: 'article',
    jsonld: articleLd(`Week ${lesson.week}, Day ${lesson.day}: ${lesson.title}`, body.description, url, lesson.tags),
    main: lessonHtml(lesson, body, prev, next),
  }));
}

const urls = [SITE, `${SITE}${SETUP.slug}/`, ...ready.map(l => `${SITE}${l.slug}/`)];
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
writeFileSync(join(ROOT, '404.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found · ${BRAND}</title><meta name="robots" content="noindex">
<link rel="stylesheet" href="/rust-playbook/assets/style.css?v=${V.css}"></head>
<body><div class="wrap"><h1>Page not found</h1><p class="intro">That page doesn't exist. <a href="/rust-playbook/">See the course</a>.</p></div></body></html>
`);

console.log(`Built the overview, Day 0 and ${ready.length} lesson pages; sitemap with ${urls.length} URLs.`);
