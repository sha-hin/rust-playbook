// Week 1 · Day 3 · Ownership: moves only. Borrowing is tomorrow.

export default {
  description: 'Day 3 of Rust for PHP developers: ownership explained slowly. One owner per value, moves on assignment and function calls, clone, Copy types, and how values are dropped, compared with PHP’s reference counting.',
  practiceTime: '60–90 min',
  intro: [
    'PHP frees memory for you while the program runs: every value keeps a count of how many variables point to it, and when the count reaches zero, PHP frees it. That bookkeeping runs all the time.',
    'Rust has no such bookkeeping. Instead, the compiler works out, before the program runs, the exact line where each value is freed. It can only do that because of three rules called **ownership**. Today is only about those rules and what they mean for assigning a value and passing it to a function. Tomorrow is about lending a value without giving it away.',
    'Go slowly today. Use the [Brown edition of chapter 4](https://rust-book.cs.brown.edu/ch04-01-what-is-ownership.html) for its diagrams.',
  ],
  sections: [
    {
      title: '1. A String lives on the heap',
      text: [
        'A number like `3` has a fixed size, so Rust keeps it right inside the variable. A `String` can grow, so its text lives in a separate area of memory called the **heap**, and the variable holds a pointer to it, plus its length and capacity.',
      ],
      blocks: [
        {
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let mut name = String::from("Nyhavn"); // text on the heap, owned by name
    name.push_str(" flat"); // the text grows: the heap part is resized

    println!("{name}");
}`,
          run: true,
          after: [
            '`"Nyhavn"` written in quotes is a fixed piece of text built into the program. `String::from` copies it into a growable `String` that your code owns. You will meet both kinds of text again tomorrow.',
          ],
        },
      ],
    },
    {
      title: '2. The three rules',
      blocks: [
        {
          rule: 'Each value has one owner. There is only one owner at a time. When the owner goes out of scope, the value is dropped (freed).',
          text: ['Everything else today follows from these three sentences.'],
        },
      ],
    },
    {
      title: '3. Scope: where the owner lives',
      blocks: [
        {
          text: ['A scope is a pair of braces. A variable lives from its `let` to the closing brace of the scope it was declared in. At that brace, Rust frees what it owns.'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0425',
          code: String.raw`fn main() {
    {
        let guest = String::from("Lina");
        println!("inside: {guest}");
    } // guest goes out of scope here, and its text is freed

    println!("outside: {guest}");
}`,
          after: ['This rule is the same in PHP for a function’s variables. What is new is what happens when **two** variables are involved.'],
        },
      ],
    },
    {
      title: '4. Assigning a String moves it',
      text: [
        'If `let s2 = s1;` copied only the pointer, two variables would own the same text, and at the closing brace Rust would free it twice: a classic crash in C. Copying the text itself on every assignment would be slow. So Rust does neither: it **moves** ownership to `s2`, and `s1` can no longer be used.',
      ],
      drawing: {
        badTitle: 'If Rust copied the pointer',
        bad: [
          ['b', 14, 30, 90, 30, 's1', 'n'], ['b', 14, 100, 90, 30, 's2', 'n'],
          ['b', 175, 62, 110, 34, 'heap: "Lina"', 'x'],
          ['a', 104, 45, 172, 72, '', 'x'], ['a', 104, 115, 172, 88, '', 'x'],
          ['t', 230, 122, 'freed twice', 'kx', 'middle'],
        ],
        badCaption: 'Two owners: both would free the same text at the closing brace.',
        goodTitle: 'What Rust does: a move',
        good: [
          ['b', 14, 30, 90, 30, 's1 (moved)', 'i'], ['b', 14, 100, 90, 30, 's2', 'v'],
          ['b', 175, 62, 110, 34, 'heap: "Lina"', 'n'],
          ['a', 104, 115, 172, 88, '', 'k'],
          ['t', 230, 122, 'one owner', 'kv', 'middle'],
          ['t', 59, 80, 'unusable', 's', 'middle'],
        ],
        goodCaption: 'Ownership moves to s2. s1 still exists as a name, but the compiler refuses any use of it.',
      },
      blocks: [
        {
          path: 'src/main.rs',
          broken: true,
          expect: 'E0382',
          code: String.raw`fn main() {
    let s1 = String::from("Lina");
    let s2 = s1;

    println!("{s1} and {s2}");
}`,
          after: [
            'Read the error top to bottom: where the value was created, where it moved, where you tried to use it after. The `help:` line already suggests one fix, `.clone()`, which you will see in section 7.',
          ],
        },
      ],
    },
    {
      title: '5. Passing a String to a function moves it too',
      blocks: [
        {
          text: ['A function parameter is a new owner. Calling `print_guest(guest)` moves `guest` into the function, and when the function ends, the text is freed there.'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0382',
          code: String.raw`fn print_guest(name: String) {
    println!("Guest: {name}");
} // name goes out of scope: the text is freed here

fn main() {
    let guest = String::from("Lina");

    print_guest(guest);
    print_guest(guest);
}`,
          after: [
            'Look at the `note:` in the error: “consider changing this parameter type in function `print_guest` to borrow instead”. That is exactly tomorrow’s lesson.',
          ],
        },
      ],
    },
    {
      title: '6. A function can give ownership back',
      blocks: [
        {
          text: ['Returning a value moves it out to the caller. So one way to keep using a String is to take it in and hand it back:'],
          path: 'src/main.rs',
          code: String.raw`fn with_title(mut name: String) -> String {
    name.insert_str(0, "Ms ");
    name
}

fn main() {
    let guest = String::from("Lina");
    let guest = with_title(guest); // moved in, moved back out

    println!("{guest}");
}`,
          run: true,
          after: [
            'It works, and for a function that **transforms** a value it is the right shape. But for a function that only **reads** a value, handing it back every time would be tiring. Tomorrow’s borrowing solves that.',
            '`mut name: String` means the function’s own variable is mutable. The caller’s variable did not need to be.',
          ],
        },
      ],
    },
    {
      title: '7. clone: an explicit copy',
      blocks: [
        {
          text: ['When you really want two independent Strings, ask for a copy with `.clone()`. It copies the heap text, so it costs time and memory, and that cost is visible in the code.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let s1 = String::from("Lina");
    let s2 = s1.clone(); // a second copy of the text on the heap

    println!("{s1} and {s2}");
}`,
          run: true,
          after: [
            'A common beginner habit is to add `.clone()` wherever the compiler complains. It makes the error go away and hides the design problem. In this course, a `.clone()` needs a reason you could say out loud.',
          ],
        },
      ],
    },
    {
      title: '8. Numbers are copied, not moved',
      blocks: [
        {
          text: [
            'Simple fixed-size values are so cheap to copy that Rust copies them on assignment, and both variables stay usable. These types are called **Copy** types: all integers, floats, `bool`, `char`, and tuples or arrays made only of them.',
          ],
          path: 'src/main.rs',
          code: String.raw`fn double(n: u32) -> u32 {
    n * 2
}

fn main() {
    let nights: u32 = 3;
    let copy = nights; // a copy: nights is still usable

    println!("{}", double(nights)); // a copy goes into the function
    println!("{nights} {copy}");
}`,
          run: true,
          after: [
            'So the rule of thumb: values with a heap part (`String`, and next week `Vec` and `HashMap`) move; plain numbers and booleans copy.',
          ],
        },
      ],
    },
  ],
  php: {
    text: [
      'PHP has two behaviours, and neither is a move. Arrays and strings **behave like copies** (PHP only really copies when one side is changed, “copy on write”). Objects are **shared**: two variables point at the same object, and either can change it.',
    ],
    blocks: [
      {
        path: 'ownership.php',
        lang: 'php',
        code: String.raw`<?php

$a = ['Lina'];
$b = $a;           // behaves like Rust's clone(): two independent arrays
$b[] = 'Omar';     // $a is still ['Lina']

$x = new ArrayObject(['Lina']);
$y = $x;           // two names, ONE object: like nothing in safe Rust
$y[] = 'Omar';     // $x sees 'Omar' too`,
        after: [
          'The second case, two variables that can both change the same thing, is the source of a whole family of bugs: one part of the code modifies an object another part is still relying on. Safe Rust never allows two owners. Tomorrow you will see the one controlled way it allows two names for one value.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 4.1, Rustlings move_semantics 1–3',
    text: [
      'Read [chapter 4.1](https://rust-book.cs.brown.edu/ch04-01-what-is-ownership.html) in the Brown edition, with its diagrams and quizzes.',
      'In Rustlings: `06_move_semantics`, exercises 1 to 3.',
    ],
    blocks: [
      {
        title: 'Exercise: fix it twice',
        text: ['This program does not compile. Fix it in two different ways: once with `clone`, once by changing `welcome` so it hands the String back. Then decide which fix you would keep, and why.'],
        path: 'src/main.rs',
        broken: true,
        expect: 'E0382',
        code: String.raw`fn welcome(name: String) {
    println!("Welcome, {name}!");
}

fn main() {
    let guest = String::from("Omar");

    welcome(guest);
    println!("Checked in: {guest}");
}`,
      },
      {
        solution: 'Show the two fixes',
        text: ['With `clone`: one extra copy of the text, so the function can keep its own.'],
        path: 'src/main.rs (fix 1)',
        code: String.raw`fn welcome(name: String) {
    println!("Welcome, {name}!");
}

fn main() {
    let guest = String::from("Omar");

    welcome(guest.clone());
    println!("Checked in: {guest}");
}`,
        run: true,
      },
      {
        solution: 'Show fix 2 and which to keep',
        text: ['Handing it back: no copy, but the function’s signature now says it returns the name, which is odd for a function that only prints.'],
        path: 'src/main.rs (fix 2)',
        code: String.raw`fn welcome(name: String) -> String {
    println!("Welcome, {name}!");
    name
}

fn main() {
    let guest = String::from("Omar");

    let guest = welcome(guest);
    println!("Checked in: {guest}");
}`,
        run: true,
        after: ['Neither is the fix you would ship. `welcome` only reads the name, so it should **borrow** it. That is tomorrow’s first program.'],
      },
    ],
  },
  next: 'Tomorrow: borrowing, how a function can read or change a value without taking ownership of it.',
};
