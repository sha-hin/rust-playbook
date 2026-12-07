---
name: rust-for-laravel-developers
description: Rules for writing Rust as a PHP / Laravel developer, from basics to Laravel Rust, from the free Rust Playbook course. Use when writing, reviewing or learning Rust code, a Rust worker or service that Laravel calls, or a Laravel Rust app.
---

# Rust for Laravel developers

These rules come from [Rust Playbook](https://sha-hin.dev/rust-playbook/), a free 6-week course that teaches Rust to PHP and Laravel developers and ends with Laravel Rust (0.1.4). Each rule is what one day of the course leaves you with, and links to that lesson: the concept, the PHP equivalent, and the real cargo errors a PHP developer runs into. When you apply a rule, you can point the developer to its lesson.

Write code that follows them: production quality even when small, every error handled, and errors on stderr with non-zero exit codes in tools.

## Week 1: Basics and ownership

[Cargo and your first program](https://sha-hin.dev/rust-playbook/01-cargo/)
- `cargo check` while writing, `cargo run` to try, `cargo build --release` to measure or ship.
- Read a compiler error top to bottom: the code, the arrow to the line, the underline, then the `help:`.

[Variables, types and functions](https://sha-hin.dev/rust-playbook/02-basics/)
- Variables are immutable unless marked `mut`; shadow with `let` to transform a value step by step.
- Types never convert on their own: convert on purpose with `u64::from()`.
- A function returns its last expression; a stray semicolon turns it into `()`.

[Ownership: who owns a value](https://sha-hin.dev/rust-playbook/03-ownership/)
- One owner per value; assigning or passing a `String` moves it, and the old name is dead.
- Numbers and booleans are copied; `.clone()` is an explicit, visible cost that needs a reason.

[Borrowing and slices](https://sha-hin.dev/rust-playbook/04-borrowing/)
- `&` reads, `&mut` changes, a plain type takes ownership: the signature tells you which.
- Many readers or one writer, never both; a borrow ends at its last use, so reorder before anything else.
- Parameters that read text are `&str`.

[Structs, enums and match](https://sha-hin.dev/rust-playbook/05-structs-enums/)
- A fixed set of values is an enum, and a `match` on it must handle every case; avoid `_` when the cases are known.
- A value that may be missing is an `Option`: handle it with `match`, `if let`, `let … else`, or pass it on with `?`.

[Build logstat v1](https://sha-hin.dev/rust-playbook/06-logstat-v1/)
- Read big files line by line with `BufReader`, never all at once.
- A tool reports every failure on stderr with a non-zero exit code; it never skips a problem silently.

[Week 1 checkpoint](https://sha-hin.dev/rust-playbook/07-checkpoint-1/)
- Fix the design the error points at, not the error: no `.clone()` or `.unwrap()` to make it go away.


## Week 2: Errors, collections, traits

[Modules and project layout](https://sha-hin.dev/rust-playbook/08-modules/)
- Only what a `mod` line declares is compiled; everything is private until marked `pub`.
- Put the logic in `lib.rs` and keep `main.rs` to reading input and printing output.

[Vec, String and HashMap](https://sha-hin.dev/rust-playbook/09-collections/)
- `Vec` for lists, `HashMap` for lookups, `BTreeMap` when the order of keys matters.
- Every “maybe missing” lookup returns an `Option`: `get`, `split_once`, `find`.
- Count with `*map.entry(key).or_insert(0) += 1`.

[Result and the ? operator](https://sha-hin.dev/rust-playbook/10-errors/)
- A function that can fail returns a `Result`, and `?` passes the error up visibly.
- Low-level functions return errors; only `main` decides how to report them and with which exit code.
- `unwrap()` is for tests; a tool never panics on input or I/O.

[Generics and traits](https://sha-hin.dev/rust-playbook/11-traits/)
- A bound like `T: PartialOrd` says what a generic type must be able to do; the compiler tells you which one is missing.
- Implement `Display` for anything a person reads; `derive` the mechanical traits (`Debug`, `PartialEq`, `Hash`…).

[Lifetimes and tests](https://sha-hin.dev/rust-playbook/12-lifetimes-tests/)
- Write a lifetime only when the compiler asks, and then it is the `'a` in its `help:` line.
- Tests live in a `#[cfg(test)] mod tests` at the bottom of the file they test; test the edges, not only the happy path.

[Build logstat v2](https://sha-hin.dev/rust-playbook/13-logstat-v2/)
- A CLI is a struct of flags for clap, a library that returns a `Result`, and a `main` that maps it to output and an exit code.
- Pass `impl BufRead` instead of a file, and the same function is testable with plain text.

[Week 2 checkpoint](https://sha-hin.dev/rust-playbook/14-checkpoint-2/)
- A compiler error means the code is wrong; a passing build does not mean it is right: tests and clippy cover the rest.


## Week 3: Iterators, real data, speed

[Closures](https://sha-hin.dev/rust-playbook/15-closures/)
- A closure borrows what it uses unless it is `move`; use `move` when it must outlive the place it was made.
- Accept closures with `impl Fn`, `impl FnMut` or `impl FnOnce`, the loosest your function can work with.

[Iterators](https://sha-hin.dev/rust-playbook/16-iterators/)
- Adapters (`map`, `filter`) do nothing until a consumer (`collect`, `sum`, `for`) pulls the items through.
- `filter_map` parses and drops failures in one step; collecting into `Result<Vec<_>, _>` stops at the first error.

[serde and JSON](https://sha-hin.dev/rust-playbook/17-serde/)
- Describe the data as a struct and derive `Serialize` / `Deserialize`: the type is the validation.
- `Option` for fields that may be missing, `rename_all` for an API’s naming, `Value` only for shapes you cannot know.

[Streaming CSV](https://sha-hin.dev/rust-playbook/18-csv/)
- Stream CSV row by row with `deserialize()`, and decide on purpose: reject the batch or report each bad row and continue.
- Report bad rows on stderr with their line numbers, and always say how many were skipped.

[Parallelism with rayon](https://sha-hin.dev/rust-playbook/19-rayon/)
- Change `iter()` to `par_iter()` for CPU-bound work on many items; measure with `--release` before keeping it.
- Never share mutable state across threads: `map` and let rayon `collect`, `sum` or `reduce`.

[Build csv2json](https://sha-hin.dev/rust-playbook/20-csv2json/)
- Stream in batches: read a batch, process it in parallel, write it in order, and never forget the last partial batch.
- Rust is worth it for the heavy loop; keep the queue, retries and database work in Laravel.

[Week 3 checkpoint](https://sha-hin.dev/rust-playbook/21-checkpoint-3/)
- The bugs that compile are the ones tests must cover: early returns, partial batches, optional fields.


## Week 4: Async and plugging into Laravel

[async, await and tokio](https://sha-hin.dev/rust-playbook/22-async/)
- Async is for waiting, rayon is for computing; a future does nothing until it is awaited.
- `join!` for a few futures, `JoinSet` or a stream for many; never block the thread inside async code.

[HTTP with reqwest](https://sha-hin.dev/rust-playbook/23-reqwest/)
- One `Client` with a timeout, reused; check the status before decoding the body.
- Retry only timeouts, connection failures, 429 and 5xx, with backoff; limit concurrency with `buffer_unordered`.

[Databases with sqlx](https://sha-hin.dev/rust-playbook/24-sqlx/)
- Bind every value with `$1`, never format it into SQL; nullable columns are `Option` fields.
- Writes that belong together go in one transaction: dropping it without `commit()` rolls it back.

[Config and logging](https://sha-hin.dev/rust-playbook/25-config-logging/)
- Read and check all config once at startup; fail before touching anything.
- Logs go to stderr without colour codes when another program reads them; stdout carries only the result.

[Calling Rust from Laravel](https://sha-hin.dev/rust-playbook/26-laravel-process/)
- The protocol: job on stdin, one JSON result on stdout, logs on stderr, exit code 0 done · 1 retry · 2 bad job · 3 partly done.
- One PHP class owns the protocol and maps every exit code to exactly one decision.

[Build the Laravel worker](https://sha-hin.dev/rust-playbook/27-worker/)
- Load a batch in a few queries, wait for many calls at once, save in one transaction.
- Tell “try again later” apart from “never possible”, and let Laravel own the retries.

[Week 4 checkpoint](https://sha-hin.dev/rust-playbook/28-checkpoint-4/)
- A transaction, a status check and a clean stdout are decisions; Rust only enforces the ones you made.


## Week 5: Axum microservice

[Routing and handlers](https://sha-hin.dev/rust-playbook/29-axum-routing/)
- A handler is an async function: extractors in, anything that is `IntoResponse` out.
- A path or query that does not parse is rejected before your code runs; type the parameters and let axum answer 400.

[JSON in and out, with validation](https://sha-hin.dev/rust-playbook/30-axum-json/)
- The body extractor goes last; validate before anything else, and answer 422 in the shape Laravel’s client already reads.

[Shared state](https://sha-hin.dev/rust-playbook/31-axum-state/)
- Build what handlers share once in `main`, put it in a `Clone` state struct, and hand it to the router with `with_state`.
- Share settings with `Arc`, counters with atomics; a `PgPool` is already a cheap handle.

[Errors as responses](https://sha-hin.dev/rust-playbook/32-axum-errors/)
- Handlers return `Result<…, AppError>`, and `AppError` decides the status and the body in one place.
- A 500 logs the detail and shows the client nothing; let the database’s unique index decide conflicts.

[Middleware](https://sha-hin.dev/rust-playbook/33-axum-middleware/)
- The last `.layer` runs first; `route_layer` covers only the routes added before it.
- Stop on SIGTERM as well as Ctrl-C, and let requests in progress finish.

[Build the service](https://sha-hin.dev/rust-playbook/34-service/)
- Answer 202 at once and do slow work in a spawned task that records every outcome, with a limit on how many run together.
- A client-chosen reference makes a POST safe to retry; resume unfinished work at startup.

[Tests and the Week 5 checkpoint](https://sha-hin.dev/rust-playbook/35-checkpoint-5/)
- Test the router with `oneshot` and a database per test; a test is the cheapest guard against a refactor that changes who can reach a route.


## Week 6: Laravel Rust

[Laravel Rust: install and the shape of an app](https://sha-hin.dev/rust-playbook/36-laravel-rust/)
- Laravel Rust is Laravel’s own framework written in Rust, on axum and tokio: a new application, not a bridge to a PHP one.
- `src/app.rs` is `bootstrap/app.php`; every `laravel` command compiles the application, then runs it.

[Routes, handlers and typed input](https://sha-hin.dev/rust-playbook/37-lr-routes-input/)
- Rules live on the input struct (`#[laravel::input]` + `#[validate]`); a handler that takes `Valid<T>` only ever sees valid input.
- A route parameter’s type is its constraint: a value that does not parse is a 404.

[Models and migrations](https://sha-hin.dev/rust-playbook/38-lr-models/)
- A model is a struct with `#[model]`: every column a typed field, and typed columns in queries, so a wrong column or type does not compile.
- Relationships are never lazy-loaded: ask with `with(…)`. Migrations only go forward.

[Errors, middleware and the HTTP client](https://sha-hin.dev/rust-playbook/39-lr-errors-http/)
- Settings are a `Section` with `#[env(…, required)]`: the application will not start without them.
- An error type can carry its status (`#[derive(Status)]`); a 5xx shows the client `Server Error` and logs the cause with its context.

[Queues and tasks](https://sha-hin.dev/rust-playbook/40-lr-queues/)
- A job is a `Queueable` struct with a `#[job]` impl; give it a stable `name`, `tries` and `backoff`, and a `failed` hook that leaves no record half-done.
- `task::map(items, n, …)` makes n calls at a time and keeps the order.

[Build the service on Laravel Rust](https://sha-hin.dev/rust-playbook/41-lr-service/)
- `first_or_create(…).found_or_created()` with a unique index makes a POST safe to retry, even at the same moment.
- A job that can run twice must find out it already ran; save a batch in one `db::transaction`.

[Tests and the Week 6 checkpoint](https://sha-hin.dev/rust-playbook/42-checkpoint-6/)
- `#[laravel::test]` with `client::fake`, `queue::fake` and `app.job` reads like a Laravel feature test; a test without its fake also tests what the fake would have stopped.
