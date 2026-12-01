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
};
