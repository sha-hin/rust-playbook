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
};
