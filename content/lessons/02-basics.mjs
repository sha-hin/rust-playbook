// Week 1 · Day 2 · Variables, types, functions, if and loops.

export default {
  description: 'Day 2 of Rust for PHP developers: immutable variables, mut and shadowing, integer types and explicit conversions, functions with typed parameters, if as an expression, and loops.',
  practiceTime: '60–90 min',
  intro: [
    'Today has seven small ideas. Take them one at a time: read one, type its program, run it, then move on. None of them is hard on its own; what is new is that Rust is strict about every one of them.',
    'The thread through all seven: in PHP, many decisions happen while the program runs. In Rust, they are made before it runs, by the compiler.',
  ],
  sections: [
    {
      title: '1. Variables are immutable by default',
      blocks: [
        {
          text: ['`let` creates a variable. Once it has a value, that value cannot change:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0384',
          code: String.raw`fn main() {
    let nights = 3;
    println!("{nights} nights");

    nights = 4;
    println!("{nights} nights");
}`,
          after: [
            'The compiler tells you exactly what to do: add `mut`. Immutable by default means that when you read `let x = …` in a long function, you know `x` never changes further down. You only have to watch the few variables marked `mut`.',
          ],
        },
      ],
    },
    {
      title: '2. mut: a variable that can change',
      blocks: [
        {
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let mut nights = 3;
    println!("{nights} nights");

    nights = 4;
    println!("{nights} nights");
}`,
          run: true,
        },
      ],
    },
    {
      title: '3. Shadowing: a new variable with the same name',
      blocks: [
        {
          text: ['You can declare a variable again with `let`. The new one hides (“shadows”) the old one. It is a new variable, so it can even have a different type:'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let input = "  3  "; // text, as it came from a form
    let input = input.trim(); // still text, without the spaces
    let input = input.len(); // now a number: how many characters

    println!("{input}");
}`,
          run: true,
          after: [
            'Shadowing is for **transforming** a value step by step, when you have no use for the old version. `mut` is for a value that changes over time, like a counter. You will see both in real code.',
          ],
        },
      ],
    },
    {
      title: '4. Every value has one type',
      blocks: [
        {
          title: 'The types you will use every day',
          table: [
            ['Type', 'Holds', 'PHP closest'],
            ['`i32`, `i64`', 'Signed whole numbers, 32 or 64 bits. `i32` is the default for a literal like `3`.', '`int`'],
            ['`u32`, `u64`', 'Unsigned: zero and up. Counts, IDs, cents.', '`int`'],
            ['`usize`', 'Unsigned, the size of a memory address. Lengths and indexes always use it.', '`int`'],
            ['`f64`', 'A 64-bit float. Never for money ([Pattern Playbook’s first scene](https://sha-hin.github.io/pattern-playbook/01-money/) shows why).', '`float`'],
            ['`bool`', '`true` or `false`', '`bool`'],
            ['`char`', 'One Unicode character, in single quotes: `\'é\'`', 'no equivalent'],
          ],
        },
        {
          title: 'Rust works out the type, and you can write it',
          text: ['After a name, `: type` says the type. Most of the time the compiler infers it, and you only write it when it cannot tell or when you want to be explicit:'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights = 3; // i32, inferred
    let price_cents: u64 = 15_010; // written: u64. Underscores make big numbers readable.
    let is_weekend: bool = true;

    println!("{nights} nights at {price_cents} cents, weekend: {is_weekend}");
}`,
          run: true,
        },
        {
          title: 'Types never mix on their own',
          text: ['PHP happily multiplies an `int` by a `float`, or a number by a numeric string. Rust does not convert anything without being asked, even between two integer types:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0308',
          code: String.raw`fn main() {
    let nights: u32 = 3;
    let price_cents: u64 = 15_010;

    let billable_nights: u64 = nights;
    println!("{}", price_cents * billable_nights);
}`,
          after: [
            'The fix is to convert on purpose. Converting a smaller unsigned type to a bigger one can never lose anything, and `u64::from(nights)` says so. The compiler suggests `.into()`, which does the same conversion; `from` reads more clearly while you learn. (You will also see `nights as u64`: it works too, but `as` silently cuts numbers that do not fit, so prefer `from` when it exists.)',
          ],
        },
        {
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights: u32 = 3;
    let price_cents: u64 = 15_010;

    let billable_nights: u64 = u64::from(nights);
    println!("{}", price_cents * billable_nights);
}`,
          run: true,
        },
        {
          title: 'Integer division stays an integer',
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let guests = 7;
    let rooms = 2;

    println!("{}", guests / rooms); // 3, not 3.5
    println!("{}", guests % rooms); // 1 left over
}`,
          run: true,
          after: ['In PHP, `7 / 2` is `3.5`. In Rust, dividing two integers gives an integer. This is the source of many off-by-one bugs in code ported from PHP.'],
        },
      ],
    },
    {
      title: '5. Functions',
      blocks: [
        {
          title: 'Typed parameters, typed return',
          text: [
            'Parameter types are required, always. The return type comes after `->`. And the **last expression** of a function, written without a semicolon, is its return value:',
          ],
          path: 'src/main.rs',
          code: String.raw`fn total_cents(price_cents: u64, nights: u64) -> u64 {
    price_cents * nights
}

fn main() {
    let total = total_cents(15_010, 3);
    println!("{total}");
}`,
          run: true,
          after: ['`return total;` also works, and you use it to return early. But the normal style is the last expression, with no `return` and no semicolon.'],
        },
        {
          title: 'One semicolon changes the meaning',
          text: ['A semicolon turns an expression into a statement, and a statement produces nothing. So this function returns nothing, while it promised a `u64`:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0308',
          code: String.raw`fn total_cents(price_cents: u64, nights: u64) -> u64 {
    price_cents * nights;
}

fn main() {
    let total = total_cents(15_010, 3);
    println!("{total}");
}`,
          after: ['`()` in the message is the “unit” type: the value of nothing, like `void`. The compiler spotted the stray semicolon and says to remove it.'],
        },
      ],
    },
    {
      title: '6. if is an expression',
      blocks: [
        {
          text: ['In Rust, `if` produces a value, so it replaces PHP’s ternary `?:`. Both branches must have the same type.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights = 9;

    let stay = if nights >= 7 {
        "long stay"
    } else {
        "short stay"
    };
    println!("{stay}");

    if nights > 28 {
        println!("needs a monthly contract");
    } else if nights >= 7 {
        println!("gets the weekly discount");
    } else {
        println!("standard price");
    }
}`,
          run: true,
        },
        {
          title: 'The condition must be a bool',
          text: ['PHP treats `0`, `""` and `[]` as false. Rust has no “truthy”: the condition must be a `bool`.'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0308',
          code: String.raw`fn main() {
    let unread = 3;

    if unread {
        println!("you have messages");
    }
}`,
          after: ['Say what you mean: `if unread > 0`.'],
        },
      ],
    },
    {
      title: '7. Loops',
      blocks: [
        {
          title: 'for over a range',
          text: ['`1..=nights` is a range from 1 to `nights`, included. `1..nights` would stop before `nights`.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights = 3;

    for night in 1..=nights {
        println!("night {night}");
    }
}`,
          run: true,
        },
        {
          title: 'for over an array',
          text: ['An array has a fixed length, written in its type: `[u64; 3]` is three `u64`s.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nightly_cents: [u64; 3] = [15_010, 15_010, 18_000]; // Friday is more expensive

    let mut total: u64 = 0;
    for price in nightly_cents {
        total += price;
    }

    println!("{total}");
}`,
          run: true,
        },
        {
          title: 'while and loop',
          text: ['`while` runs as long as its condition is true. `loop` runs forever until a `break`, and `break` can hand back a value:'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let mut attempt = 0;

    let result = loop {
        attempt += 1;
        if attempt == 3 {
            break attempt * 10; // the loop's value
        }
    };

    println!("succeeded on attempt {attempt}, result {result}");
}`,
          run: true,
          after: ['You will meet `loop` again for retries and for reading input until it ends.'],
        },
      ],
    },
  ],
  php: {
    text: ['The same booking total, side by side. Everything the PHP version decides while running, Rust decides while compiling.'],
    blocks: [
      {
        path: 'total.php',
        lang: 'php',
        code: String.raw`<?php

function totalCents(int $priceCents, int $nights): int
{
    return $priceCents * $nights;
}

$nights = 3;
$nights = "3";                    // allowed: same variable, now a string
echo totalCents(15010, $nights);  // works: "3" is juggled to 3 (unless strict_types=1)`,
        after: [
          'In Rust, the second `$nights` line would need a new `let` (shadowing), and the string could never be passed where a number is expected. `declare(strict_types=1)` is PHP’s step toward the same idea; in Rust it is always on, and it covers every type, not only function arguments.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 3, Rustlings variables, functions, if, primitive types',
    text: [
      'Read [chapter 3](https://doc.rust-lang.org/stable/book/ch03-00-common-programming-concepts.html) of the Book.',
      'In Rustlings: `01_variables`, `02_functions`, `03_if`, `04_primitive_types`, then `quiz1`.',
    ],
    blocks: [
      {
        title: 'Exercise: the cleaning fee',
        text: [
          'Write a function `stay_total(nightly_cents: u64, nights: u32, cleaning_cents: u64) -> u64` that returns the nightly price times the nights, plus the cleaning fee, except that stays of 7 nights or more get the cleaning for free. Use `if` as an expression. Print the result for 3 nights and for 7 nights at 15,010 cents a night and 4,500 cents of cleaning.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        code: String.raw`fn stay_total(nightly_cents: u64, nights: u32, cleaning_cents: u64) -> u64 {
    let cleaning = if nights >= 7 { 0 } else { cleaning_cents };
    nightly_cents * u64::from(nights) + cleaning
}

fn main() {
    println!("{}", stay_total(15_010, 3, 4_500));
    println!("{}", stay_total(15_010, 7, 4_500));
}`,
        run: true,
      },
    ],
  },
  next: 'Tomorrow is the most important day of the week: ownership, the idea that makes Rust different from every language you know.',
};
