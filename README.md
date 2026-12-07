# Rust Playbook: Rust in 6 weeks, for Laravel developers

**Live course:** https://sha-hin.dev/rust-playbook/

A free, day-by-day Rust course for PHP and Laravel developers. Read and write Rust, build real
command-line tools, and plug Rust into a Laravel app two ways: a worker binary an artisan command runs,
and an axum service Laravel calls over HTTP.

- 6 weeks, 7 days each, 2 to 3 hours a day (Week 6: Laravel Rust, the official framework, pinned to 0.1.4)
- Days 1–5 teach one small concept at a time, Day 6 builds the week's tool, Day 7 is the checkpoint
- Every idea compared with the PHP you already know
- Every program on the site is compiled with Rust 1.100.1 (2024 edition), and every compiler error and
  output on the site is exactly what cargo printed

By [Mohamed Shahin](https://sha-hin.dev).

## Agent skill

The course's rules as a skill for Claude Code, Cursor, Codex, Copilot and other coding agents: what each day
teaches, from the basics to Laravel Rust, with a link to the lesson behind every rule.

```bash
npx skills add sha-hin/rust-playbook
```

The skill is [`skills/rust-for-laravel-developers/SKILL.md`](skills/rust-for-laravel-developers/SKILL.md).

## The tools you build

| Week | Tool | What it shows |
| --- | --- | --- |
| 1–2 | `logstat` | A CLI that counts a laravel.log by level: streaming files, enums, errors, clap, tests |
| 3 | `csv2json` | 100K survey rows to JSON Lines, parallel with rayon, benchmarked against PHP |
| 4 | `laravel-rust-worker` | tokio + sqlx, run from an artisan command with Laravel's `Process` |
| 5 | `laravel-rust-service` | An axum API with validation, errors, middleware, called with Laravel's `Http` |

## Editing the course

- The plan (weeks, days, which are published): [`content/course.mjs`](content/course.mjs)
- Each day's text and code: [`content/lessons/<slug>.mjs`](content/lessons)
- The rules each day ends with: [`content/remember.mjs`](content/remember.mjs)
- How lessons are written: [`CLAUDE.md`](CLAUDE.md)

```bash
node build/fmt-rust.mjs     # rustfmt every Rust block, in place
node build/check-rust.mjs   # compile, clippy and run every block with cargo; records the real output
node build/build.mjs        # regenerates the pages, sitemap and 404 from the recorded output
```

`check-rust.mjs` fails if a normal block does not compile, has warnings, is not rustfmt-formatted or
upsets clippy; if a block marked `broken` compiles or fails with a different error code; or if a program
exits with an unexpected code. `build.mjs` refuses to build a page whose code has no recorded result.

Requires Node 22 and a Rust toolchain (`rustup`). From Week 4 on, the checker also needs:

- **Postgres** at `$CHECK_DATABASE_URL` (default `postgres://postgres@127.0.0.1:5432/nordic`); each block
  that uses it resets its own tables first;
- **port 8000 free**: the checker starts `build/fixtures/api.mjs`, a small Laravel-style API, there;
- **PHP** for `php -l` on the Laravel code (it is syntax-checked, never executed).

## License

MIT
