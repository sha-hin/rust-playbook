// Week 1 · Day 5 · Structs, impl, enums, match, Option, if let, let-else.

export default {
  description: 'Day 5 of Rust for PHP developers: structs and impl blocks, derive(Debug), enums with and without data, exhaustive match, Option instead of null, if let and let-else, compared with PHP 8 classes and enums.',
  practiceTime: '60–90 min',
  intro: [
    'Today you make your own types, and all of them are about tomorrow’s tool: a log line, its level, and what to do when a line is not a log line at all.',
    'Six ideas, in order: a struct, methods on it, an enum, `match`, an enum that carries data, and `Option`, Rust’s replacement for `null`. The last one is the most important.',
  ],
  sections: [
    {
      title: '1. A struct groups named fields',
      blocks: [
        {
          text: ['A `struct` is a type with named fields, each with its own type. Think of a PHP class with only typed public properties and no methods yet.'],
          path: 'src/main.rs',
          code: String.raw`struct LogEntry {
    timestamp: String,
    level: String,
    message: String,
}

fn main() {
    let entry = LogEntry {
        timestamp: String::from("2026-11-30 14:02:11"),
        level: String::from("ERROR"),
        message: String::from("Payment failed"),
    };

    println!("{} [{}] {}", entry.timestamp, entry.level, entry.message);
}`,
          run: true,
          after: ['There is no `new` keyword. You build a struct by naming every field; leave one out and it does not compile.'],
        },
        {
          title: 'Printing a whole struct needs Debug',
          text: ['`{:?}` prints a value for debugging, like `var_dump`. A struct does not support it until you ask:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0277',
          code: String.raw`struct LogEntry {
    level: String,
    message: String,
}

fn main() {
    let entry = LogEntry {
        level: String::from("ERROR"),
        message: String::from("Payment failed"),
    };
    println!("{entry:?}");
}`,
          after: ['The `help:` gives the fix: put `#[derive(Debug)]` above the struct. `derive` asks the compiler to write the code for you. You will derive more things in Week 2.'],
        },
        {
          path: 'src/main.rs',
          code: String.raw`#[derive(Debug)]
struct LogEntry {
    level: String,
    message: String,
}

fn main() {
    let entry = LogEntry {
        level: String::from("ERROR"),
        message: String::from("Payment failed"),
    };
    println!("{entry:?}");
    println!("{entry:#?}"); // pretty: one field per line
}`,
          run: true,
          allowWarnings: true,
          after: [
            'It builds and runs, with a **warning** first. Rust warns about code that is never used, and printing with `{:?}` does not count as reading a field. Warnings never stop the build, but in this course they are treated like errors: code you ship has none. Here it goes away as soon as the program reads `entry.level` somewhere.',
          ],
        },
      ],
    },
    {
      title: '2. impl: functions and methods for a type',
      blocks: [
        {
          text: [
            'Functions for a type go in an `impl` block. A function without `self` is called with `::`, like a PHP static method; by convention, `new` is the constructor. A function with `&self` is a **method**, called with a dot, and it borrows the value it is called on.',
          ],
          path: 'src/main.rs',
          code: String.raw`struct LogEntry {
    level: String,
    message: String,
}

impl LogEntry {
    fn new(level: &str, message: &str) -> LogEntry {
        LogEntry {
            level: level.to_string(),
            message: message.to_string(),
        }
    }

    fn is_error(&self) -> bool {
        self.level == "ERROR"
    }

    fn shout(&mut self) {
        self.message = self.message.to_uppercase();
    }
}

fn main() {
    let mut entry = LogEntry::new("ERROR", "Payment failed");
    entry.shout();

    println!("{} (error: {})", entry.message, entry.is_error());
}`,
          run: true,
          after: [
            '`&self` reads, `&mut self` changes, exactly the borrowing rules from Day 4. `.to_string()` turns a `&str` into an owned `String` (it copies the text).',
            'Inside `impl LogEntry`, you can write `Self` instead of `LogEntry`. You will see `fn new(…) -> Self` everywhere in real code.',
          ],
        },
      ],
    },
    {
      title: '3. An enum is one of a fixed set',
      blocks: [
        {
          text: [
            'Storing the level as a `String` lets anything in: `"EROR"`, `"error"`, `""`. An `enum` lists the only values a type can have. Laravel’s log levels come from Monolog, and there are eight:',
          ],
          path: 'src/main.rs',
          code: String.raw`#[derive(Debug)]
#[allow(dead_code)] // this example only creates one of the levels; without this line, Rust warns about the other seven
enum Level {
    Debug,
    Info,
    Notice,
    Warning,
    Error,
    Critical,
    Alert,
    Emergency,
}

fn main() {
    let level = Level::Error;
    println!("{level:?}");
}`,
          run: true,
          after: ['`#[allow(dead_code)]` switches off the “never used” warning for that one enum. Small examples on this site use it when they define more than they use; real code rarely needs it.'],
        },
      ],
    },
    {
      title: '4. match: every case, checked',
      blocks: [
        {
          text: ['`match` compares a value against patterns, top to bottom, and runs the first that fits. Like `if`, it is an expression, so it produces a value. `|` means “or”.'],
          path: 'src/main.rs',
          code: String.raw`#[allow(dead_code)]
enum Level {
    Debug,
    Info,
    Notice,
    Warning,
    Error,
    Critical,
    Alert,
    Emergency,
}

fn needs_attention(level: &Level) -> bool {
    match level {
        Level::Debug | Level::Info | Level::Notice => false,
        Level::Warning | Level::Error | Level::Critical | Level::Alert | Level::Emergency => true,
    }
}

fn main() {
    println!("{}", needs_attention(&Level::Info));
    println!("{}", needs_attention(&Level::Critical));
}`,
          run: true,
        },
        {
          title: 'Forget a case and it does not compile',
          text: ['This is the reason to use `match`. Leave out a level, and the compiler lists exactly which ones are missing:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0004',
          code: String.raw`enum Level {
    Debug,
    Info,
    Notice,
    Warning,
    Error,
    Critical,
    Alert,
    Emergency,
}

fn needs_attention(level: &Level) -> bool {
    match level {
        Level::Debug | Level::Info | Level::Notice => false,
        Level::Warning | Level::Error => true,
    }
}

fn main() {
    println!("{}", needs_attention(&Level::Alert));
}`,
          after: [
            'Months later, someone adds a ninth level to the enum: every `match` that forgot about it stops compiling, and the compiler lists each one. In PHP the same mistake is found by a user, at runtime.',
            '`_ => …` matches anything that is left, like `default`. Use it sparingly: it switches this protection off for every case it swallows.',
          ],
        },
      ],
    },
    {
      title: '5. An enum variant can carry data',
      blocks: [
        {
          text: ['Each variant can hold its own fields. `match` takes them out by name. This has no direct PHP equivalent, and Rust code uses it everywhere:'],
          path: 'src/main.rs',
          code: String.raw`enum Line {
    Entry { level: String, message: String },
    StackTrace(String),
    Blank,
}

fn describe(line: &Line) -> String {
    match line {
        Line::Entry { level, message } => format!("{level}: {message}"),
        Line::StackTrace(text) => format!("  (trace) {text}"),
        Line::Blank => String::from("(blank)"),
    }
}

fn main() {
    let lines = [
        Line::Entry {
            level: String::from("ERROR"),
            message: String::from("Payment failed"),
        },
        Line::StackTrace(String::from("#0 app/Services/Stripe.php(41)")),
        Line::Blank,
    ];

    for line in &lines {
        println!("{}", describe(line));
    }
}`,
          run: true,
          after: ['`format!` works like `println!` but returns the text as a `String` instead of printing it. `for line in &lines` loops over the array by reference, so the array is not moved into the loop.'],
        },
      ],
    },
    {
      title: '6. Option: a value or nothing, never null',
      blocks: [
        {
          title: 'Option is an enum',
          text: [
            'Rust has no `null`. When a value may be missing, its type says so: `Option<Level>` is either `Some(level)` or `None`. It is a plain enum from the standard library, always available:',
          ],
          path: 'what the standard library defines',
          fragment: true,
          code: String.raw`enum Option<T> {
    Some(T),
    None,
}`,
          after: ['`<T>` means “any type”: `Option<Level>`, `Option<u64>`, `Option<String>`. Week 2 covers how that works; today, read it as “an optional Level”.'],
        },
        {
          title: 'Parsing returns an Option',
          text: ['Text from a log file might not be a level at all. So the parser returns `Option<Level>`, and matching on a `&str` handles each known name:'],
          path: 'src/main.rs',
          code: String.raw`#[derive(Debug)]
enum Level {
    Debug,
    Info,
    Notice,
    Warning,
    Error,
    Critical,
    Alert,
    Emergency,
}

fn parse_level(name: &str) -> Option<Level> {
    match name {
        "DEBUG" => Some(Level::Debug),
        "INFO" => Some(Level::Info),
        "NOTICE" => Some(Level::Notice),
        "WARNING" => Some(Level::Warning),
        "ERROR" => Some(Level::Error),
        "CRITICAL" => Some(Level::Critical),
        "ALERT" => Some(Level::Alert),
        "EMERGENCY" => Some(Level::Emergency),
        _ => None,
    }
}

fn main() {
    println!("{:?}", parse_level("ERROR"));
    println!("{:?}", parse_level("EROR"));
}`,
          run: true,
          after: ['Here `_ => None` is right: there are endless strings that are not levels.'],
        },
        {
          title: 'You cannot use an Option as if it were the value',
          text: ['In PHP, a function that returns `?Level` hands you `null`, and the crash comes later, wherever you use it. Rust does not let you skip the check:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0308',
          code: String.raw`enum Level {
    Info,
    Error,
}

fn parse_level(name: &str) -> Option<Level> {
    match name {
        "INFO" => Some(Level::Info),
        "ERROR" => Some(Level::Error),
        _ => None,
    }
}

fn main() {
    let level: Level = parse_level("ERROR");
}`,
        },
        {
          title: 'Three ways to handle it',
          text: [
            '`match` handles both cases. `if let` is shorter when you only care about `Some`. And `let … else` takes the value out, or leaves the function when it is missing: the cleanest shape for “stop here if this is not what I expected”.',
          ],
          path: 'src/main.rs',
          code: String.raw`#[derive(Debug)]
enum Level {
    Info,
    Error,
}

fn parse_level(name: &str) -> Option<Level> {
    match name {
        "INFO" => Some(Level::Info),
        "ERROR" => Some(Level::Error),
        _ => None,
    }
}

fn report(name: &str) {
    let Some(level) = parse_level(name) else {
        println!("{name}: not a level, skipped");
        return;
    };
    println!("{name}: {level:?}");
}

fn main() {
    match parse_level("INFO") {
        Some(level) => println!("match: {level:?}"),
        None => println!("match: not a level"),
    }

    if let Some(level) = parse_level("ERROR") {
        println!("if let: {level:?}");
    }

    report("ERROR");
    report("EROR");
}`,
          run: true,
          after: [
            'The `else` block of `let … else` must leave: `return`, `break`, `continue`, or end the program. Tomorrow’s tool uses it on every line of the log.',
            'Yesterday’s exercise used `.unwrap()`: it takes the value out of `Some`, and **panics** on `None`. That is acceptable in a quick experiment and in tests, never in a tool you ship.',
          ],
        },
      ],
    },
  ],
  php: {
    text: ['PHP 8.1 enums and `match` are close relatives. The differences are where Rust checks earlier.'],
    blocks: [
      {
        path: 'Level.php',
        lang: 'php',
        code: String.raw`<?php

enum Level: string
{
    case Error = 'ERROR';
    case Info = 'INFO';
}

$level = Level::tryFrom('EROR');    // ?Level: null, and nothing makes you check

$attention = match ($level) {
    Level::Error => true,
    // Level::Info forgotten: UnhandledMatchError, at runtime, on the first INFO line
};`,
        after: [
          '`tryFrom` returning `?Level` is Rust’s `Option<Level>` without the enforcement. A missing `match` arm in PHP throws when that case finally happens; in Rust the program does not build. And PHP enum cases cannot carry their own fields, which is what section 5 used.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 5–6, Rustlings structs, enums, options',
    text: [
      'Read [chapter 5](https://doc.rust-lang.org/stable/book/ch05-00-structs.html) and [chapter 6](https://doc.rust-lang.org/stable/book/ch06-00-enums.html) of the Book.',
      'In Rustlings: `07_structs`, `08_enums`, and `12_options` 1 and 2.',
    ],
    blocks: [
      {
        title: 'Exercise: a parsed line',
        text: [
          'Write `fn parse_line(line: &str) -> Option<Entry>` where `Entry` is a struct with `level: Level` and `message: String`. A line is `[YYYY-MM-DD HH:MM:SS] env.LEVEL: message`. Return `None` when the line does not start with `[`, or when the level is unknown. Use `let … else`, and `.find()`, which returns an `Option<usize>` itself.',
          'Test it on a good line, a stack-trace line (`#0 app/Services/Stripe.php(41)`) and a line with an unknown level.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        code: String.raw`#[derive(Debug)]
enum Level {
    Info,
    Warning,
    Error,
}

struct Entry {
    level: Level,
    message: String,
}

fn parse_level(name: &str) -> Option<Level> {
    match name {
        "INFO" => Some(Level::Info),
        "WARNING" => Some(Level::Warning),
        "ERROR" => Some(Level::Error),
        _ => None,
    }
}

fn parse_line(line: &str) -> Option<Entry> {
    if !line.starts_with('[') {
        return None;
    }
    let Some(close) = line.find("] ") else {
        return None;
    };
    let rest = &line[close + 2..]; // "production.ERROR: Payment failed"
    let Some(dot) = rest.find('.') else {
        return None;
    };
    let Some(colon) = rest.find(": ") else {
        return None;
    };
    let Some(level) = parse_level(&rest[dot + 1..colon]) else {
        return None;
    };
    Some(Entry {
        level,
        message: rest[colon + 2..].to_string(),
    })
}

fn main() {
    let lines = [
        "[2026-11-30 14:02:11] production.ERROR: Payment failed",
        "#0 app/Services/Stripe.php(41)",
        "[2026-11-30 14:02:11] production.SHOUTING: hello",
    ];

    for line in lines {
        match parse_line(line) {
            Some(entry) => println!("{:?}: {}", entry.level, entry.message),
            None => println!("skipped: {line}"),
        }
    }
}`,
        run: true,
        clippy: true,
        after: [
          '`Entry { level, message: … }`: when a variable has the same name as the field, you write it once.',
          'It works. Now run clippy on it. It has the same suggestion for each `let … else` that only returns `None` (the `--message-format=short` flag prints one line per warning):',
        ],
      },
      {
        title: 'The ? operator, on an Option',
        rule: 'Inside a function that returns an Option, `value?` means: if it is None, return None right now; otherwise, take what is inside.',
        text: ['Each four-line `let … else` becomes one line. The behaviour is exactly the same, and this is how real Rust code reads. In Week 2 you will use the same `?` on `Result`, where it passes the error up instead of `None`.'],
        path: 'src/main.rs',
        code: String.raw`#[derive(Debug)]
enum Level {
    Info,
    Warning,
    Error,
}

struct Entry {
    level: Level,
    message: String,
}

fn parse_level(name: &str) -> Option<Level> {
    match name {
        "INFO" => Some(Level::Info),
        "WARNING" => Some(Level::Warning),
        "ERROR" => Some(Level::Error),
        _ => None,
    }
}

fn parse_line(line: &str) -> Option<Entry> {
    if !line.starts_with('[') {
        return None;
    }
    let close = line.find("] ")?;
    let rest = &line[close + 2..]; // "production.ERROR: Payment failed"
    let dot = rest.find('.')?;
    let colon = rest.find(": ")?;
    let level = parse_level(&rest[dot + 1..colon])?;
    Some(Entry {
        level,
        message: rest[colon + 2..].to_string(),
    })
}

fn main() {
    let lines = [
        "[2026-11-30 14:02:11] production.ERROR: Payment failed",
        "#0 app/Services/Stripe.php(41)",
        "[2026-11-30 14:02:11] production.SHOUTING: hello",
    ];

    for line in lines {
        match parse_line(line) {
            Some(entry) => println!("{:?}: {}", entry.level, entry.message),
            None => println!("skipped: {line}"),
        }
    }
}`,
        run: true,
        after: ['Use `let … else` when the `else` does something more than return `None`, like printing a message or exiting, as in tomorrow’s `main`. Use `?` when it would only pass the `None` on.'],
      },
    ],
  },
  next: 'Tomorrow you build logstat v1: a real command-line tool that reads a laravel.log and counts its entries by level.',
};
