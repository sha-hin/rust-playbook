// Shared by the checker and the build: which code blocks are Rust, and the key their recorded
// result is stored under. Change a block in any way that matters and its key changes, so the build
// refuses to show a stale compiler error or output.

import { createHash } from 'node:crypto';

// Every block with code, in reading order, wherever it sits in a lesson.
export function codeBlocks(lesson) {
  const out = [];
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    if (typeof o.code === 'string') out.push(o);
    for (const [k, v] of Object.entries(o)) if (k !== 'code' && k !== 'files') walk(v);
  };
  walk(lesson);
  return out;
}

export const langOf = b => b.lang || 'rust';
export const rustBlocks = lesson => codeBlocks(lesson).filter(b => langOf(b) === 'rust' && !b.fragment);

// The file inside the project: the shown path without its note, e.g. "src/main.rs (before)" → "src/main.rs".
export const filePathOf = b => {
  const p = (b.path || 'src/main.rs').replace(/ \(.*\)$/, '').trim();
  const at = p.search(/(^|\/)(src|tests|examples|database)\//);
  return at < 0 ? 'src/main.rs' : p.slice(at).replace(/^\//, '');
};

export const blockKey = b => createHash('sha256').update(JSON.stringify({
  code: b.code, file: filePathOf(b), crate: b.crate || 'hello', deps: b.deps || [], files: b.files || {},
  broken: !!b.broken, expect: b.expect || null, run: b.run || null, test: b.test || null, db: b.db || null,
  clippy: !!b.clippy, allowWarnings: !!b.allowWarnings,
  ...(b.devDeps ? { devDeps: b.devDeps } : {}),
  ...(b.app ? { app: true } : {}),   // only when present, so older keys stay the same
})).digest('hex').slice(0, 16);
