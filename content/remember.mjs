// The two or three rules each day leaves you with: shown at the end of the lesson, under "Remember".
// Rules, not a summary: what to do next time, in a sentence each.

export default {
  1: ['`cargo check` while writing, `cargo run` to try, `cargo build --release` to measure or ship.', 'Read a compiler error top to bottom: the code, the arrow to the line, the underline, then the `help:`.'],
  2: ['Variables are immutable unless marked `mut`; shadow with `let` to transform a value step by step.', 'Types never convert on their own: convert on purpose with `u64::from()`.', 'A function returns its last expression; a stray semicolon turns it into `()`.'],
  3: ['One owner per value; assigning or passing a `String` moves it, and the old name is dead.', 'Numbers and booleans are copied; `.clone()` is an explicit, visible cost that needs a reason.'],
  4: ['`&` reads, `&mut` changes, a plain type takes ownership: the signature tells you which.', 'Many readers or one writer, never both; a borrow ends at its last use, so reorder before anything else.', 'Parameters that read text are `&str`.'],
  5: ['A fixed set of values is an enum, and a `match` on it must handle every case; avoid `_` when the cases are known.', 'A value that may be missing is an `Option`: handle it with `match`, `if let`, `let … else`, or pass it on with `?`.'],
  6: ['Read big files line by line with `BufReader`, never all at once.', 'A tool reports every failure on stderr with a non-zero exit code; it never skips a problem silently.'],
  7: ['Fix the design the error points at, not the error: no `.clone()` or `.unwrap()` to make it go away.'],
  8: ['Only what a `mod` line declares is compiled; everything is private until marked `pub`.', 'Put the logic in `lib.rs` and keep `main.rs` to reading input and printing output.'],
  9: ['`Vec` for lists, `HashMap` for lookups, `BTreeMap` when the order of keys matters.', 'Every “maybe missing” lookup returns an `Option`: `get`, `split_once`, `find`.', 'Count with `*map.entry(key).or_insert(0) += 1`.'],
  10: ['A function that can fail returns a `Result`, and `?` passes the error up visibly.', 'Low-level functions return errors; only `main` decides how to report them and with which exit code.', '`unwrap()` is for tests; a tool never panics on input or I/O.'],
  11: ['A bound like `T: PartialOrd` says what a generic type must be able to do; the compiler tells you which one is missing.', 'Implement `Display` for anything a person reads; `derive` the mechanical traits (`Debug`, `PartialEq`, `Hash`…).'],
  12: ['Write a lifetime only when the compiler asks, and then it is the `\'a` in its `help:` line.', 'Tests live in a `#[cfg(test)] mod tests` at the bottom of the file they test; test the edges, not only the happy path.'],
  13: ['A CLI is a struct of flags for clap, a library that returns a `Result`, and a `main` that maps it to output and an exit code.', 'Pass `impl BufRead` instead of a file, and the same function is testable with plain text.'],
  14: ['A compiler error means the code is wrong; a passing build does not mean it is right: tests and clippy cover the rest.'],
  15: ['A closure borrows what it uses unless it is `move`; use `move` when it must outlive the place it was made.', 'Accept closures with `impl Fn`, `impl FnMut` or `impl FnOnce`, the loosest your function can work with.'],
  16: ['Adapters (`map`, `filter`) do nothing until a consumer (`collect`, `sum`, `for`) pulls the items through.', '`filter_map` parses and drops failures in one step; collecting into `Result<Vec<_>, _>` stops at the first error.'],
  17: ['Describe the data as a struct and derive `Serialize` / `Deserialize`: the type is the validation.', '`Option` for fields that may be missing, `rename_all` for an API’s naming, `Value` only for shapes you cannot know.'],
  18: ['Stream CSV row by row with `deserialize()`, and decide on purpose: reject the batch or report each bad row and continue.', 'Report bad rows on stderr with their line numbers, and always say how many were skipped.'],
  19: ['Change `iter()` to `par_iter()` for CPU-bound work on many items; measure with `--release` before keeping it.', 'Never share mutable state across threads: `map` and let rayon `collect`, `sum` or `reduce`.'],
  20: ['Stream in batches: read a batch, process it in parallel, write it in order, and never forget the last partial batch.', 'Rust is worth it for the heavy loop; keep the queue, retries and database work in Laravel.'],
  21: ['The bugs that compile are the ones tests must cover: early returns, partial batches, optional fields.'],
};
