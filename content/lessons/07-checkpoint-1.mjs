// Week 1 · Day 7 · Checkpoint: five broken programs, one per idea of the week, plus logstat's exit check.

export default {
  description: 'Week 1 checkpoint for Rust beginners coming from PHP: fix five programs that do not compile (move, borrow, match, Option, mutability), explain each error in one sentence, and pass the logstat exit check.',
  practiceTime: '1–2 h',
  intro: [
    'Five programs that do not compile, one for each idea of this week. For each: read the error, say in one sentence what Rust is protecting you from, then fix it **without** `.clone()` and without `.unwrap()`. Write your sentence down before you open the answer.',
    'If any of them takes you more than 15 minutes, re-read that day’s lesson before you start Week 2. Everything next week assumes these five.',
  ],
  sections: [
    {
      title: '1. A booking passed to a function',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0382',
          code: String.raw`struct Booking {
    guest: String,
    nights: u32,
}

fn print_booking(booking: Booking) {
    println!("{}: {} nights", booking.guest, booking.nights);
}

fn main() {
    let booking = Booking {
        guest: String::from("Lina"),
        nights: 3,
    };

    print_booking(booking);
    println!("Send the invoice to {}", booking.guest);
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** `print_booking` took ownership of the booking and freed it when it returned, so `main` was using a value that no longer existed.',
            '**The fix:** the function only reads the booking, so it borrows it (Day 4).',
          ],
          path: 'src/main.rs',
          code: String.raw`struct Booking {
    guest: String,
    nights: u32,
}

fn print_booking(booking: &Booking) {
    println!("{}: {} nights", booking.guest, booking.nights);
}

fn main() {
    let booking = Booking {
        guest: String::from("Lina"),
        nights: 3,
    };

    print_booking(&booking);
    println!("Send the invoice to {}", booking.guest);
}`,
          run: true,
        },
      ],
    },
    {
      title: '2. Changing a name someone is still reading',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0502',
          code: String.raw`fn add_title(name: &mut String) {
    name.insert_str(0, "Ms ");
}

fn main() {
    let mut guest = String::from("Lina");

    let greeting = &guest;
    add_title(&mut guest);

    println!("Hello, {greeting}");
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** `greeting` was still going to read `guest` while `add_title` changed it, and Rust never lets a value be changed while a reader exists.',
            '**The fix:** decide what you meant. To greet with the title, change first and read after. The borrow then starts after the change.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn add_title(name: &mut String) {
    name.insert_str(0, "Ms ");
}

fn main() {
    let mut guest = String::from("Lina");

    add_title(&mut guest);
    let greeting = &guest;

    println!("Hello, {greeting}");
}`,
          run: true,
        },
      ],
    },
    {
      title: '3. A status nobody handled',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0004',
          code: String.raw`enum Status {
    Pending,
    Confirmed,
    Cancelled,
    CheckedOut,
}

fn can_review(status: &Status) -> bool {
    match status {
        Status::Pending => false,
        Status::Confirmed => false,
        Status::Cancelled => false,
    }
}

fn main() {
    let statuses = [
        Status::Pending,
        Status::Confirmed,
        Status::Cancelled,
        Status::CheckedOut,
    ];
    for status in &statuses {
        println!("{}", can_review(status));
    }
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** a booking can be checked out, and the function never said what happens then, so Rust refuses to guess.',
            '**The fix:** handle the missing case. Grouping the `false` cases with `|` keeps the one that matters visible. A `_ => false` would also compile, and would silently answer `false` for any status added later: exactly the bug `match` protects you from.',
          ],
          path: 'src/main.rs',
          code: String.raw`enum Status {
    Pending,
    Confirmed,
    Cancelled,
    CheckedOut,
}

fn can_review(status: &Status) -> bool {
    match status {
        Status::Pending | Status::Confirmed | Status::Cancelled => false,
        Status::CheckedOut => true,
    }
}

fn main() {
    let statuses = [
        Status::Pending,
        Status::Confirmed,
        Status::Cancelled,
        Status::CheckedOut,
    ];
    for status in &statuses {
        println!("{}", can_review(status));
    }
}`,
          run: true,
        },
      ],
    },
    {
      title: '4. A position that may not exist',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0308',
          code: String.raw`fn message_of(line: &str) -> &str {
    let colon: usize = line.find(": ");
    &line[colon + 2..]
}

fn main() {
    println!(
        "{}",
        message_of("[2026-11-30 09:41:03] production.ERROR: Deadlock")
    );
    println!("{}", message_of("#0 {main}"));
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** `find` returns `None` when the text is not there, as on the stack-trace line, and the code treated a maybe-position as a real one.',
            '**The fix:** the function must be able to say “no message”, so it returns `Option<&str>`, and `?` passes the `None` on (Day 5).',
          ],
          path: 'src/main.rs',
          code: String.raw`fn message_of(line: &str) -> Option<&str> {
    let colon = line.find(": ")?;
    Some(&line[colon + 2..])
}

fn main() {
    let lines = [
        "[2026-11-30 09:41:03] production.ERROR: Deadlock",
        "#0 {main}",
    ];
    for line in lines {
        match message_of(line) {
            Some(message) => println!("message: {message}"),
            None => println!("no message: {line}"),
        }
    }
}`,
          run: true,
        },
      ],
    },
    {
      title: '5. Adding a night through a reference',
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0594',
          code: String.raw`struct Booking {
    guest: String,
    nights: u32,
}

fn extend(booking: &Booking) {
    booking.nights += 1;
}

fn main() {
    let booking = Booking {
        guest: String::from("Omar"),
        nights: 2,
    };

    extend(&booking);
    println!("{} now stays {} nights", booking.guest, booking.nights);
}`,
        },
        {
          solution: true,
          text: [
            '**One sentence:** a `&` reference only allows reading, and changing the booking must be visible at every step: the variable, the call and the parameter.',
            '**The fix:** three changes, all of them needed: `let mut booking`, `extend(&mut booking)`, and `booking: &mut Booking` (Day 4). The compiler only pointed at the last one; fix it and it points at the next.',
          ],
          path: 'src/main.rs',
          code: String.raw`struct Booking {
    guest: String,
    nights: u32,
}

fn extend(booking: &mut Booking) {
    booking.nights += 1;
}

fn main() {
    let mut booking = Booking {
        guest: String::from("Omar"),
        nights: 2,
    };

    extend(&mut booking);
    println!("{} now stays {} nights", booking.guest, booking.nights);
}`,
          run: true,
        },
      ],
    },
    {
      title: 'The logstat exit check',
      blocks: [
        {
          text: ['Your logstat from Day 6 passes when every line here is true:'],
          table: [
            ['Check', 'How to verify'],
            ['Counts a real Laravel log correctly', 'Pick one level and compare with `grep -c "production.ERROR:" laravel.log` (adjust the environment name). The numbers must match.'],
            ['Stack-trace lines are never counted as entries', 'The “other lines” number is not zero on a log with exceptions.'],
            ['No path: usage message, exit code 2', '`cargo run; echo $?`'],
            ['Missing file: clear message, exit code 1', '`cargo run -- nope.log; echo $?`'],
            ['No `.clone()` added to silence the compiler', 'Search the file. Each one left needs a reason you can say.'],
            ['No `.unwrap()`', 'Search the file.'],
            ['`cargo clippy` and `cargo fmt --check` are silent', 'Run both.'],
            ['On GitHub, with a README', 'One paragraph and one usage line is enough.'],
          ],
        },
      ],
    },
  ],
  php: {
    title: 'What PHP would have done',
    text: ['The same five mistakes in PHP compile, run, and fail later, or never fail at all:'],
    blocks: [
      {
        table: [
          ['Mistake', 'PHP', 'Rust'],
          ['1. Using a value after giving it away', 'No such idea: objects are shared, so it “works”', 'Compile error E0382'],
          ['2. Changing a value someone is reading', 'Works, and the reader silently sees the new value', 'Compile error E0502'],
          ['3. A forgotten case', '`UnhandledMatchError` when the case first happens in production', 'Compile error E0004'],
          ['4. Using a maybe-value as a value', '`strpos()` returns `false`, used as `0`: wrong substring, no error', 'Compile error E0308'],
          ['5. Changing through a read-only handle', 'No read-only handles: any function can change an object you pass it', 'Compile error E0594'],
        ],
      },
    ],
  },
  next: 'Week 2 starts by splitting logstat into modules, then gives it real flags, a proper error type and tests.',
};
