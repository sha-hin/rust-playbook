// Week 3 · Day 1 · Closures: syntax, capture, passing them, FnMut, move, FnOnce.

export default {
  description: 'Week 3, Day 1 of Rust for PHP developers: closures, what they capture, passing them to functions with impl Fn, FnMut for closures that change state, move closures and returning them, and FnOnce, compared with PHP closures and arrow functions.',
  practiceTime: '45–60 min',
  intro: [
    'You have already used closures without their own lesson: `|a, b| b.1.cmp(&a.1)` in `sort_by`, `|source| LogError::Open { … }` in `map_err`. Today they get the slow treatment, because this whole week is built on them: iterators take closures, serde does not, and rayon runs your closures on every core.',
    'A closure is a function without a name, written inline, that can use variables from the place it was written. PHP has the same idea twice: `function () use ($x) { … }` and `fn () => …`.',
  ],
  sections: [
    {
      title: '1. A closure is a function you can store',
      blocks: [
        {
          text: ['Parameters go between pipes, then the body. For a one-line body, no braces are needed. The types can be written, or left for the compiler to infer from how the closure is used.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let is_long_stay = |nights: u32| nights >= 7;
    let nightly_total = |nights: u32, cents: u64| -> u64 { u64::from(nights) * cents };

    println!("{}", is_long_stay(3));
    println!("{}", is_long_stay(9));
    println!("{}", nightly_total(3, 15_010));
}`,
          run: true,
          after: ['Called exactly like a function. The difference from `fn` is not the syntax; it is the next section.'],
        },
      ],
    },
    {
      title: '2. A closure can use the variables around it',
      blocks: [
        {
          text: ['A `fn` cannot see the local variables of the function it is written in. A closure can, and **captures** them: here, `minimum` is read inside the closure without being passed in.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let minimum: u32 = 3; // could come from the property's settings

    let allowed = |nights: u32| nights >= minimum;

    for nights in [1, 3, 7] {
        println!("{nights} nights allowed: {}", allowed(nights));
    }
}`,
          run: true,
          after: [
            'By default a closure captures the least it needs: here only a **borrow** of `minimum`, because it only reads it. All the Day 4 rules apply to that borrow: while the closure exists and may still be called, nobody can change `minimum`.',
          ],
        },
      ],
    },
    {
      title: '3. Passing a closure to a function',
      blocks: [
        {
          text: [
            'A function that accepts a closure names the shape it expects with a trait: `impl Fn(u32) -> bool` means “something I can call with a `u32` that gives back a `bool`”. It is Week 2’s `impl Trait`; `Fn` is a trait the compiler implements for every closure that fits.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn count_where(stays: &[u32], keep: impl Fn(u32) -> bool) -> usize {
    let mut count = 0;
    for &nights in stays {
        if keep(nights) {
            count += 1;
        }
    }
    count
}

fn main() {
    let stays: Vec<u32> = vec![2, 7, 3, 14, 1, 9];
    let minimum: u32 = 7;

    println!("long stays:  {}", count_where(&stays, |n| n >= minimum));
    println!("one night:   {}", count_where(&stays, |n| n == 1));
}`,
          run: true,
          after: [
            '`for &nights in stays` takes each `&u32` apart into a plain `u32`, the `&` on the left undoing the reference on the right. It works because `u32` is `Copy`.',
            'This is what iterator methods like `filter` do, tomorrow: they take your closure and call it for each item.',
          ],
        },
      ],
    },
    {
      title: '4. FnMut: a closure that changes what it captured',
      blocks: [
        {
          text: [
            'A closure that **changes** a captured variable borrows it mutably. Two things follow: the closure variable itself must be `mut`, because calling it changes state, and a function that accepts it must ask for `FnMut` instead of `Fn`.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn for_each_line(lines: &[&str], mut handle: impl FnMut(&str)) {
    for line in lines {
        handle(line);
    }
}

fn main() {
    let lines = [
        "[2026-11-30 09:41:03] production.ERROR: Deadlock found",
        "#0 /var/www/app/Actions/ConfirmBooking.php(41)",
        "[2026-11-30 09:41:04] production.INFO: Booking confirmed",
    ];

    let mut errors: u32 = 0;
    for_each_line(&lines, |line| {
        if line.contains(".ERROR:") {
            errors += 1;
        }
    });

    println!("{errors} errors");
}`,
          run: true,
          after: ['The three closure traits, from most to least permissive for the caller:'],
        },
        {
          table: [
            ['Trait', 'The closure…', 'Can be called'],
            ['`Fn`', 'only reads what it captured', 'any number of times, even from several places at once'],
            ['`FnMut`', 'changes what it captured', 'any number of times, one call at a time'],
            ['`FnOnce`', 'gives away something it captured (section 6)', 'once'],
          ],
          after: ['You almost never write these by hand on a closure. The compiler decides which ones a closure implements from what its body does; you only name them in a function signature, to say what you accept.'],
        },
      ],
    },
    {
      title: '5. move: the closure takes ownership',
      blocks: [
        {
          text: ['Returning a closure from a function is how you build a rule from settings. But this one borrows `minimum`, a variable that dies when the function returns:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0373',
          code: String.raw`fn at_least(minimum: u32) -> impl Fn(u32) -> bool {
    |nights| nights >= minimum
}

fn main() {
    let allowed = at_least(3);
    println!("{}", allowed(2));
}`,
          after: ['The compiler’s fix is one word: `move`. A `move` closure takes ownership of everything it captures (here, a copy of the `u32`), so it no longer depends on the function’s variables.'],
        },
        {
          path: 'src/main.rs',
          code: String.raw`fn at_least(minimum: u32) -> impl Fn(u32) -> bool {
    move |nights| nights >= minimum
}

fn main() {
    let weekend_rule = at_least(2);
    let summer_rule = at_least(7);

    println!("2 nights, weekend: {}", weekend_rule(2));
    println!("2 nights, summer:  {}", summer_rule(2));
}`,
          run: true,
          after: ['You will write `move` on Day 5, for closures sent to other threads, and in Week 4, for async tasks. Same reason both times: the closure must outlive the place it was made.'],
        },
      ],
    },
    {
      title: '6. FnOnce: a closure that can only run once',
      blocks: [
        {
          text: ['This closure moves `report`, a `String` it owns, into a function. After the first call it no longer has it, so a second call cannot work:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0382',
          code: String.raw`fn send(message: String) {
    println!("sent: {message}");
}

fn main() {
    let report = String::from("3 errors since 08:00");
    let send_report = move || send(report);

    send_report();
    send_report();
}`,
          after: ['This is Day 3’s move, through a closure. The compiler says the closure is `FnOnce` because of where it moves `report`. Call it once, or have `send` borrow `&str` so the closure only needs to read.'],
        },
      ],
    },
    {
      title: '7. Where you have already used them',
      blocks: [
        {
          table: [
            ['Call', 'The closure', 'Called'],
            ['`ranked.sort_by(|a, b| b.1.cmp(&a.1))`', 'compares two items', 'many times while sorting'],
            ['`.map_err(|source| LogError::Open { … })`', 'builds your error from the original', 'only if there is an error'],
            ['`value.unwrap_or_else(|| default())`', 'computes a default', 'only if the value is missing'],
          ],
          after: ['`|| …` with nothing between the pipes is a closure with no parameters. `unwrap_or_else` takes one instead of a value so the default is only computed when it is needed, unlike `unwrap_or(value)`, whose argument is always computed first.'],
        },
      ],
    },
  ],
  php: {
    text: ['PHP closures capture **by value**, and only what you list in `use`. Arrow functions capture everything they use, also by value:'],
    blocks: [
      {
        path: 'closures.php',
        lang: 'php',
        code: String.raw`<?php

$minimum = 3;
$allowed = fn (int $nights): bool => $nights >= $minimum;   // a copy of $minimum

$errors = 0;
$count = function (string $line) use (&$errors): void {        // & needed to change it
    if (str_contains($line, '.ERROR:')) {
        $errors++;
    }
};`,
        after: [
          'Rust captures by borrow unless you say `move`, and it checks every capture like any other borrow: a closure that changes `errors` blocks everyone else from touching it until the closure is done. PHP’s `use (&$errors)` has no such check.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 13.1, and one function that takes a rule',
    text: ['Read [chapter 13.1](https://doc.rust-lang.org/stable/book/ch13-01-closures.html) of the Book. Rustlings has no closure folder; its `18_iterators` tomorrow uses them throughout.'],
    blocks: [
      {
        title: 'Exercise: a price rule from settings',
        text: [
          'Write `fn discount(percent: u64, from_nights: u32) -> impl Fn(u64, u32) -> u64` that returns a closure taking a total in cents and a number of nights, and returning the total minus `percent` percent when the stay is at least `from_nights` long. Build a weekly rule (10% from 7 nights) and a monthly rule (25% from 28 nights), and apply both to 45,030 cents for 3, 7 and 28 nights. Integers only: take off `total * percent / 100`.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        code: String.raw`fn discount(percent: u64, from_nights: u32) -> impl Fn(u64, u32) -> u64 {
    move |total, nights| {
        if nights >= from_nights {
            total - total * percent / 100
        } else {
            total
        }
    }
}

fn main() {
    let weekly = discount(10, 7);
    let monthly = discount(25, 28);

    for nights in [3, 7, 28] {
        println!(
            "{nights:>2} nights: weekly {}, monthly {}",
            weekly(45_030, nights),
            monthly(45_030, nights)
        );
    }
}`,
        run: true,
        after: ['`move` copies `percent` and `from_nights` into each closure, so `weekly` and `monthly` each keep their own settings.'],
      },
    ],
  },
  next: 'Tomorrow: iterators. map, filter, collect and friends, each one taking a closure.',
};
