// Week 1 · Day 4 · Borrowing: & and &mut, the one-writer rule, &str slices.

export default {
  description: 'Day 4 of Rust for PHP developers: references and borrowing, &mut, the rule of many readers or one writer, why dangling references cannot happen, and &str string slices, with real compiler errors.',
  practiceTime: '60–90 min',
  intro: [
    'Yesterday, every function call took ownership of the String you passed. Today you lend it instead. A **reference** lets a function use a value while the caller keeps owning it. Making a reference is called **borrowing**.',
    'There are only two kinds of reference, and one rule about mixing them. Learn the rule today and most of the “fighting the borrow checker” stories you have heard will make sense.',
  ],
  sections: [
    {
      title: '1. & lends a value',
      blocks: [
        {
          text: ['`&guest` makes a reference to `guest`. The parameter type `&String` says “I borrow a String, I do not own it”. When the function ends, nothing is freed, because it never owned anything.'],
          path: 'src/main.rs',
          code: String.raw`fn welcome(name: &String) {
    println!("Welcome, {name}!");
}

fn main() {
    let guest = String::from("Omar");

    welcome(&guest);
    welcome(&guest);
    println!("Checked in: {guest}");
}`,
          run: true,
          after: ['This is the fix you would ship for yesterday’s exercise. In section 6 it gets one small improvement.'],
        },
      ],
    },
    {
      title: '2. A plain reference is read-only',
      blocks: [
        {
          text: ['Like variables, references are immutable by default. A function that borrows with `&` cannot change the value:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0596',
          code: String.raw`fn add_title(name: &String) {
    name.insert_str(0, "Mr ");
}

fn main() {
    let guest = String::from("Omar");
    add_title(&guest);
    println!("{guest}");
}`,
        },
      ],
    },
    {
      title: '3. &mut lends it for changing',
      blocks: [
        {
          text: ['To let a function change a borrowed value, three things must say so: the variable is `mut`, the call passes `&mut`, and the parameter type is `&mut String`. Mutation is never hidden.'],
          path: 'src/main.rs',
          code: String.raw`fn add_title(name: &mut String) {
    name.insert_str(0, "Mr ");
}

fn main() {
    let mut guest = String::from("Omar");
    add_title(&mut guest);
    println!("{guest}");
}`,
          run: true,
        },
      ],
    },
    {
      title: '4. The rule: many readers, or one writer',
      blocks: [
        {
          rule: 'At any moment, a value can have either any number of & references, or exactly one &mut reference. Never both.',
          text: [
            'Why: if one part of the code could change a value while another part is reading it, the reader could see half a change, or point at memory that the change just moved. The rule makes that impossible to write.',
          ],
        },
        {
          title: 'Two writers at once',
          path: 'src/main.rs',
          broken: true,
          expect: 'E0499',
          code: String.raw`fn main() {
    let mut note = String::from("Late check-in");

    let first = &mut note;
    let second = &mut note;

    first.push_str(" after 22:00");
    second.push_str(", key in the lockbox");
}`,
        },
        {
          title: 'A writer while someone is reading',
          text: ['`summary` reads `note`, and is still used on the last line. In between, the code tries to change `note`:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0502',
          code: String.raw`fn main() {
    let mut note = String::from("Late check-in");

    let summary = &note;
    note.push_str(" after 22:00");

    println!("{summary}");
}`,
        },
        {
          title: 'A borrow ends at its last use',
          text: ['Move the `println!` up, and it compiles. A reference only counts as alive until the last line that uses it, not until the end of the braces:'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let mut note = String::from("Late check-in");

    let summary = &note;
    println!("{summary}"); // last use of summary: the borrow ends here

    note.push_str(" after 22:00"); // so changing note is fine now
    println!("{note}");
}`,
          run: true,
          after: [
            'When you get E0499 or E0502, the fix is usually to reorder: finish reading before you start writing.',
          ],
        },
      ],
    },
    {
      title: '5. A reference can never outlive its value',
      blocks: [
        {
          text: ['A function cannot return a reference to something it created, because that something is freed when the function ends. In C this compiles and crashes later. Rust refuses:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0106',
          code: String.raw`fn default_note() -> &String {
    let note = String::from("No special requests");
    &note
}

fn main() {
    println!("{}", default_note());
}`,
          after: [
            'The message talks about “lifetimes”, which you will learn to read in Week 2. The fix needs none of that: return the `String` itself and move ownership to the caller, as yesterday.',
          ],
        },
        {
          path: 'src/main.rs',
          code: String.raw`fn default_note() -> String {
    String::from("No special requests")
}

fn main() {
    println!("{}", default_note());
}`,
          run: true,
        },
      ],
    },
    {
      title: '6. &str: a view into text',
      blocks: [
        {
          title: 'A slice is a reference to part of a value',
          text: [
            '`&line[1..20]` borrows bytes 1 to 19 of the String, without copying them. Its type is `&str`, a **string slice**: a pointer and a length.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let line = String::from("[2026-11-30 14:02:11] production.ERROR: Payment failed");

    let timestamp: &str = &line[1..20];
    println!("{timestamp}");
}`,
          run: true,
        },
        {
          title: 'Text in quotes is already a &str',
          text: [
            'A string literal like `"Payment failed"` is a `&str` that points into the program itself. That is why functions that only **read** text should take `&str`, not `&String`: they then accept both a literal and a borrowed String.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn is_error(line: &str) -> bool {
    line.contains(".ERROR:")
}

fn main() {
    let from_file = String::from("[2026-11-30 14:02:11] production.ERROR: Payment failed");

    println!("{}", is_error(&from_file)); // a borrowed String
    println!("{}", is_error("[2026-11-30 14:05:40] production.INFO: Ok")); // a literal
}`,
          run: true,
          after: [
            '`&from_file` is a `&String`, and Rust turns it into a `&str` automatically when the parameter asks for one. So the rule for this course: **parameters that read text are `&str`**. Section 1’s `welcome` should take `name: &str`.',
          ],
        },
        {
          title: 'Slices count bytes, not letters',
          text: [
            'The numbers in `[1..20]` are **byte** positions. Text is stored as UTF-8, where `é`, `ø` or any Arabic letter takes two or more bytes. Cut in the middle of one and the program stops:',
          ],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let city = String::from("Ærøskøbing");

    let first_letter = &city[0..1];
    println!("{first_letter}");
}`,
          run: { exit: 101 },
          after: [
            'This compiles, then **panics**: the program stops with a message and exit code 101. `Æ` takes two bytes, so `0..1` cuts it in half. Slicing by fixed positions is fine for known ASCII formats like the log timestamp above; for human text, use methods that work in characters, like `.chars()`, which you will meet with iterators in Week 3.',
          ],
        },
      ],
    },
    {
      title: '7. Slices of arrays',
      blocks: [
        {
          text: ['The same idea works for arrays: `&[u64]` is a view of some `u64`s, of any length. A function that takes `&[u64]` accepts a whole array or any part of one.'],
          path: 'src/main.rs',
          code: String.raw`fn total(prices: &[u64]) -> u64 {
    let mut sum = 0;
    for price in prices {
        sum += price;
    }
    sum
}

fn main() {
    let week: [u64; 7] = [15_010, 15_010, 15_010, 15_010, 18_000, 18_000, 15_010];

    println!("whole week: {}", total(&week));
    println!("weekend:    {}", total(&week[4..6]));
}`,
          run: true,
        },
      ],
    },
  ],
  php: {
    text: ['PHP has references too, with `&`. They look alike and are very different:'],
    blocks: [
      {
        path: 'references.php',
        lang: 'php',
        code: String.raw`<?php

function addTitle(string &$name): void
{
    $name = 'Mr ' . $name;
}

$guest = 'Omar';
$alias = &$guest;     // a second name for the same variable
addTitle($guest);     // changes it through the reference
$alias .= '!';        // and so can $alias, at the same time

echo $guest;          // Mr Omar!`,
        after: [
          'In PHP, any number of references can change the same variable at once. Rust allows one `&mut` at a time, and no readers while it exists. And in PHP, passing a plain object to a function always lets the function change it; in Rust, the signature tells you: `&` reads, `&mut` changes, a plain type takes ownership.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 4.2–4.3, Rustlings move_semantics 4–5 and vecs',
    text: [
      'Read [chapter 4.2](https://rust-book.cs.brown.edu/ch04-02-references-and-borrowing.html) and [4.3](https://rust-book.cs.brown.edu/ch04-04-slices.html) in the Brown edition.',
      'In Rustlings: `06_move_semantics` 4 and 5, then `05_vecs` 1 and 2.',
    ],
    blocks: [
      {
        title: 'Exercise: the log level',
        text: [
          'A Laravel log line looks like `[2026-11-30 14:02:11] production.ERROR: Payment failed`. Write `fn level_of(line: &str) -> &str` that returns the part between the first `.` after the timestamp and the following `:`, here `"ERROR"`. Every line in this exercise is well formed; Day 5 handles bad ones.',
          'Two methods help: `line.find(".")` gives `Some(position)` of the first match, and `.unwrap()` takes the number out (Day 5 explains `Some` and why `unwrap` is not for real code). Start from byte 22, right after the timestamp and its space.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        code: String.raw`fn level_of(line: &str) -> &str {
    let rest = &line[22..]; // after "[2026-11-30 14:02:11] "
    let dot = rest.find('.').unwrap(); // the dot after "production"
    let colon = rest.find(':').unwrap(); // the colon after the level
    &rest[dot + 1..colon]
}

fn main() {
    println!(
        "{}",
        level_of("[2026-11-30 14:02:11] production.ERROR: Payment failed")
    );
    println!(
        "{}",
        level_of("[2026-11-30 14:05:40] local.INFO: Queue started")
    );
}`,
        run: true,
        after: ['The returned `&str` borrows from `line`: no text was copied. Notice that the compiler did not ask you for anything special to return a slice of a parameter. Week 2 explains why.'],
      },
    ],
  },
  next: 'Tomorrow: your own types. A struct for a log line, an enum for its level, and match.',
};
