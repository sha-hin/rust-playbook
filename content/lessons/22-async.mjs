// Week 4 · Day 1 · async/await with tokio: futures are lazy, sequential vs join!, spawn, JoinSet,
// blocking the runtime, timeouts.

const DEPS = ['tokio = { version = "1.54.1", features = ["full"] }'];

// A stand-in for an HTTP call or a query: it waits, without using the CPU.
const FETCH = String.raw`/// Pretends to call the API: waits ms milliseconds, then answers.
async fn fetch_booking(id: u64, ms: u64) -> String {
    sleep(Duration::from_millis(ms)).await;
    format!("booking {id}")
}`;

export default {
  description: 'Week 4, Day 1 of Rust for PHP developers: async and await with tokio. Why waiting is different from computing, futures that do nothing until awaited, join! to wait for several at once, spawning tasks, JoinSet, why blocking calls freeze everything, and timeouts.',
  practiceTime: '45–60 min',
  intro: [
    'The rayon lesson was about **computing** on every core. This week is about **waiting**: for an HTTP API, for a database, for a file. A program that calls 50 APIs one after another spends almost all its time doing nothing. Async lets one thread start all 50 calls and handle each answer when it arrives.',
    'A PHP request almost never does this; it waits for each `Http::get` in turn. (Laravel’s `Http::pool` is the exception, and it is the same idea.) In Rust, async needs a **runtime** that runs the waiting tasks, and the standard one is **tokio**. Every crate this week (reqwest, sqlx) runs on it.',
  ],
  sections: [
    {
      title: 'Setup',
      blocks: [
        {
          path: 'terminal',
          lang: 'shell',
          fragment: true,
          code: String.raw`cargo add tokio --features full`,
          after: ['`full` turns on everything: timers, networking, the multi-threaded runtime. Fine while learning; a library would pick only the features it needs.'],
        },
      ],
    },
    {
      title: '1. async fn, .await, and #[tokio::main]',
      blocks: [
        {
          text: [
            'An `async fn` does not run when you call it. It returns a **future**: a value that represents work that will finish later. `.await` runs the future until it is done and gives you its result. While it waits, the runtime is free to run other tasks.',
            '`#[tokio::main]` turns `main` into an async function and starts the tokio runtime around it.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::Duration;

use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let booking = fetch_booking(5521, 200).await;
    println!("{booking}");
}`,
          run: true,
          after: ['`tokio::time::sleep` waits **without** blocking the thread: the async version of a pause. It stands in for a network call all day today, so the examples run anywhere and the timings are predictable.'],
        },
      ],
    },
    {
      title: '2. A future does nothing until awaited',
      blocks: [
        {
          text: ['Like an iterator adapter (the [iterators lesson](L#16)), a future is lazy. Call an async function without `.await` and nothing happens at all, and the compiler warns:'],
          path: 'src/main.rs',
          deps: DEPS,
          allowWarnings: true,
          code: String.raw`use std::time::Duration;

use tokio::time::sleep;

/// Pretends to send a reminder: waits, then reports.
async fn send_reminder(id: u64) {
    sleep(Duration::from_millis(50)).await;
    println!("reminder sent for booking {id}");
}

#[tokio::main]
async fn main() {
    send_reminder(5521);
    println!("done");
}`,
          run: true,
          after: ['No reminder was sent: the future was created and dropped. Forgetting `.await` is the most common async bug, and this warning is the only thing that catches it, which is one more reason this course treats warnings as errors.'],
        },
      ],
    },
    {
      title: '3. Awaiting one after another adds up',
      blocks: [
        {
          text: ['Three calls of 300 ms each, awaited in turn, take 900 ms. Each `.await` waits for its call to finish before the next one starts:'],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::{Duration, Instant};

use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let start = Instant::now();

    let a = fetch_booking(5521, 300).await;
    let b = fetch_booking(5522, 300).await;
    let c = fetch_booking(5523, 300).await;

    println!("{a}, {b}, {c}");
    println!("took about {} ms", start.elapsed().as_millis() / 100 * 100);
}`,
          run: true,
          after: ['The time is rounded down to 100 ms so the page shows what you will see, not this machine’s exact microseconds.'],
        },
      ],
    },
    {
      title: '4. join!: wait for several at once',
      blocks: [
        {
          text: ['`tokio::join!` runs several futures **at the same time** on the current task and waits until all of them are done. The total is the longest one, not the sum:'],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::{Duration, Instant};

use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let start = Instant::now();

    let (a, b, c) = tokio::join!(
        fetch_booking(5521, 300),
        fetch_booking(5522, 300),
        fetch_booking(5523, 300),
    );

    println!("{a}, {b}, {c}");
    println!("took about {} ms", start.elapsed().as_millis() / 100 * 100);
}`,
          run: true,
          after: [
            'One thread, three waits overlapping. This is the whole point of async: not faster work, but no time wasted waiting in a line. `join!` is the equivalent of `Http::pool` in Laravel.',
            'It suits a fixed handful of futures known in the code. For a list of unknown length, use section 6.',
          ],
        },
      ],
    },
    {
      title: '5. tokio::spawn: a task that runs on its own',
      blocks: [
        {
          text: [
            '`tokio::spawn` hands a future to the runtime as a separate **task**, which starts right away, in the background, possibly on another thread. It returns a `JoinHandle`; awaiting it gives the task’s result.',
            'Because the task may outlive the function that spawned it, it must own everything it uses: an `async move` block, the async version of the `move` closure from the [closures lesson](L#15).',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::Duration;

use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let id: u64 = 5524;
    let handle = tokio::spawn(async move { fetch_booking(id, 200).await });

    println!("spawned, doing other work meanwhile");

    match handle.await {
        Ok(booking) => println!("task finished: {booking}"),
        Err(error) => eprintln!("task failed: {error}"),
    }
}`,
          run: true,
          after: ['Awaiting a `JoinHandle` returns a `Result`, like `thread::join` in the [rayon lesson](L#19): the task may have panicked. A panic in a task never takes the rest of the program down with it.'],
        },
      ],
    },
    {
      title: '6. JoinSet: many tasks, results as they finish',
      blocks: [
        {
          text: [
            'For a list of jobs, spawn each into a `JoinSet` and collect the results with `join_next()`, which returns them in the order they **finish**: the fastest first. Here five fetches with different delays:',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::{Duration, Instant};

use tokio::task::JoinSet;
use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let start = Instant::now();
    let jobs: [(u64, u64); 5] = [
        (5521, 500),
        (5522, 100),
        (5523, 300),
        (5524, 200),
        (5525, 400),
    ];

    let mut tasks: JoinSet<String> = JoinSet::new();
    for (id, ms) in jobs {
        tasks.spawn(fetch_booking(id, ms));
    }

    while let Some(result) = tasks.join_next().await {
        match result {
            Ok(booking) => println!("{booking}"),
            Err(error) => eprintln!("a task failed: {error}"),
        }
    }
    println!(
        "all 5 in about {} ms",
        start.elapsed().as_millis() / 100 * 100
    );
}`,
          run: true,
          after: [
            '`while let Some(x) = …` loops for as long as the expression gives `Some`: here, until every task has been collected. It is `let … else` turned into a loop.',
            'Five calls in the time of the slowest. Spawning thousands of tasks this way would also fire thousands of requests at once at somebody’s API; the reqwest lesson adds a limit.',
          ],
        },
      ],
    },
    {
      title: '7. Never block inside async',
      blocks: [
        {
          text: [
            'The runtime runs many tasks on few threads, switching at every `.await`. A function that blocks the thread without an `.await`, like `std::thread::sleep` or a long CPU loop, stops every other task on that thread. The program still compiles and runs, just slowly:',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::{Duration, Instant};

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let start = Instant::now();

    tokio::join!(blocking_wait(1), blocking_wait(2), blocking_wait(3));

    println!("took about {} ms", start.elapsed().as_millis() / 100 * 100);
}

/// Wrong: std's sleep blocks the whole thread, so nothing else runs meanwhile.
async fn blocking_wait(n: u32) {
    std::thread::sleep(Duration::from_millis(300));
    println!("call {n} done");
}`,
          run: true,
          after: [
            'The same `join!` as section 4, now 900 ms instead of 300: the three calls ran one after the other, because none of them ever gave the thread back. (`flavor = "current_thread"` runs everything on one thread, which makes the effect easy to see; with more threads it is subtler, and still there.)',
            'The rules: inside async code, use async versions (`tokio::time::sleep`, `tokio::fs`, reqwest, sqlx). For heavy CPU work, hand it to `tokio::task::spawn_blocking`, which runs it on a separate pool of threads made for that, or to rayon.',
          ],
        },
      ],
    },
    {
      title: '8. A timeout around any future',
      blocks: [
        {
          text: ['`tokio::time::timeout` wraps any future: if it does not finish in time, you get an `Err` and the future is dropped, which cancels it. This is how every network call in this course gets a deadline:'],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::time::Duration;

use tokio::time::{sleep, timeout};

${FETCH}

#[tokio::main]
async fn main() {
    for (id, ms) in [(5521, 100), (5522, 3_000)] {
        match timeout(Duration::from_secs(1), fetch_booking(id, ms)).await {
            Ok(booking) => println!("{booking}"),
            Err(_) => eprintln!("booking {id}: no answer within 1 s, gave up"),
        }
    }
}`,
          run: true,
          after: ['The second call never finished, and nothing had to be written to stop it: dropping a future stops it at its next `.await`. A PHP script stuck on a slow call can only be killed from outside.'],
        },
      ],
    },
  ],
  php: {
    text: ['Laravel’s closest equivalent is the HTTP client’s pool, which sends several requests at once and waits for all of them:'],
    blocks: [
      {
        path: 'pool.php',
        lang: 'php',
        lint: true,
        code: String.raw`<?php

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Http;

$responses = Http::pool(fn (Pool $pool) => [
    $pool->get('http://localhost:8000/api/bookings/5521'),
    $pool->get('http://localhost:8000/api/bookings/5522'),
    $pool->get('http://localhost:8000/api/bookings/5523'),
]);`,
        after: [
          'That is `join!` for HTTP requests only, and only inside one call. Rust’s async works for any waiting, database queries and timers included, and lets tasks run in the background, be cancelled, or race against a timeout. The price is the runtime: async functions can only be awaited from async code, which is why `main` itself becomes async.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The Book ch. 17.1–17.3, and a race',
    text: ['Read [chapter 17](https://doc.rust-lang.org/stable/book/ch17-00-async-await.html) of the Book up to the end of 17.3. The Book uses its own helper crate, `trpl`; the ideas are the same as tokio’s.'],
    blocks: [
      {
        title: 'Exercise: the fastest mirror',
        text: ['Two replicas answer the same request with different delays. Use `tokio::select!` to take whichever answers first and drop the other: `tokio::select! { a = fetch_booking(5521, 300) => …, b = fetch_booking(5521, 100) => … }`. Print which one won.'],
      },
      {
        solution: true,
        path: 'src/main.rs',
        deps: DEPS,
        code: String.raw`use std::time::Duration;

use tokio::time::sleep;

${FETCH}

#[tokio::main]
async fn main() {
    let winner = tokio::select! {
        booking = fetch_booking(5521, 300) => format!("primary: {booking}"),
        booking = fetch_booking(5521, 100) => format!("replica: {booking}"),
    };
    println!("{winner}");
}`,
        run: true,
        after: ['`select!` waits for the first branch to finish and drops the others, cancelling them. It is the general form of `timeout`: a timeout is a race against a timer.'],
      },
    ],
  },
  next: 'Tomorrow: real HTTP calls with reqwest, with timeouts, status codes, retries, and a limit on how many run at once.',
};
