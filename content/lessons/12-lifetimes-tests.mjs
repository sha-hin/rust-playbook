// Week 2 · Day 5 · Lifetimes (to read them) and tests (to write them).

const PARSE = String.raw`/// The level and message of an entry's first line, borrowed from the line itself.
pub fn split_entry(line: &str) -> Option<(&str, &str)> {
    if !line.starts_with('[') {
        return None;
    }
    let (head, message) = line.split_once(": ")?;
    let (_, level) = head.rsplit_once('.')?;
    Some((level, message))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_an_entry() {
        let line = "[2026-11-30 09:41:03] production.ERROR: Deadlock found";
        assert_eq!(split_entry(line), Some(("ERROR", "Deadlock found")));
    }

    #[test]
    fn keeps_colons_inside_the_message() {
        let line = "[2026-11-30 09:41:03] production.ERROR: SQLSTATE[40001]: Serialization failure";
        assert_eq!(
            split_entry(line),
            Some(("ERROR", "SQLSTATE[40001]: Serialization failure"))
        );
    }

    #[test]
    fn ignores_stack_trace_lines() {
        assert_eq!(
            split_entry("#0 /var/www/app/Actions/ConfirmBooking.php(41)"),
            None
        );
        assert_eq!(split_entry("[stacktrace]"), None);
    }
}`;

export default {
  description: 'Week 2, Day 5 of Rust for PHP developers: reading lifetime annotations like \'a, why most functions need none, structs that borrow, and unit tests with #[test], assert_eq! and cargo test, compared with PHPUnit and Pest.',
  practiceTime: '60–90 min',
  intro: [
    'Two unrelated topics, kept short. **Lifetimes**: just enough to read `\'a` in a signature and fix the one error that asks for it. This course never needs more. **Tests**: Rust has a test runner built in, and from today every tool you write has tests.',
  ],
  sections: [
    {
      title: '1. Which input does the result borrow from?',
      blocks: [
        {
          text: [
            'A function that returns a reference must make clear what it borrows from, so the compiler can check the result is not used after that thing is gone. With one reference parameter, the answer is obvious. With two, the compiler cannot guess:',
          ],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0106',
          code: String.raw`fn longer(a: &str, b: &str) -> &str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    println!("{}", longer("Payment failed", "Deadlock"));
}`,
        },
      ],
    },
    {
      title: '2. Reading \'a',
      blocks: [
        {
          text: [
            'A **lifetime** is a name for “how long a reference is valid”, written with an apostrophe: `\'a`. The compiler’s suggestion reads: “there is some span `\'a`; both inputs live at least that long, and the result is valid for that span too”. In other words, the result may borrow from either input, so it lives no longer than the shorter of them.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    println!("{}", longer("Payment failed", "Deadlock"));
}`,
          run: true,
          after: [
            'A lifetime annotation changes nothing at runtime. It is a promise in the signature that the compiler checks at every call.',
          ],
        },
      ],
    },
    {
      title: '3. What the promise protects',
      blocks: [
        {
          text: ['Here the result might point into `b`, and `b` is freed at the end of the inner block, before the result is printed:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0597',
          code: String.raw`fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let a = String::from("Deadlock");
    let result;
    {
        let b = String::from("Payment failed");
        result = longer(&a, &b);
    }
    println!("{result}");
}`,
          after: ['This is the dangling reference of Day 4, caught across a function call. Without the annotation, the compiler could not know that `result` depends on `b`.'],
        },
      ],
    },
    {
      title: '4. Why you almost never write them',
      blocks: [
        {
          text: [
            'Every function on this site so far that returned a `&str` had **one** reference parameter, like Day 4’s `level_of(line: &str) -> &str`. For that case, and for methods taking `&self`, the compiler fills the lifetime in itself (“lifetime elision”). You write them only when it asks, and it always asks with this same E0106 error and the fix in its `help:`.',
          ],
          table: [
            ['Signature', 'Needs \'a?', 'Why'],
            ['`fn level_of(line: &str) -> &str`', 'No', 'One input reference: the result borrows from it'],
            ['`fn summary(&self) -> &str`', 'No', 'A method: the result borrows from `self`'],
            ['`fn longer(a: &str, b: &str) -> &str`', 'Yes', 'Two inputs: which one?'],
            ['`fn default_note() -> &str`', 'Return a `String`', 'No input to borrow from (Day 4)'],
          ],
        },
        {
          title: '\'static',
          text: [
            '`\'static` is the one lifetime with a name of its own: it lasts for the whole program. String literals are `&\'static str`, because they are built into the executable. You saw it in `fn label(level: &Level) -> &\'static str` on Day 1 of this week: each label is a literal, so it lives forever.',
          ],
        },
      ],
    },
    {
      title: '5. Tests live next to the code',
      blocks: [
        {
          text: [
            'A test is a function marked `#[test]`. By convention, a file’s tests go in a module called `tests` at the bottom, marked `#[cfg(test)]` so it is only compiled when testing. `use super::*;` brings in everything from the file above it.',
            '`assert_eq!(actual, expected)` fails the test if the two differ. It needs `PartialEq` and `Debug` on what it compares, which `Option`, tuples and `&str` all have.',
          ],
          path: 'src/lib.rs',
          code: PARSE,
          test: true,
          after: [
            '`cargo test` compiles a test build and runs every `#[test]` function, in parallel. The second test is the kind that pays off: a message that itself contains `": "`, which a careless parser would cut in the wrong place.',
            '`split_entry` returns two slices of `line` with no annotation: one input reference, so elision applies, as in section 4.',
          ],
        },
      ],
    },
    {
      title: '6. What a failing test looks like',
      blocks: [
        {
          text: ['A bug in the parser: it uses `split_once` for the level too, so it cuts at the first dot instead of the last. The test that catches it:'],
          path: 'src/lib.rs',
          code: String.raw`pub fn split_entry(line: &str) -> Option<(&str, &str)> {
    if !line.starts_with('[') {
        return None;
    }
    let (head, message) = line.split_once(": ")?;
    let (_, level) = head.split_once('.')?;
    Some((level, message))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handles_a_dotted_environment_name() {
        let line = "[2026-11-30 09:41:03] staging.eu.ERROR: Deadlock found";
        assert_eq!(split_entry(line), Some(("ERROR", "Deadlock found")));
    }
}`,
          test: { exit: 101 },
          after: [
            '`left` is what the code returned, `right` what the test expected. Environment names with a dot are rare, which is exactly why a test should say how they are handled before production finds out.',
          ],
        },
      ],
    },
    {
      title: '7. Testing errors',
      blocks: [
        {
          text: ['For a function that returns a `Result`, test both sides. `assert!(condition)` fails when the condition is false; `is_err()` and `is_ok()` say which variant you got.'],
          path: 'src/lib.rs',
          code: String.raw`pub fn parse_nights(input: &str) -> Result<u32, String> {
    let nights: u32 = input
        .trim()
        .parse()
        .map_err(|_| format!("'{input}' is not a number of nights"))?;
    if nights == 0 || nights > 365 {
        return Err(format!("{nights} nights is outside 1 to 365"));
    }
    Ok(nights)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_valid_number() {
        assert_eq!(parse_nights(" 14 "), Ok(14));
    }

    #[test]
    fn rejects_zero_and_too_many() {
        assert!(parse_nights("0").is_err());
        assert!(parse_nights("366").is_err());
    }

    #[test]
    fn explains_what_was_wrong() {
        assert_eq!(
            parse_nights("a week"),
            Err(String::from("'a week' is not a number of nights"))
        );
    }
}`,
          test: true,
          after: [
            'Comparing the whole `Err` checks the message too. With your own error enum, add `#[derive(Debug, PartialEq)]` to it and compare variants the same way.',
            '`unwrap()` is fine inside tests: if it panics, the test fails with a clear message, which is what you want there.',
          ],
        },
      ],
    },
    {
      title: '8. Running some of them',
      blocks: [
        {
          table: [
            ['Command', 'Runs'],
            ['`cargo test`', 'Every test in the package'],
            ['`cargo test dotted`', 'Tests whose name contains `dotted`'],
            ['`cargo test -- --nocapture`', 'Everything, showing what tests print (hidden by default)'],
          ],
          after: ['Tests in a `tests/` folder next to `src/` are **integration tests**: they use your library from outside, like another crate would. Week 5 uses them for the axum service.'],
        },
      ],
    },
  ],
  php: {
    text: ['The first test in Pest, for comparison:'],
    blocks: [
      {
        path: 'tests/Unit/SplitEntryTest.php',
        lang: 'php',
        code: String.raw`<?php

it('splits an entry', function () {
    $line = '[2026-11-30 09:41:03] production.ERROR: Deadlock found';

    expect(splitEntry($line))->toBe(['ERROR', 'Deadlock found']);
});`,
        after: [
          'PHP needs a framework installed (Pest or PHPUnit) and tests in a separate folder. Rust’s test runner is part of cargo, and unit tests sit in the same file as the code, where they can also test private functions. Lifetimes have no PHP equivalent at all: PHP never has a reference to freed memory, because its garbage collector keeps everything alive as long as something points at it.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 10.3 and 11, Rustlings lifetimes and tests',
    text: [
      'Read [chapter 10.3](https://doc.rust-lang.org/stable/book/ch10-03-lifetime-syntax.html) once for the idea (do not try to master it) and [chapter 11](https://doc.rust-lang.org/stable/book/ch11-00-testing.html) properly.',
      'In Rustlings: `16_lifetimes`, `17_tests`.',
    ],
    blocks: [
      {
        title: 'Exercise: tests for your split logstat',
        text: [
          'In the split logstat from Day 1 of this week, add a `tests` module to the file with `entry_level`. Cover: a normal entry for two different levels, an unknown level, a stack-trace line, `[stacktrace]`, an empty line, and a message containing `": "`. Then break `entry_level` on purpose and watch the right test fail.',
        ],
      },
    ],
  },
  next: 'Tomorrow is a build day: logstat v2, with real command-line flags, a proper error type and tests.',
};
