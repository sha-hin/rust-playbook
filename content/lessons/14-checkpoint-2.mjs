// Week 2 · Day 7 · Checkpoint: modules, error conversion with #[from], borrowing a map, a failing test, clippy.

const PARSE = String.raw`pub fn entry_level(line: &str) -> Option<&str> {
    let (head, _message) = line.split_once(": ")?;
    let (_environment, level) = head.rsplit_once('.')?;
    Some(level)
}`;

const LIB_BROKEN = String.raw`mod parse;`;
const LIB_FIXED = String.raw`pub mod parse;`;

const MAIN = String.raw`use logstat::parse;

fn main() {
    let line = "[2026-11-30 09:41:03] production.ERROR: Deadlock found";
    match parse::entry_level(line) {
        Some(level) => println!("{level}"),
        None => println!("not an entry"),
    }
}`;

const DEPS = ['thiserror = "2.0.21"'];
const NIGHTS = '3\n7\n2\n';

export default {
  description: 'Week 2 checkpoint for Rust beginners coming from PHP: fix a private module, convert errors with thiserror’s #[from], release a borrow from a HashMap, fix a bug a test finds, and clean up a clippy warning, then pass the logstat v2 exit check.',
  practiceTime: '1–2 h',
  intro: [
    'Five problems, one per theme of the week: modules, errors, collections, tests and clippy. Two of them compile fine: one has a bug only a test finds, one works but would not pass review. As last week, write your one-sentence explanation before opening the answer.',
    'Then the exit check for logstat v2. Pass both before Week 3.',
  ],
  sections: [
    {
      title: '1. A module main.rs cannot reach',
      blocks: [
        {
          text: ['`src/parse.rs` holds the function; `src/lib.rs` declares the module; `src/main.rs` uses it:'],
          path: 'src/main.rs',
          crate: 'logstat',
          noTrack: true,
          broken: true,
          expect: 'E0603',
          code: MAIN,
          files: { 'src/lib.rs': LIB_BROKEN, 'src/parse.rs': PARSE },
          after: ['`src/lib.rs` contains one line, `mod parse;`, and `src/parse.rs` has `pub fn entry_level`. The warning above the error is the same problem from the other side: inside the library nothing uses `entry_level`, and outside nothing can.'],
        },
        {
          solution: true,
          text: [
            '**One sentence:** `entry_level` is public inside its module, but the module itself is private to the library, so nothing outside the library can name it.',
            '**The fix:** `pub mod parse;` in `src/lib.rs`. Visibility is checked at every step of a path: `logstat::parse::entry_level` needs `parse` and `entry_level` both public.',
          ],
          path: 'src/lib.rs',
          crate: 'logstat',
          noTrack: true,
          code: LIB_FIXED,
          files: { 'src/main.rs': MAIN, 'src/parse.rs': PARSE },
        },
        {
          solution: 'Show the output',
          path: 'src/main.rs',
          crate: 'logstat',
          noTrack: true,
          hideCode: true,
          code: MAIN,
          files: { 'src/lib.rs': LIB_FIXED, 'src/parse.rs': PARSE },
          run: true,
        },
      ],
    },
    {
      title: '2. Two kinds of failure, one error type',
      blocks: [
        {
          text: ['A file of nights, one number per line. Reading can fail with an `io::Error`, parsing with a `ParseIntError`, and the function promises an `ImportError`:'],
          path: 'src/main.rs',
          deps: DEPS,
          broken: true,
          expect: 'E0277',
          code: String.raw`use std::fs;
use std::io;
use std::num::ParseIntError;
use std::process::ExitCode;

use thiserror::Error;

#[derive(Debug, Error)]
enum ImportError {
    #[error("cannot read the file: {0}")]
    Read(io::Error),

    #[error("a line is not a number of nights: {0}")]
    Nights(ParseIntError),
}

fn total_nights(path: &str) -> Result<u32, ImportError> {
    let text = fs::read_to_string(path)?;
    let mut total: u32 = 0;
    for line in text.lines() {
        let nights: u32 = line.trim().parse()?;
        total += nights;
    }
    Ok(total)
}

fn main() -> ExitCode {
    match total_nights("nights.txt") {
        Ok(total) => {
            println!("{total} nights");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("import: {error}");
            ExitCode::FAILURE
        }
    }
}`,
          after: ['Two errors, one cause. The first is the `?` after `read_to_string`. The second is the `?` after `parse`, reported differently because the compiler tried to make `parse` produce an `ImportError` directly.'],
        },
        {
          solution: true,
          text: [
            '**One sentence:** `?` can only pass an `io::Error` up as an `ImportError` if a conversion between them exists, and none was written.',
            '**The fix:** `#[from]` on each field. thiserror then writes the `From` conversion the compiler’s note asked for (Day 3), and `?` uses it automatically. No `map_err` needed.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::fs;
use std::io;
use std::num::ParseIntError;
use std::process::ExitCode;

use thiserror::Error;

#[derive(Debug, Error)]
enum ImportError {
    #[error("cannot read the file: {0}")]
    Read(#[from] io::Error),

    #[error("a line is not a number of nights: {0}")]
    Nights(#[from] ParseIntError),
}

fn total_nights(path: &str) -> Result<u32, ImportError> {
    let text = fs::read_to_string(path)?;
    let mut total: u32 = 0;
    for line in text.lines() {
        let nights: u32 = line.trim().parse()?;
        total += nights;
    }
    Ok(total)
}

fn main() -> ExitCode {
    match total_nights("nights.txt") {
        Ok(total) => {
            println!("{total} nights");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("import: {error}");
            ExitCode::FAILURE
        }
    }
}`,
          run: { files: { 'nights.txt': NIGHTS } },
          after: [
            'Use `#[from]` when the wrapped error says enough on its own. When the message needs context the original error lacks, like the file path or the line number in logstat’s `LogError`, use `map_err` and add it, as logstat does.',
          ],
        },
      ],
    },
    {
      title: '3. Reading a map while changing it',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0502',
          code: String.raw`use std::collections::HashMap;

fn main() {
    let mut rates: HashMap<String, u64> = HashMap::new();
    rates.insert(String::from("Nyhavn flat"), 15_010);

    let old_rate = rates.get("Nyhavn flat");
    rates.insert(String::from("Nyhavn flat"), 16_500);

    println!("old: {old_rate:?}");
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** `get` lends a reference into the map, and `insert` may change or move that very value while the reference is still going to be printed.',
            '**The fix:** you want the old **number**, not a view into the map: `.copied()` copies the `u64` out (it is `Copy`), and the borrow ends on that line.',
          ],
          path: 'src/main.rs',
          code: String.raw`use std::collections::HashMap;

fn main() {
    let mut rates: HashMap<String, u64> = HashMap::new();
    rates.insert(String::from("Nyhavn flat"), 15_010);

    let old_rate: Option<u64> = rates.get("Nyhavn flat").copied();
    rates.insert(String::from("Nyhavn flat"), 16_500);

    println!("old: {old_rate:?}, new: {:?}", rates.get("Nyhavn flat"));
}`,
          run: true,
          after: ['`insert` also returns the value it replaced, as an `Option`. So `let old_rate = rates.insert(…, 16_500);` does both in one step.'],
        },
      ],
    },
    {
      title: '4. A test finds the bug',
      blocks: [
        {
          text: ['This compiles, and the function looks right. The test says otherwise:'],
          path: 'src/lib.rs',
          code: String.raw`/// True if the entry's timestamp falls on or before the given day ("2026-11-30").
pub fn on_or_before(timestamp: &str, day: &str) -> bool {
    timestamp <= day
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn includes_the_day_itself() {
        assert!(on_or_before("2026-11-30 09:41:03", "2026-11-30"));
    }

    #[test]
    fn excludes_the_next_day() {
        assert!(!on_or_before("2026-12-01 00:00:00", "2026-11-30"));
    }
}`,
          test: { exit: 101 },
        },
        {
          solution: true,
          text: [
            '**One sentence:** compared as text, `"2026-11-30 09:41:03"` is longer than `"2026-11-30"` with the same start, so it sorts after it, and every entry of the last day was left out.',
            '**The fix:** compare the date part only. `get(..10)` is the slice that returns `None` instead of panicking when there are fewer than 10 bytes or byte 10 falls inside a character.',
          ],
          path: 'src/lib.rs',
          code: String.raw`/// True if the entry's timestamp falls on or before the given day ("2026-11-30").
pub fn on_or_before(timestamp: &str, day: &str) -> bool {
    match timestamp.get(..10) {
        Some(date) => date <= day,
        None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn includes_the_day_itself() {
        assert!(on_or_before("2026-11-30 09:41:03", "2026-11-30"));
    }

    #[test]
    fn excludes_the_next_day() {
        assert!(!on_or_before("2026-12-01 00:00:00", "2026-11-30"));
    }
}`,
          test: true,
          after: ['The bug is invisible on most days of a log and wrong on exactly the day people check. That is what a test for the edge is for.'],
        },
      ],
    },
    {
      title: '5. It works, and clippy says no',
      blocks: [
        {
          text: ['A loop that a PHP developer writes by reflex:'],
          path: 'src/main.rs',
          clippy: true,
          code: String.raw`fn total(prices: &[u64]) -> u64 {
    let mut sum: u64 = 0;
    for i in 0..prices.len() {
        sum += prices[i];
    }
    sum
}

fn main() {
    println!("{}", total(&[15_010, 15_010, 18_000]));
}`,
          run: true,
        },
        {
          solution: true,
          text: [
            '**One sentence:** looping over positions and indexing is longer, checks every `[i]` against the length, and hides that the loop only ever reads each price once.',
            '**The fix:** loop over the items, as on Day 2. (In Week 3 this whole function becomes `prices.iter().sum()`.)',
          ],
          path: 'src/main.rs',
          code: String.raw`fn total(prices: &[u64]) -> u64 {
    let mut sum: u64 = 0;
    for price in prices {
        sum += price;
    }
    sum
}

fn main() {
    println!("{}", total(&[15_010, 15_010, 18_000]));
}`,
          run: true,
        },
      ],
    },
    {
      title: 'The logstat v2 exit check',
      blocks: [
        {
          text: ['Your logstat v2 passes when every line here is true:'],
          table: [
            ['Check', 'How to verify'],
            ['`cargo test` passes, with tests for the parser, the filters and the counting', 'Run it; break `parse_entry` on purpose and watch a test fail'],
            ['`cargo clippy --all-targets` and `cargo fmt --check` are silent', '`--all-targets` includes the test code'],
            ['No `unwrap()` or `expect()` outside `#[cfg(test)]`', 'Search `src/`'],
            ['Every failure prints one sentence starting with `logstat:` on stderr', 'Missing file, bad `--since`, unreadable line'],
            ['Wrong usage exits 2, a failed run exits 1, success exits 0', '`echo $?` after each'],
            ['`--help` explains every flag', 'Run it'],
            ['`main.rs` has no parsing or counting logic', 'Read it: flags in, report out'],
            ['Pushed to GitHub with a README showing `--help` and one example', 'Open the repository page'],
          ],
        },
      ],
    },
  ],
  php: {
    title: 'What PHP would have done',
    blocks: [
      {
        table: [
          ['Problem', 'PHP', 'Rust'],
          ['1. Using an internal part from outside', 'Classes are public by default; nothing stops it', 'Compile error E0603'],
          ['2. Two error kinds through one function', 'Any exception passes through, typed or not', 'Compile error E0277 until a conversion exists'],
          ['3. Reading a value while changing its container', 'Works; you may see the old or the new value', 'Compile error E0502'],
          ['4. A string comparison bug on the last day', 'Same bug, same silence', 'Same bug: only a test finds it'],
          ['5. Loop by index', 'Normal style', 'clippy flags it'],
        ],
        after: ['Row 4 is the honest one: no compiler catches a wrong condition. That is why logstat has tests, in Rust as in PHP.'],
      },
    ],
  },
  next: 'Week 3 starts with closures, then iterators: the style most Rust code is written in, and the one that makes csv2json fast.',
};
