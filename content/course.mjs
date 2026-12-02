// The course: 6 weeks, 7 days each, one lesson page per day. Days 1–5 teach, Day 6 builds the
// week's tool, Day 7 is the checkpoint. A lesson is published when `ready` is true and its file exists
// in content/lessons/<slug>.mjs.
//
// n: lesson number (1–35) · week, day: where it sits · title: the page heading
// learn: one line under the heading · tags: the concepts it teaches (search + overview)
// kind: 'learn' | 'build' | 'checkpoint'

export const SETUP = {
  slug: '00-setup',
  title: 'Day 0: Set up Rust',
  learn: 'Install the toolchain, an editor that understands Rust, and Rustlings. 30 minutes.',
  tags: ['rustup', 'cargo', 'rust-analyzer', 'Rustlings'],
};

export const WEEKS = [
  { n: 1, title: 'Basics and ownership', tool: 'logstat v1', blurb: 'Cargo, types, the ownership rules that make Rust Rust, structs and enums. You finish with a CLI that reads a real laravel.log.' },
  { n: 2, title: 'Errors, collections, traits', tool: 'logstat v2', blurb: 'Modules, Vec, String and HashMap, Result and `?`, generics, traits and tests. logstat gets real flags and clean errors.' },
  { n: 3, title: 'Iterators, real data, speed', tool: 'csv2json', blurb: 'Closures, iterator chains, serde, streaming CSV and rayon. You benchmark a Rust tool against the same thing in PHP.' },
  { n: 4, title: 'Async and plugging into Laravel', tool: 'laravel-rust-worker', blurb: 'tokio, reqwest, sqlx, config and logging, and a Rust binary that an artisan command runs end to end.' },
  { n: 5, title: 'Axum microservice', tool: 'laravel-rust-service', blurb: 'Routing, JSON and validation, shared state, errors as responses, middleware and tests. Laravel calls it with `Http::post()`.' },
  { n: 6, title: 'Laravel Rust', tool: 'the service on Laravel Rust', blurb: 'Laravel’s own framework for Rust (beta, 0.1.4), built on the axum of Week 5: routes, typed input, models, queues and tests, the Laravel way.' },
];

const L = (n, week, day, slug, title, learn, tags, kind = 'learn') => ({ n, week, day, slug, title, learn, tags, kind });

export const LESSONS = [
  L(1, 1, 1, '01-cargo', 'Cargo and your first program', 'Create, run and build a project, and read Cargo.toml the way you read composer.json.', ['cargo', 'Cargo.toml', 'println!']),
  L(2, 1, 2, '02-basics', 'Variables, types and functions', 'Immutable by default, one fixed type per value, and functions whose last expression is the return value.', ['let', 'mut', 'shadowing', 'integer types', 'functions', 'if', 'loops']),
  L(3, 1, 3, '03-ownership', 'Ownership: who owns a value', 'Every value has exactly one owner, assigning a String moves it, and the old name stops working.', ['ownership', 'move', 'String', 'Clone', 'Copy', 'drop']),
  L(4, 1, 4, '04-borrowing', 'Borrowing and slices', 'Lend a value without giving it away: many readers or one writer, never both, and &str slices.', ['references', '&mut', 'borrow checker', '&str', 'slices']),
  L(5, 1, 5, '05-structs-enums', 'Structs, enums and match', 'Your own types: a struct with methods, an enum that carries data, Option instead of null, and match.', ['struct', 'impl', 'enum', 'match', 'Option', 'if let']),
  L(6, 1, 6, '06-logstat-v1', 'Build logstat v1', 'A CLI that reads a laravel.log and counts entries by level, using only what this week taught.', ['std::env::args', 'std::fs', 'BufRead', 'process exit codes'], 'build'),
  L(7, 1, 7, '07-checkpoint-1', 'Week 1 checkpoint', 'Five broken programs to fix and explain. Pass them all before Week 2.', ['ownership', 'borrowing', 'match'], 'checkpoint'),

  L(8, 2, 1, '08-modules', 'Modules and project layout', 'Split a program into lib.rs, main.rs and files, and control what is public.', ['mod', 'pub', 'use', 'lib.rs', 'crates']),
  L(9, 2, 2, '09-collections', 'Vec, String and HashMap', 'The three collections you will use every day, and the entry API.', ['Vec', 'String', '&str', 'HashMap', 'entry API']),
  L(10, 2, 3, '10-errors', 'Result and the ? operator', 'Errors are values: return them, pass them up with ?, and keep panic! for bugs.', ['Result', '?', 'panic!', 'unwrap', 'error types']),
  L(11, 2, 4, '11-traits', 'Generics and traits', 'Write code once for many types, and traits as interfaces you can implement for any type.', ['generics', 'traits', 'impl Trait', 'trait bounds', 'derive']),
  L(12, 2, 5, '12-lifetimes-tests', 'Lifetimes and tests', 'Read lifetime annotations, and test your code with #[test] and cargo test.', ['lifetimes', "'a", '#[test]', 'assert_eq!', 'cargo test']),
  L(13, 2, 6, '13-logstat-v2', 'Build logstat v2', 'Real flags with clap, a custom error type with thiserror, and tests for the parser.', ['clap', 'thiserror', 'error enum', 'unit tests'], 'build'),
  L(14, 2, 7, '14-checkpoint-2', 'Week 2 checkpoint', 'clippy clean, zero unwrap outside tests, and every failure ends in a clear message.', ['clippy', 'Result', 'traits'], 'checkpoint'),

  L(15, 3, 1, '15-closures', 'Closures', 'Functions you can store and pass, and what they capture.', ['closures', 'Fn', 'FnMut', 'FnOnce', 'move']),
  L(16, 3, 2, '16-iterators', 'Iterators', 'map, filter, collect and fold, lazy by default, and as fast as a hand-written loop.', ['Iterator', 'map', 'filter', 'collect', 'fold']),
  L(17, 3, 3, '17-serde', 'serde and JSON', 'Typed json_encode and json_decode with derive.', ['serde', 'serde_json', 'Serialize', 'Deserialize']),
  L(18, 3, 4, '18-csv', 'Streaming CSV', 'Read a huge CSV one row at a time, and report bad rows instead of stopping.', ['csv', 'streaming', 'BufReader', 'error reports']),
  L(19, 3, 5, '19-rayon', 'Parallelism with rayon', 'Use every core by changing iter() to par_iter(), and what Send and Sync mean.', ['rayon', 'par_iter', 'threads', 'Send', 'Sync']),
  L(20, 3, 6, '20-csv2json', 'Build csv2json', '100K survey rows to JSON Lines with validation, benchmarked against PHP.', ['csv', 'serde', 'rayon', 'benchmark'], 'build'),
  L(21, 3, 7, '21-checkpoint-3', 'Week 3 checkpoint', 'Flat memory on a 1M-row file, and bad rows never stop the run.', ['iterators', 'streaming'], 'checkpoint'),

  L(22, 4, 1, '22-async', 'async, await and tokio', 'What a future is, why it does nothing until awaited, and running tasks at the same time.', ['async', 'await', 'tokio', 'spawn', 'join!']),
  L(23, 4, 2, '23-reqwest', 'HTTP with reqwest', 'Call APIs with timeouts and status checks, many requests in flight with a limit.', ['reqwest', 'timeouts', 'buffer_unordered']),
  L(24, 4, 3, '24-sqlx', 'Databases with sqlx', 'A connection pool, queries checked at compile time, and transactions, on your Laravel database.', ['sqlx', 'PgPool', 'query_as!', 'transactions']),
  L(25, 4, 4, '25-config-logging', 'Config and logging', 'Read .env, log with tracing, and exit codes PHP can understand.', ['dotenvy', 'tracing', 'exit codes']),
  L(26, 4, 5, '26-laravel-process', 'Calling Rust from Laravel', 'Run the binary with Process, JSON over stdin and stdout, and handle every failure in PHP.', ['Process facade', 'stdin', 'stdout', 'stderr']),
  L(27, 4, 6, '27-worker', 'Build the Laravel worker', 'An artisan command sends a batch to Rust, Rust processes it concurrently and writes results in one transaction.', ['tokio', 'sqlx', 'Process'], 'build'),
  L(28, 4, 7, '28-checkpoint-4', 'Week 4 checkpoint', 'Kill the database mid-run: Laravel gets a clear error and no half-written batch.', ['failure handling'], 'checkpoint'),

  L(29, 5, 1, '29-axum-routing', 'Routing and handlers', 'An axum Router, handlers, and path and query extractors.', ['axum', 'Router', 'Path', 'Query']),
  L(30, 5, 2, '30-axum-json', 'JSON in and out, with validation', 'Request and response bodies as types, and validation like a Form Request.', ['Json', 'validator', '422']),
  L(31, 5, 3, '31-axum-state', 'Shared state', 'A database pool every handler can use, with State.', ['State', 'AppState', 'PgPool']),
  L(32, 5, 4, '32-axum-errors', 'Errors as responses', 'One AppError that turns every failure into the right status code, like Laravel’s exception handler.', ['IntoResponse', 'AppError', 'status codes']),
  L(33, 5, 5, '33-axum-middleware', 'Middleware', 'Tracing, timeouts, CORS, an API key check and graceful shutdown.', ['tower-http', 'middleware', 'graceful shutdown']),
  L(34, 5, 6, '34-service', 'Build the service', 'POST a batch, poll its status, and Laravel calls it with Http.', ['axum', 'tokio::spawn', 'Http facade'], 'build'),
  L(35, 5, 7, '35-checkpoint-5', 'Tests and the Week 5 checkpoint', 'Integration tests with oneshot and a fresh database per test, and the service’s exit check.', ['integration tests', 'oneshot'], 'checkpoint'),

  L(36, 6, 1, '36-laravel-rust', 'Laravel Rust: install and the shape of an app', 'The CLI, a new application, and every folder next to the PHP Laravel one it stands for.', ['Laravel Rust', 'laravel CLI', 'app.rs', 'route:list']),
  L(37, 6, 2, '37-lr-routes-input', 'Routes, handlers and typed input', 'Route files, parameters and route model binding, and validation declared on a struct.', ['Router', 'Params', '#[laravel::input]', 'Valid']),
  L(38, 6, 3, '38-lr-models', 'Models and migrations', 'A #[model] on an existing table, typed queries the compiler checks, relationships and migrations in Rust.', ['#[model]', 'migrations', 'typed columns', 'relationships']),
  L(39, 6, 4, '39-lr-errors-http', 'Errors, middleware and the HTTP client', 'laravel::Result and abort, a #[middleware] API key check, and the Http client with retries and fakes.', ['laravel::Result', '#[middleware]', 'Http client']),
  L(40, 6, 5, '40-lr-queues', 'Queues and tasks', 'Jobs with #[job], retries and backoff, release and fail, and concurrent work with laravel::task.', ['Queueable', '#[job]', 'queue:work', 'laravel::task']),
  L(41, 6, 6, '41-lr-service', 'Build the service on Laravel Rust', 'The Week 5 analysis service again: the queue takes over the background work, the retry rule stays yours.', ['Laravel Rust', 'queues', 'HTTP client'], 'build'),
  L(42, 6, 7, '42-checkpoint-6', 'Tests and the Week 6 checkpoint', '#[laravel::test] with HTTP and queue fakes, and when to pick axum, Laravel Rust or PHP Laravel.', ['#[laravel::test]', 'queue::fake', 'Http fakes'], 'checkpoint'),
];

// Published lessons. Everything else shows as "Soon" on the overview.
const READY = new Set(Array.from({ length: 42 }, (_, i) => i + 1));
for (const l of LESSONS) l.ready = READY.has(l.n);

export const weekOf = lesson => WEEKS.find(w => w.n === lesson.week);
