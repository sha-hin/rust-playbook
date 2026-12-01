// Week 2 · Day 1 · Modules: mod, pub, use, files, lib.rs + main.rs.

const LEVEL = String.raw`pub enum Level {
    Info,
    Warning,
    Error,
}

pub fn parse(name: &str) -> Option<Level> {
    match name {
        "INFO" => Some(Level::Info),
        "WARNING" => Some(Level::Warning),
        "ERROR" => Some(Level::Error),
        _ => None,
    }
}

pub fn label(level: &Level) -> &'static str {
    match level {
        Level::Info => "info",
        Level::Warning => "warning",
        Level::Error => "error",
    }
}`;

const MAIN = String.raw`mod level;

fn main() {
    for name in ["ERROR", "INFO", "EROR"] {
        match level::parse(name) {
            Some(found) => println!("{name}: {}", level::label(&found)),
            None => println!("{name}: unknown"),
        }
    }
}`;

const LIB = String.raw`pub mod level;

/// The level of a Laravel log line, if it is an entry's first line.
pub fn entry_level(line: &str) -> Option<level::Level> {
    let close = line.find("] ")?;
    let rest = &line[close + 2..];
    let dot = rest.find('.')?;
    let colon = rest.find(": ")?;
    level::parse(&rest[dot + 1..colon])
}`;

const BIN = String.raw`use logstat::entry_level;
use logstat::level;

fn main() {
    let line = "[2026-11-30 09:41:03] production.ERROR: Deadlock";

    match entry_level(line) {
        Some(found) => println!("{}", level::label(&found)),
        None => println!("not an entry"),
    }
}`;

export default {
  description: 'Week 2, Day 1 of Rust for PHP developers: modules with mod and pub, splitting code into files, use paths, private fields, and a package with both lib.rs and main.rs, compared with PHP namespaces and PSR-4.',
  practiceTime: '60 min',
  intro: [
    'logstat is one 150-line file. That is fine for a day, and it is how every project starts, but by the end of this week it will have flags, an error type, a report and tests. Today you learn how Rust splits a program into parts.',
    'In PHP, a namespace plus Composer’s PSR-4 autoloader decide where a class lives: put `App\\Log\\Level` in `app/Log/Level.php` and it is found. Rust has no autoloader. You declare the tree of modules yourself, and only what you declare is compiled.',
  ],
  sections: [
    {
      title: '1. mod: a named group of code',
      blocks: [
        {
          text: ['A module is declared with `mod` and a block. Code outside reaches into it with `::`, the way PHP uses `\\` between namespace parts.'],
          path: 'src/main.rs',
          code: String.raw`mod level {
    pub enum Level {
        Info,
        Error,
    }

    pub fn parse(name: &str) -> Option<Level> {
        match name {
            "INFO" => Some(Level::Info),
            "ERROR" => Some(Level::Error),
            _ => None,
        }
    }
}

fn main() {
    match level::parse("ERROR") {
        Some(level::Level::Error) => println!("an error"),
        Some(level::Level::Info) => println!("info"),
        None => println!("unknown"),
    }
}`,
          run: true,
          after: ['`match` can look inside an `Option`: `Some(level::Level::Error)` matches only that variant inside `Some`.'],
        },
      ],
    },
    {
      title: '2. Everything is private until marked pub',
      blocks: [
        {
          text: ['In PHP, a class method is public unless you write `private`. In Rust it is the other way round: an item inside a module can only be used inside that module, unless it is marked `pub`.'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0603',
          code: String.raw`mod level {
    pub enum Level {
        Info,
        Error,
    }

    fn parse(name: &str) -> Option<Level> {
        match name {
            "INFO" => Some(Level::Info),
            "ERROR" => Some(Level::Error),
            _ => None,
        }
    }
}

fn main() {
    match level::parse("ERROR") {
        Some(_) => println!("a level"),
        None => println!("unknown"),
    }
}`,
          after: ['Private by default means a module’s public items are exactly its contract. Anything not marked `pub` you can rename or delete without breaking another file.'],
        },
      ],
    },
    {
      title: '3. One module per file',
      blocks: [
        {
          text: [
            'Move the module’s body into `src/level.rs`, and leave only `mod level;` (with a semicolon) in `main.rs`. The semicolon means “the body is in the file with this name”. Nothing else changes: the code still reaches it as `level::parse`.',
          ],
          path: 'src/level.rs',
          code: LEVEL,
          files: { 'src/main.rs': MAIN },
        },
        {
          path: 'src/main.rs',
          code: MAIN,
          files: { 'src/level.rs': LEVEL },
          run: true,
          after: [
            '`&\'static str` in `label` is a reference to text that lives for the whole program: the string literals built into the binary. Day 5 explains the `\'static`; read it as “a text literal” for now.',
          ],
        },
        {
          title: 'A file that no mod declares is not compiled',
          text: ['This is the trap for a PHP developer. Create `src/level.rs` and use it without `mod level;`, and Rust does not even look at the file:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0433',
          files: { 'src/level.rs': LEVEL },
          code: String.raw`fn main() {
    match level::parse("ERROR") {
        Some(found) => println!("{}", level::label(&found)),
        None => println!("unknown"),
    }
}`,
          after: ['The compiler noticed the file and names the missing line: `mod level;`. In a PHP project the file would simply have been autoloaded; here, until a `mod` line declares it, it is not part of the program.'],
        },
      ],
    },
    {
      title: '4. use: shorter paths',
      blocks: [
        {
          text: [
            '`use` brings a name into scope so you can write it without its path, like PHP’s `use App\\Log\\Level;`. Paths start from one of three places: `crate::` (the root of your own package), a module next to you, or another crate such as `std::`.',
          ],
          path: 'src/main.rs',
          files: { 'src/level.rs': LEVEL },
          code: String.raw`mod level;

use crate::level::{Level, label, parse};

fn describe(found: Option<Level>) -> &'static str {
    match found {
        Some(level) => label(&level),
        None => "unknown",
    }
}

fn main() {
    println!("{}", describe(parse("WARNING")));
    println!("{}", describe(parse("NOTICE")));
}`,
          run: true,
          after: [
            'The braces import several names from one module. The convention: import types (`Level`, `HashMap`) by name, and functions through their module (`level::parse`), so a reader sees where a function comes from. This example imports both ways to show the syntax.',
          ],
        },
      ],
    },
    {
      title: '5. A pub struct can still have private fields',
      blocks: [
        {
          text: ['`pub` on a struct makes the type visible. Each field needs its own `pub`. A private field can only be set and read inside the module, which is how a struct protects its own rules:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0616',
          code: String.raw`mod stats {
    pub struct Counts {
        errors: u64,
    }

    impl Counts {
        pub fn new() -> Counts {
            Counts { errors: 0 }
        }

        pub fn add_error(&mut self) {
            self.errors += 1;
        }
    }
}

fn main() {
    let mut counts = stats::Counts::new();
    counts.add_error();
    println!("{}", counts.errors);
}`,
          after: [
            'The fix is a public method `pub fn errors(&self) -> u64`, a getter. Now nothing outside the module can set `errors` to a wrong number; it can only grow through `add_error`. That is a PHP class with a `private int $errors` and a getter, enforced the same way.',
          ],
        },
      ],
    },
    {
      title: '6. lib.rs and main.rs in one package',
      blocks: [
        {
          text: [
            'A package can hold a **library** (`src/lib.rs`) and a **binary** (`src/main.rs`) at the same time. The library holds the logic; the binary is a thin layer that reads arguments and prints. The binary uses the library by the package’s name, like any other crate.',
            'This is the shape real tools have, and the one logstat takes on Day 6: the logic in the library can be tested directly, and later called from other Rust code, while `main.rs` stays short.',
          ],
          path: 'src/lib.rs',
          crate: 'logstat',
          noTrack: true,
          code: LIB,
          files: { 'src/level.rs': LEVEL, 'src/main.rs': BIN },
        },
        {
          path: 'src/main.rs',
          crate: 'logstat',
          noTrack: true,
          code: BIN,
          files: { 'src/level.rs': LEVEL, 'src/lib.rs': LIB },
          run: true,
          after: [
            'In `main.rs`, the library is called by the package name from `Cargo.toml`, here `logstat` (a `-` in a package name becomes `_`). Inside `lib.rs` itself, its own modules are reached with `crate::`.',
          ],
        },
        {
          title: 'Where files go',
          table: [
            ['You write', 'Rust looks for'],
            ['`mod level;` in `main.rs` or `lib.rs`', '`src/level.rs`'],
            ['`mod line;` inside `src/parse.rs`', '`src/parse/line.rs`'],
            ['`pub mod level;` in `lib.rs`', '`src/level.rs`, and it is visible to `main.rs`'],
          ],
          after: ['You may see `src/parse/mod.rs` in older code: it is the previous style for the same thing. New code uses `src/parse.rs` next to a `src/parse/` folder.'],
        },
      ],
    },
  ],
  php: {
    text: ['Composer’s PSR-4 autoloader maps namespaces to folders, and loads a class the first time it is used:'],
    blocks: [
      {
        path: 'composer.json (part)',
        lang: 'json',
        code: String.raw`{
    "autoload": {
        "psr-4": {
            "App\\": "app/"
        }
    }
}`,
        after: [
          'So in PHP the folder structure is the module structure, found at runtime. In Rust the `mod` lines are the structure, checked at compile time: a file nobody declares is ignored, a missing file is a compile error, and visibility is decided per item with `pub`. There is no equivalent of PHP’s “public by default”.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 7, Rustlings modules, and split logstat',
    text: [
      'Read [chapter 7](https://doc.rust-lang.org/stable/book/ch07-00-managing-growing-projects-with-packages-crates-and-modules.html) of the Book.',
      'In Rustlings: `10_modules`.',
    ],
    blocks: [
      {
        title: 'Exercise: split logstat v1',
        text: [
          'Take your Day 6 logstat and split it: `src/level.rs` for `Level` and `parse_level`, `src/lib.rs` for `entry_level` and `Counts`, and `src/main.rs` for reading the file and printing. Make public only what `main.rs` needs. Run it on the sample log: the output must not change.',
          'Day 6 of this week starts from this layout, so keep the result.',
        ],
      },
    ],
  },
  next: 'Tomorrow: Vec, String and HashMap, the three collections you will use every day.',
};
