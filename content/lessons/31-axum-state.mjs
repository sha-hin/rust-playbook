// Week 5 · Day 3 · Shared state: AppState, with_state, State<T>, what is cheap to clone, Arc for
// config, and counters with atomics.

const DEPS = [
  'axum = "0.8.9"',
  'serde = { version = "1.0.229", features = ["derive"] }',
  'sqlx = { version = "0.9.1", features = ["runtime-tokio", "postgres"] }',
  'tokio = { version = "1.54.1", features = ["full"] }',
];

// The worker's tables (the build day of Week 4), as Laravel's migrations create them.
const SCHEMA = `
drop table if exists answers, evaluations;
create table evaluations (
    id bigserial primary key,
    school varchar(255) not null,
    status varchar(20) not null default 'pending',
    average_tenths integer null,
    positive integer null,
    negative integer null,
    neutral integer null,
    analysed_at timestamp(0) without time zone null,
    created_at timestamp(0) without time zone null,
    updated_at timestamp(0) without time zone null
);
create table answers (
    id bigserial primary key,
    evaluation_id bigint not null references evaluations (id),
    question varchar(20) not null,
    score smallint not null,
    comment text null
);
insert into evaluations (id, school, status, average_tenths, positive, negative, neutral) values
    (1042, 'Alexandria STEM', 'analysed', 43, 1, 1, 0),
    (1043, 'Cairo Language School', 'pending', null, null, null, null),
    (1044, 'Giza Primary', 'pending', null, null, null, null);
`;

const SERVE = String.raw`    let listener = TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())`;

const EVALUATION = String.raw`#[derive(Serialize, sqlx::FromRow)]
struct Evaluation {
    id: i64,
    school: String,
    status: String,
    average_tenths: Option<i32>,
}`;

const curl = path => ['-si', `http://127.0.0.1:3000${path}`];
const serve = requests => ({ serve: { port: 3000, requests } });

export default {
  description: 'Week 5, Day 3 of Rust for PHP developers: shared state in axum. An AppState with the database pool, Router::with_state and the State extractor, handlers that query Postgres, why the pool is cheap to clone, Arc for settings, and request counters with atomics.',
  practiceTime: '45 min',
  intro: [
    'A Laravel controller reaches the database through a facade or an injected service; the container builds them once and hands them out. axum has no container. Instead, you build the things every handler needs once, in `main`, put them in one struct, and give it to the router. A handler that needs it asks for it with an extractor, like `Path` or `Json`.',
    'The handlers today read the worker’s `evaluations` table from the real Postgres database, reset before each server starts.',
  ],
  sections: [
    {
      title: '1. AppState and State',
      blocks: [
        {
          text: [
            '`AppState` holds what handlers share: here the `PgPool` from the [sqlx lesson](L#24). `Router::with_state(state)` gives it to every route, and `State(state): State<AppState>` takes it out in a handler. axum hands each request its own clone, which is why `AppState` derives `Clone`.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          db: SCHEMA,
          code: String.raw`use std::env;
use std::error::Error;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;
use sqlx::PgPool;
use tokio::net::TcpListener;

#[derive(Clone)]
struct AppState {
    pool: PgPool,
}

${EVALUATION}

async fn show(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<Evaluation>, StatusCode> {
    let found: Option<Evaluation> =
        sqlx::query_as("select id, school, status, average_tenths from evaluations where id = $1")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    found.map(Json).ok_or(StatusCode::NOT_FOUND)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = PgPool::connect(&env::var("DATABASE_URL")?).await?;
    let state = AppState { pool };

    let app = Router::new()
        .route("/evaluations/{id}", get(show))
        .with_state(state);

${SERVE}
}`,
          run: serve([curl('/evaluations/1042'), curl('/evaluations/1043'), curl('/evaluations/9999')]),
          after: [
            '`found.map(Json)` wraps the evaluation in `Json` if there is one: a function, `Json`, used where a closure is expected, as `map(normalise)` was in csv2json. Then `ok_or` turns `None` into the `404`.',
            '`map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)` throws the database error away, so nobody would ever know what went wrong. That is [the errors lesson](L#32): an error type that logs the detail and answers `500`.',
            '`average_tenths` is `null` for the pending evaluation: an `Option` field serialises `None` as JSON `null`.',
          ],
        },
      ],
    },
    {
      title: '2. Why cloning the state is cheap',
      blocks: [
        {
          text: [
            'Cloning `AppState` for every request sounds expensive. It is not, because of what is inside. A `PgPool` is a handle: a pointer to the real pool, shared by every clone. The same is true of reqwest’s `Client`. Cloning one copies a pointer and adds one to a counter, the **atomic reference count** that `Arc` stands for (the [rayon lesson](L#19)).',
          ],
          table: [
            ['In AppState', 'A clone copies', 'Shared by all clones'],
            ['`PgPool`', 'a pointer', 'the connections'],
            ['`reqwest::Client`', 'a pointer', 'the connection pool, the settings'],
            ['`Arc<Config>`', 'a pointer', 'the config struct'],
            ['`String`, `Vec<…>` directly', '**all of it**, every request', 'nothing'],
          ],
          after: ['So the rule for `AppState`: handles and `Arc`s, not plain data. Settings that are read-only for the life of the server go in one `Arc<Config>`.'],
        },
      ],
    },
    {
      title: '3. Arc for settings',
      blocks: [
        {
          text: [
            '`Arc::new(config)` puts the config on the heap once; each clone of the state shares it. Inside a handler, `state.config.max_batch` reads through the `Arc` without any special syntax.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          db: SCHEMA,
          code: String.raw`use std::env;
use std::error::Error;
use std::sync::Arc;

use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tokio::net::TcpListener;

struct Config {
    max_page: i64,
}

#[derive(Clone)]
struct AppState {
    pool: PgPool,
    config: Arc<Config>,
}

${EVALUATION}

#[derive(Deserialize)]
struct Filters {
    status: Option<String>,
    limit: Option<i64>,
}

async fn index(
    State(state): State<AppState>,
    Query(filters): Query<Filters>,
) -> Result<Json<Vec<Evaluation>>, StatusCode> {
    let limit = filters.limit.unwrap_or(50).clamp(1, state.config.max_page);
    let rows: Vec<Evaluation> = sqlx::query_as(
        "select id, school, status, average_tenths from evaluations
         where ($1::text is null or status = $1) order by id limit $2",
    )
    .bind(filters.status)
    .bind(limit)
    .fetch_all(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let state = AppState {
        pool: PgPool::connect(&env::var("DATABASE_URL")?).await?,
        config: Arc::new(Config { max_page: 2 }),
    };

    let app = Router::new()
        .route("/evaluations", get(index))
        .with_state(state);

${SERVE}
}`,
          run: serve([curl('/evaluations'), curl('/evaluations?status=pending'), curl('/evaluations?status=pending&limit=1')]),
          after: [
            '`($1::text is null or status = $1)`: one query that filters only when a status is given. Binding `None` sends SQL `NULL`. `max_page` is 2 here so the cap is visible: the first request asked for the default 50 and got 2.',
          ],
        },
      ],
    },
    {
      title: '4. A counter every request can change',
      blocks: [
        {
          text: [
            'State shared by many requests at once can only be changed safely. For a number, an **atomic** integer is the simplest: `fetch_add` increments it as one indivisible step, so two requests adding at the same time both count. It goes in an `Arc` like the config, and needs no `mut`: atomics change through a shared reference by design.',
          ],
          path: 'src/main.rs',
          deps: DEPS.filter(line => !line.startsWith('sqlx ')), // this program does not use sqlx
          code: String.raw`use std::error::Error;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;
use tokio::net::TcpListener;

#[derive(Clone)]
struct AppState {
    batches_received: Arc<AtomicU64>,
}

#[derive(Serialize)]
struct Stats {
    batches_received: u64,
}

async fn receive(State(state): State<AppState>) -> &'static str {
    state.batches_received.fetch_add(1, Ordering::Relaxed);
    "received"
}

async fn stats(State(state): State<AppState>) -> Json<Stats> {
    Json(Stats {
        batches_received: state.batches_received.load(Ordering::Relaxed),
    })
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let state = AppState {
        batches_received: Arc::new(AtomicU64::new(0)),
    };
    let app = Router::new()
        .route("/receive", get(receive))
        .route("/stats", get(stats))
        .with_state(state);

${SERVE}
}`,
          run: serve([curl('/receive'), curl('/receive'), curl('/receive'), curl('/stats')]),
          after: [
            '`Ordering::Relaxed` says the counter does not need to be in step with any other memory, which is true for a statistic. Read it as “just count”.',
            'A counter in memory is lost on restart and is per server: two instances behind a load balancer each have their own. Anything that must survive, or be the same everywhere, goes in the database. That is why the service’s batches will live in a table, not in a `HashMap` in `AppState`.',
          ],
        },
      ],
    },
  ],
  php: {
    title: 'In Laravel, the container does this',
    blocks: [
      {
        path: 'app/Providers/AppServiceProvider.php (part of register)',
        lang: 'php',
        lint: true,
        code: String.raw`<?php

use App\Services\Analysis\AnalysisClient;

$this->app->singleton(AnalysisClient::class, fn () => new AnalysisClient(
    baseUrl: config('services.analysis.url'),
    timeout: (int) config('services.analysis.timeout', 10),
));

// …and any controller can then ask for it:
// public function show(AnalysisClient $client, int $id) { … }`,
        after: [
          'Same idea, built once and handed out. The differences: Laravel’s container resolves anything by type at runtime, while axum’s state is one struct the compiler checks, so a handler asking for something that is not in it does not compile. And a PHP request starts from scratch each time, so “shared state” means the cache or the database; a Rust service keeps its pool and clients alive between requests, which is where much of its speed comes from.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The axum State docs, and a status summary',
    text: ['Read the [State extractor docs](https://docs.rs/axum/latest/axum/extract/struct.State.html), including “Substates”.'],
    blocks: [
      {
        title: 'Exercise: a status summary',
        text: ['Add `GET /evaluations/summary` returning `{"pending": 2, "analysed": 1}`: one `group by status` query into a `Vec<(String, i64)>`, collected into a `BTreeMap<String, i64>` for the response. Register the route **before** `/evaluations/{id}` and check whether the order matters in axum.'],
      },
      {
        solution: true,
        path: 'src/main.rs',
        deps: DEPS,
        db: SCHEMA,
        code: String.raw`use std::collections::BTreeMap;
use std::env;
use std::error::Error;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use sqlx::PgPool;
use tokio::net::TcpListener;

#[derive(Clone)]
struct AppState {
    pool: PgPool,
}

async fn summary(State(state): State<AppState>) -> Result<Json<BTreeMap<String, i64>>, StatusCode> {
    let rows: Vec<(String, i64)> =
        sqlx::query_as("select status, count(*) from evaluations group by status")
            .fetch_all(&state.pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().collect()))
}

async fn show() -> &'static str {
    "one evaluation"
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let state = AppState {
        pool: PgPool::connect(&env::var("DATABASE_URL")?).await?,
    };
    let app = Router::new()
        .route("/evaluations/{id}", get(show))
        .route("/evaluations/summary", get(summary))
        .with_state(state);

${SERVE}
}`,
        run: serve([curl('/evaluations/summary'), curl('/evaluations/1042')]),
        after: ['The routes are registered the “wrong” way round on purpose, and it does not matter: axum picks the most specific match, so the fixed path `summary` wins over `{id}`. In Laravel, the order of the route file decides, and `/evaluations/{id}` first would swallow `summary`.'],
      },
    ],
  },
  next: 'Tomorrow: one AppError type that turns every failure into the right status and a JSON body, and logs what the client must not see.',
};
