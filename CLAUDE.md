# CLAUDE.md: writing Rust Playbook lessons

## The course
- Follows the 6-week plan in `content/course.mjs` (Week 6: Laravel Rust): Days 1–5 teach, Day 6 builds the week's tool, Day 7 is
  the checkpoint. Do not add, drop or reorder days or topics without asking the author first.
- The reader is a PHP / Laravel developer who has never written Rust. Goal: read and write Rust, build
  tools, and connect Rust to Laravel. It is a side skill, not a career switch: no `unsafe`, no macros by
  hand, no advanced lifetimes.
- Time budget: 2–3 hours a day including the Book chapter and Rustlings. A lesson page reads in 10–25 min.

- The structure may change: the author may add a week (a Laravel + Rust package) or turn each week into a
  “Day” whose seven pages are called “Lesson”, as in Pattern Playbook. Do not restructure until asked, but
  write so that change is cheap: refer to earlier material by topic with a link (`[the borrowing lesson](L#04)`),
  not as “Day 4” or “yesterday”; keep “Tomorrow:” to the `next` line only; never call a page the last or final one.

## One small concept at a time
- Each numbered section teaches one idea. Never introduce two new ideas in the same example. If an example
  needs something not taught yet, either teach it first in its own section or pick another example.
- A Week's lessons only use what that Week and earlier ones taught. A later topic may be named in one
  sentence ("Week 2 covers this") and used in its simplest form only when unavoidable.
- Direct explanation, then a small complete program, then what it printed. No quiz-style back-and-forth.
- Every lesson has "Coming from PHP": the same idea in PHP, and the honest difference.

## Code
- Every Rust block is a complete program (or `fragment: true` when it is a piece of a file, and then it
  must be marked as a part in its path, e.g. `(part of main)`).
- Production quality even when small: types explicit where they help, no `unwrap()` outside a lesson that
  explains why, no `.clone()` without a reason in the text, no silent failures, errors on stderr with
  non-zero exit codes in tools.
- The site's code is exactly `cargo fmt` output (run `node build/fmt-rust.mjs`) and clippy-clean. A block
  may knowingly trigger clippy only with `clippy: true`, and the lesson then shows and explains it.
- `broken: true` + `expect: 'E0382'` for code the compiler rejects. The error shown is cargo's real output;
  never write compiler output by hand. Program output comes from `run`, also recorded, never typed.
- Prefer errors with one clear message. If an example's error drags in pages of std internals, change the
  example.
- `allowWarnings: true` only when the warning is the point of the section, and the text explains it.
- Build-day tools are followed across lessons with `crate: '<name>'`; a file shown again is shown whole
  with its changes marked automatically.

## Examples and tone
- Examples come from a Laravel developer's world: logs, bookings, queues, survey rows, HTTP calls.
- A build day opens with a realistic request from a teammate (`task`), with a believable need.
- Short sentences, plain words, no filler, no motivational wrap-ups. Facts about tools (versions, crate
  APIs, Rustlings exercise names) are checked against the real thing before they are written.

## Week 6: Laravel Rust
- Pinned to `laravel-rust` 0.1.4 and the skeleton in `build/fixtures/laravel-app` (see its SOURCE.md). Never
  write a Laravel Rust API from memory: check it in the crate's bundled docs
  (`~/.cargo/registry/src/*/laravel-rust-0.1.4/docs`) or its source.
- Blocks use `app: true` (and `crate: 'nordic'`): built inside the skeleton, formatted at width 120, with
  `run.commands` / `run.setup` for `laravel …` commands. The app listens on 3000 (`SERVER_PORT`).
- Laravel Rust needs Rust 1.99 or later. The whole site is checked on Rust 1.100.1 (`rustup update` gets the
  current stable); after a toolchain update, run `node build/check-rust.mjs --all` and review what changed.
