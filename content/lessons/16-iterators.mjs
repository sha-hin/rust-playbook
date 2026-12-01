// Week 3 · Day 2 · Iterators: next, iter/into_iter/iter_mut, map/collect, filter/count/sum, laziness,
// filter_map, collecting into a map and into a Result, fold.

const LINES = String.raw`    let lines = [
        "[2026-11-30 09:41:03] production.ERROR: Deadlock found",
        "#0 /var/www/app/Actions/ConfirmBooking.php(41)",
        "[2026-11-30 09:41:04] production.INFO: Booking confirmed",
        "[2026-11-30 11:30:12] production.ERROR: cURL error 28",
        "[stacktrace]",
        "[2026-11-30 12:00:00] production.CRITICAL: Queue worker stopped",
    ];`;

export default {
  description: 'Week 3, Day 2 of Rust for PHP developers: the Iterator trait, iter, into_iter and iter_mut, map, filter, collect, sum and count, why adapters are lazy, filter_map for parsing, collecting into a HashMap or a Result, and fold, compared with PHP array functions and Laravel collections.',
  practiceTime: '60–90 min',
  intro: [
    'Most Rust code you will read processes data as a chain: `lines.iter().filter(…).map(…).collect()`. If you use Laravel collections, you already think this way. What is new is that a Rust chain does no work until the end asks for a result, and that it compiles to the same machine code as the hand-written loop.',
    'One idea per section. Each one replaces a loop you wrote by hand in the first two weeks.',
  ],
  sections: [
    {
      title: '1. An iterator is something with next()',
      blocks: [
        {
          text: ['The whole `Iterator` trait rests on one method: `next()` returns `Some(item)`, or `None` when there are no more. A `for` loop is just a loop that calls `next()` until it gets `None`.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights: Vec<u32> = vec![3, 7];
    let mut items = nights.iter();

    println!("{:?}", items.next());
    println!("{:?}", items.next());
    println!("{:?}", items.next());
}`,
          run: true,
          after: ['You met this on Week 2’s Day 3: `row.split(\',\')` gave an iterator, and each `.next()` gave the next field. `.lines()`, `.chars()`, `.split()` and `env::args()` are all iterators.'],
        },
      ],
    },
    {
      title: '2. iter, into_iter, iter_mut',
      blocks: [
        {
          text: ['The three ways to iterate a collection are the three ways to use a value (Week 1): borrow it, change it, or take it.'],
          table: [
            ['Method', 'Items are', 'Afterwards the Vec is', '`for` loop equivalent'],
            ['`.iter()`', '`&T`, borrowed', 'unchanged, still usable', '`for x in &v`'],
            ['`.iter_mut()`', '`&mut T`, changeable', 'changed, still usable', '`for x in &mut v`'],
            ['`.into_iter()`', '`T`, owned', 'gone: moved into the iterator', '`for x in v`'],
          ],
          after: ['Most chains start with `.iter()`. Use `.into_iter()` when you are done with the collection and want its items without copying them.'],
        },
      ],
    },
    {
      title: '3. map and collect',
      blocks: [
        {
          text: ['`map` turns each item into something else, with a closure. `collect` gathers the results into a collection. The type of the variable says which collection:'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nightly_cents: Vec<u64> = vec![15_010, 18_000, 12_500];

    let with_tax: Vec<u64> = nightly_cents.iter().map(|cents| cents + 500).collect();
    let labels: Vec<String> = with_tax
        .iter()
        .map(|cents| format!("{cents} cents"))
        .collect();

    println!("{with_tax:?}");
    println!("{labels:?}");
}`,
          run: true,
        },
        {
          title: 'collect needs to know what to build',
          text: ['`collect` can build a `Vec`, a `HashMap`, a `String`, and more. Without a type to aim at, the compiler asks:'],
          path: 'src/main.rs',
          broken: true,
          expect: 'E0283',
          code: String.raw`fn main() {
    let nightly_cents: Vec<u64> = vec![15_010, 18_000, 12_500];

    let with_tax = nightly_cents.iter().map(|cents| cents + 500).collect();
    println!("{with_tax:?}");
}`,
          after: ['Give the variable its type, as above, or write it on `collect` itself: `.collect::<Vec<u64>>()`. That `::<…>` is called the turbofish; the variable type reads better and is the usual choice.'],
        },
      ],
    },
    {
      title: '4. filter, count, sum',
      blocks: [
        {
          text: ['`filter` keeps the items for which the closure returns `true`. `count` and `sum` consume the iterator and give one number.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
${LINES}

    let entries = lines.iter().filter(|line| line.starts_with("[20")).count();
    let errors = lines.iter().filter(|line| line.contains(".ERROR:")).count();
    let total_cents: u64 = [15_010, 15_010, 18_000].iter().sum();

    println!("{entries} entries, {errors} errors, {total_cents} cents");
}`,
          run: true,
          after: [
            'Week 2’s checkpoint ended with a hand-written `total` loop and the promise that it becomes `prices.iter().sum()`. Here it is. `sum` needs a type to add into, like `collect`, so `total_cents` has one.',
            'In `filter(|line| …)`, `line` is a `&&&str`: a reference to an item of `iter()`, which is itself a `&str`. Method calls see through any number of `&`, so you rarely notice.',
          ],
        },
      ],
    },
    {
      title: '5. Nothing happens until you ask',
      blocks: [
        {
          text: [
            '`map` and `filter` are **adapters**: they build a new iterator and do no work. Only a **consumer** (`collect`, `count`, `sum`, a `for` loop) pulls the items through. A chain with no consumer does nothing, and the compiler warns you:',
          ],
          path: 'src/main.rs',
          allowWarnings: true,
          code: String.raw`fn main() {
    let ids: Vec<u64> = vec![5521, 5522, 5523];

    ids.iter()
        .map(|id| println!("sending reminder for booking {id}"));

    println!("done");
}`,
          run: true,
          after: [
            'Not a single reminder was printed. Laziness is what makes long chains cheap: in `lines.filter(…).map(…).take(10)`, each line goes through the whole chain one at a time, nothing is collected in between, and reading stops after the tenth result, even on a 1.4 GB log.',
            'For side effects, like sending a reminder, use a `for` loop; the second warning suggests `for_each`, which does the same thing. Use chains to compute values.',
          ],
        },
      ],
    },
    {
      title: '6. enumerate and take',
      blocks: [
        {
          text: ['`enumerate` pairs each item with its position, counted from 0 (logstat v2 used it for line numbers). `take(n)` stops after n items, `skip(n)` jumps over n.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
${LINES}

    for (index, line) in lines.iter().enumerate().skip(1).take(3) {
        println!("line {}: {line}", index + 1);
    }
}`,
          run: true,
          after: ['Order matters: `enumerate` before `skip` keeps the original line numbers. Swap them and the numbering starts again at 0 after the skip.'],
        },
      ],
    },
    {
      title: '7. filter_map: parse, and drop what does not parse',
      blocks: [
        {
          text: [
            'The most useful adapter for logs. The closure returns an `Option`: `Some(value)` keeps the value, `None` drops the item. Parsing and filtering in one step, and since most parsers already return `Option`, often with no closure body at all:',
          ],
          path: 'src/main.rs',
          code: String.raw`fn level_of(line: &str) -> Option<&str> {
    let rest = line.strip_prefix('[')?;
    let (_, rest) = rest.split_once("] ")?;
    let (head, _) = rest.split_once(": ")?;
    let (_, level) = head.rsplit_once('.')?;
    Some(level)
}

fn main() {
${LINES}

    let levels: Vec<&str> = lines.iter().filter_map(|line| level_of(line)).collect();
    println!("{levels:?}");
}`,
          run: true,
          after: ['Logstat’s whole “is this an entry?” logic, as one line of the chain. Stack-trace lines return `None` and simply disappear.'],
        },
      ],
    },
    {
      title: '8. Collecting into a map, or into a Result',
      blocks: [
        {
          title: 'Pairs collect into a HashMap',
          path: 'src/main.rs',
          code: String.raw`use std::collections::BTreeMap;

fn main() {
    let rates = [("Nyhavn flat", 15_010), ("Aarhus loft", 12_500)];

    let by_name: BTreeMap<&str, u64> = rates.into_iter().collect();
    println!("{by_name:?}");
}`,
          run: true,
        },
        {
          title: 'Results collect into one Result',
          text: [
            'Collecting an iterator of `Result`s into `Result<Vec<T>, E>` gives `Ok` with every value, or the **first** error, and stops reading there. One line for “parse all of these, or tell me what was wrong”:',
          ],
          path: 'src/main.rs',
          code: String.raw`use std::num::ParseIntError;

fn parse_all(inputs: &[&str]) -> Result<Vec<u32>, ParseIntError> {
    inputs.iter().map(|input| input.trim().parse()).collect()
}

fn main() {
    println!("{:?}", parse_all(&["3", " 7", "2"]));
    println!("{:?}", parse_all(&["3", "seven", "2"]));
}`,
          run: true,
          after: ['Use this when one bad value should reject the whole batch, like a form. When bad rows should be reported and skipped, like a CSV import, you want the opposite: Day 4.'],
        },
      ],
    },
    {
      title: '9. fold, and the others you will meet',
      blocks: [
        {
          text: ['`fold` is the general form of `sum`: start with a value, and combine each item into it. PHP calls it `array_reduce`.'],
          path: 'src/main.rs',
          code: String.raw`fn main() {
    let nights: Vec<u32> = vec![3, 7, 2, 14];

    let longest = nights.iter().fold(0, |best, &n| best.max(n));
    let any_month = nights.iter().any(|&n| n >= 28);
    let first_week = nights.iter().position(|&n| n >= 7);

    println!("longest {longest}, any month-long: {any_month}, first week-long at {first_week:?}");
}`,
          run: true,
          after: ['`|&n|` takes the `&u32` apart in the parameter itself, like `for &nights in` yesterday. Use the specific method when one exists (`max`, `any`, `position`); reach for `fold` when none fits.'],
        },
        {
          table: [
            ['Method', 'Gives', 'PHP / Laravel'],
            ['`map`', 'each item changed', '`array_map`, `->map()`'],
            ['`filter`', 'items that pass', '`array_filter`, `->filter()`'],
            ['`filter_map`', 'parsed items, failures dropped', '`->map()->filter()`'],
            ['`collect`', 'a Vec, HashMap, String…', '`->all()`, `->toArray()`'],
            ['`sum`, `count`, `max`, `min`', 'one number (`max` / `min`: an `Option`)', '`->sum()`, `->count()`, `->max()`'],
            ['`any`, `all`', 'a bool', '`->contains()`, `->every()`'],
            ['`find`, `position`', 'the first match (an `Option`)', '`->first(fn)`, `->search()`'],
            ['`fold`', 'anything, built item by item', '`array_reduce`, `->reduce()`'],
            ['`take`, `skip`, `enumerate`, `rev`, `chain`, `zip`', 'a reshaped iterator', '`->take()`, `->skip()`, `->reverse()`, `->merge()`, `->zip()`'],
          ],
        },
      ],
    },
  ],
  php: {
    text: ['The same chain in a Laravel collection, and the real difference:'],
    blocks: [
      {
        path: 'errors.php',
        lang: 'php',
        code: String.raw`<?php

$levels = collect(file('storage/logs/laravel.log'))     // the whole file in memory first
    ->map(fn (string $line) => levelOf($line))           // a full new array
    ->filter()                                           // another full array
    ->countBy();`,
        after: [
          'Each Laravel step builds a complete new array before the next one starts. Rust’s steps are lazy, so each line goes through the whole chain and is gone, with no array in between. (Laravel’s `LazyCollection` works like Rust here, and is exactly what you would reach for with a 1.4 GB file.) And because the compiler sees the whole chain, the result runs as fast as the loop you would have written by hand.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 13.2–13.4, Rustlings iterators, and rewrite your loops',
    text: [
      'Read [chapter 13.2](https://doc.rust-lang.org/stable/book/ch13-02-iterators.html) to the end of chapter 13.',
      'In Rustlings: `18_iterators`.',
    ],
    blocks: [
      {
        title: 'Exercise: logstat with iterators',
        text: [
          'In logstat v2, rewrite `Report::top` with iterators: start from `self.messages.iter()`, `map` each entry to the `(Level, &str, u64)` triple, `collect` into a `Vec`, then sort and `truncate` as before. Then write one more function, `fn levels_seen(lines: &[&str]) -> Vec<&str>`, that returns each level that appears at least once, in the order first seen, using `filter_map` and a check with `contains` before pushing. Run `cargo test` after each change.',
        ],
      },
      {
        solution: 'Show a solution for top',
        path: 'src/report.rs (part)',
        fragment: true,
        code: String.raw`    pub fn top(&self, n: usize) -> Vec<(Level, &str, u64)> {
        let mut ranked: Vec<(Level, &str, u64)> = self
            .messages
            .iter()
            .map(|((level, message), count)| (*level, message.as_str(), *count))
            .collect();
        ranked.sort_by(|a, b| b.2.cmp(&a.2).then(a.1.cmp(b.1)));
        ranked.truncate(n);
        ranked
    }`,
        after: ['The closure’s parameter takes each `(&(Level, String), &u64)` apart right in the pipes: `|((level, message), count)|`. The behaviour is identical, so the existing `ranks_messages` test proves the rewrite.'],
      },
    ],
  },
  next: 'Tomorrow: serde, Rust’s json_encode and json_decode, typed.',
};
