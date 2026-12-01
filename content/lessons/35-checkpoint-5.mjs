// Week 5 · Day 7 · Checkpoint: integration tests for the analysis service with tower's oneshot and
// #[sqlx::test], a route moved behind the key check that a test catches, a permit dropped at once,
// Http::fake on the Laravel side, and the Week 5 exit check.

import { SOURCES as SERVICE, DEPS as SERVICE_DEPS, SCHEMA } from './34-service.mjs';

const DEPS = SERVICE_DEPS.map(line => line.startsWith('sqlx ')
  ? 'sqlx = { version = "0.9.1", features = ["runtime-tokio", "postgres", "macros"] }'
  : line);
const DEV_DEPS = [
  'http-body-util = "0.1.5"',
  'serde_json = "1.0.154"',
  'tower = { version = "0.5.3", features = ["util"] }',
];

// The same tables, without the drop: sqlx runs this in an empty database made for each test.
const FIXTURE = SCHEMA.replace(/^drop table[^\n]*\n/, '');

const TESTS = String.raw`//! The service's HTTP side, tested without a server: each test sends one request straight to the
//! router, against a fresh database that sqlx creates for that test.

use std::sync::Arc;

use analysis_service::analysis::Analyser;
use analysis_service::config::Config;
use analysis_service::{AppState, BATCHES_AT_ONCE, app};
use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::sync::Semaphore;
use tower::ServiceExt;

const KEY: &str = "test-key-0123456789";

/// The router of the real service, with test settings and the test's own database.
fn router(pool: PgPool) -> Router {
    let config = Config {
        address: String::from("127.0.0.1:0"),
        database_url: String::new(),
        // Nothing listens here: a batch the tests create fails in the background, never succeeds.
        analysis_url: String::from("http://127.0.0.1:9/api/analyse"),
        api_key: String::from(KEY),
        concurrency: 1,
    };
    let analyser = Analyser::new(&config.analysis_url).expect("the HTTP client builds");
    app(AppState {
        pool,
        analyser,
        config: Arc::new(config),
        slots: Arc::new(Semaphore::new(BATCHES_AT_ONCE)),
    })
}

/// Sends one request and returns the status and the body as JSON (Null for a body that is not JSON).
async fn send(router: Router, request: Request<Body>) -> (StatusCode, Value) {
    let response = router
        .oneshot(request)
        .await
        .expect("a router always answers");
    let status = response.status();
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body can be read")
        .to_bytes();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

fn post(body: Value) -> Request<Body> {
    Request::post("/batches")
        .header("x-api-key", KEY)
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .expect("a valid request")
}

fn get(uri: &str, key: Option<&str>) -> Request<Body> {
    let mut request = Request::get(uri);
    if let Some(key) = key {
        request = request.header("x-api-key", key);
    }
    request.body(Body::empty()).expect("a valid request")
}

#[sqlx::test(fixtures("schema"))]
async fn health_needs_no_key(pool: PgPool) {
    let (status, _) = send(router(pool), get("/health", None)).await;
    assert_eq!(status, StatusCode::OK);
}

#[sqlx::test(fixtures("schema"))]
async fn batches_need_the_key(pool: PgPool) {
    let (status, body) = send(router(pool.clone()), get("/batches/1", None)).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, json!({"message": "Unauthenticated."}));

    let (status, _) = send(
        router(pool),
        get("/batches/1", Some("wrong-key-0123456789")),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test(fixtures("schema"))]
async fn a_new_batch_is_accepted(pool: PgPool) {
    let (status, body) = send(
        router(pool),
        post(json!({"reference": "test-1", "evaluation_ids": [1043, 1042, 1042]})),
    )
    .await;
    assert_eq!(status, StatusCode::ACCEPTED);
    assert_eq!(body["status"], "queued");
    assert_eq!(body["total"], 2);
}

#[sqlx::test(fixtures("schema"))]
async fn a_retry_returns_the_same_batch(pool: PgPool) {
    let batch = json!({"reference": "test-1", "evaluation_ids": [1042, 1043]});
    let (_, first) = send(router(pool.clone()), post(batch.clone())).await;
    let (status, second) = send(router(pool.clone()), post(batch)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(second["id"], first["id"]);
    let batches: i64 = sqlx::query_scalar("select count(*) from analysis_batches")
        .fetch_one(&pool)
        .await
        .expect("the count query runs");
    assert_eq!(batches, 1);
}

#[sqlx::test(fixtures("schema"))]
async fn a_reference_cannot_be_reused_for_other_ids(pool: PgPool) {
    send(
        router(pool.clone()),
        post(json!({"reference": "test-1", "evaluation_ids": [1042]})),
    )
    .await;
    let (status, _) = send(
        router(pool),
        post(json!({"reference": "test-1", "evaluation_ids": [1046]})),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[sqlx::test(fixtures("schema"))]
async fn an_empty_batch_is_invalid(pool: PgPool) {
    let (status, body) = send(
        router(pool),
        post(json!({"reference": "test-1", "evaluation_ids": []})),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(
        body["errors"]["evaluation_ids"][0],
        "Send between 1 and 500 evaluation ids."
    );
}

#[sqlx::test(fixtures("schema"))]
async fn a_body_that_is_not_json_gets_a_json_answer(pool: PgPool) {
    let request = Request::post("/batches")
        .header("x-api-key", KEY)
        .header("content-type", "application/json")
        .body(Body::from("{\"reference\":"))
        .expect("a valid request");
    let (status, body) = send(router(pool), request).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(body["message"].is_string());
}

#[sqlx::test(fixtures("schema"))]
async fn an_unknown_batch_is_not_found(pool: PgPool) {
    let (status, body) = send(router(pool), get("/batches/99", Some(KEY))).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body, json!({"message": "Batch not found."}));
}`;

const ROUTES = SERVICE['src/routes.rs'];
const TIDY = `    Router::new()
        .route("/health", get(health))
        .route("/batches", post(store))
        .route("/batches/{id}", get(show))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_api_key,
        ))
        .layer(`;
const ORIGINAL = `    Router::new()
        .route("/batches", post(store))
        .route("/batches/{id}", get(show))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_api_key,
        ))
        .route("/health", get(health))
        .layer(`;
if (!ROUTES.includes(ORIGINAL)) throw new Error('35-checkpoint-5: the router in 34-service.mjs changed; update ORIGINAL');
const TIDIED_ROUTES = ROUTES.replace(ORIGINAL, TIDY);

const tests = (routes = ROUTES, extra = {}) => ({
  path: 'tests/api.rs',
  code: TESTS,
  crate: 'analysis-service',
  deps: DEPS,
  devDeps: DEV_DEPS,
  files: { ...SERVICE, 'src/routes.rs': routes, 'tests/fixtures/schema.sql': FIXTURE },
  ...extra,
});

export default {
  description: 'Week 5 checkpoint for Rust beginners coming from PHP: integration tests for an axum service, sending requests straight to the router with tower’s oneshot against a fresh database per test with #[sqlx::test], like Laravel feature tests with RefreshDatabase; a refactor that moves the health check behind the API key, caught by a test; a semaphore permit dropped at once; Http::fake on the Laravel side; and the Week 5 exit check.',
  practiceTime: '1–2 h',
  intro: [
    'The [build day](L#34)’s runs showed the service working. Tests prove it keeps working: after a refactor, a dependency update, or a teammate’s change to the router. In Laravel these are feature tests, `$this->postJson(\'/batches\', […])->assertStatus(202)` against a database that `RefreshDatabase` resets.',
    'Rust has the same, in two pieces. `tower::ServiceExt::oneshot` sends one request straight to the router, with no server and no port. `#[sqlx::test]` gives each test its own fresh database. The tests go in `tests/`, where Cargo compiles them as a separate crate that sees only what `lib.rs` makes public, as an outside caller would.',
  ],
  sections: [
    {
      title: 'Setup',
      blocks: [
        {
          text: ['Two changes to `Cargo.toml`. sqlx needs its `macros` feature for the test attribute, and three crates are needed by the tests only, so they go under `[dev-dependencies]`: they are not built into the service’s binary.'],
          path: 'Cargo.toml (part)',
          lang: 'toml',
          fragment: true,
          code: String.raw`sqlx = { version = "0.9.1", features = ["runtime-tokio", "postgres", "macros"] }

[dev-dependencies]
http-body-util = "0.1.5"
serde_json = "1.0.154"
tower = { version = "0.5.3", features = ["util"] }`,
        },
        {
          text: ['And the tables, in `tests/fixtures/schema.sql`. They are the [build day’s](L#34), without the `drop`:'],
          path: 'tests/fixtures/schema.sql (part)',
          lang: 'sql',
          fragment: true,
          code: `${FIXTURE.split('\n').slice(0, 12).join('\n')}\n-- … answers, analysis_batches and analysis_batch_failures as on the build day, then the five evaluations`,
        },
      ],
    },
    {
      title: '1. One request, no server',
      blocks: [
        {
          text: [
            'The top of the test file builds the real router with `app`, the function `lib.rs` exports, and test settings. The analysis URL points at a port where nothing listens: a batch a test creates is spawned as usual and fails quietly in the background, so no test depends on the analysis API.',
            '`send` is the test’s `postJson`. `router.oneshot(request)` runs the request through every layer and handler and returns the response. `into_body().collect()` reads the whole body (`http-body-util` provides `collect`), and `serde_json` parses it into a `Value`, which can be indexed like a PHP array: `body["errors"]["evaluation_ids"][0]`.',
            '`expect` is the right tool in a test. A test that cannot build its request has failed, and a panic with a clear message is how a Rust test fails; `assert_eq!` panics the same way.',
          ],
          ...tests(ROUTES, { hideCode: false }),
        },
      ],
    },
    {
      title: '2. A fresh database for each test',
      blocks: [
        {
          text: [
            '`#[sqlx::test(fixtures("schema"))]` does what `RefreshDatabase` does, and more strictly. For each test it creates a new database, runs `tests/fixtures/schema.sql` in it, and passes the test a `PgPool` connected to it. Tests run at the same time and never see each other’s batches, so `a_retry_returns_the_same_batch` can count the rows of `analysis_batches` and expect exactly 1.',
            'It reads `DATABASE_URL` to find the server, and needs a user allowed to create databases. A passing test’s database is dropped; a failing test’s database is kept, so you can connect to it and look at what the test left behind.',
          ],
          ...tests(ROUTES, { hideCode: true, test: true }),
          after: [
            'Ten tests: the two unit tests the worker brought, in `process.rs`, and the eight HTTP tests. Each one would have caught a real mistake: a `202` for a retry starts a second batch; a `200` for the same reference with other ids hides a bug in the caller; an HTML or plain-text error breaks Laravel’s `$response->json()`.',
            '`pool.clone()` in a test that sends two requests: each `router(…)` takes a pool, and the clone is a second handle to the same one. `oneshot` uses the router up, so each request gets a fresh router; building one is cheap.',
          ],
        },
      ],
    },
    {
      title: '3. Problem: a tidy-up that locks out the load balancer',
      blocks: [
        {
          text: ['A teammate tidies `app`, putting the public route first because “it reads better”. The service compiles, every batch request still works, and the change looks harmless in review:'],
          path: 'src/routes.rs (part)',
          fragment: true,
          code: `pub fn app(state: AppState) -> Router {\n${TIDY}…`,
        },
        {
          ...tests(TIDIED_ROUTES, { noTrack: true, hideCode: true, test: { exit: 101 } }),
        },
        {
          solution: 'Show what went wrong',
          text: [
            '`route_layer` applies to every route added **before** it. Moving `/health` above it put the health check behind the API key, so the load balancer, which sends no key, gets `401` and takes every copy of the service out of rotation: an outage from a change that touched no logic. A four-line test caught it before the deploy.',
            'The fix is to move `/health` back below `route_layer`. If the order feels fragile, make it explicit: build the protected routes as their own `Router` with the layer, and `.merge()` the public ones into it, so the position of a line no longer decides who needs a key.',
          ],
        },
      ],
    },
    {
      title: '4. Problem: a limit that does not limit',
      blocks: [
        {
          text: ['Someone shortens the start of `process::run`. It compiles without a warning, and every test still passes:'],
          path: 'src/process.rs (part)',
          fragment: true,
          code: String.raw`pub async fn run(state: AppState, batch_id: i64) {
    if state.slots.acquire().await.is_err() {
        error!(batch_id, "the batch queue is closed");
        return;
    }`,
        },
        {
          solution: 'Show what went wrong',
          text: [
            '`acquire()` returns the permit, and the permit is the slot: the slot is free again as soon as the permit is dropped. Here the permit is a temporary inside the `if` condition, so it is dropped at the end of that line. Every batch takes a slot and gives it back at once, and ten clicks run ten batches together, 80 calls to the analysis API instead of 16.',
            'That is why the build day wrote `let Ok(_slot) = … else`: a named binding lives until the end of the function. `_slot` works and `_` does not, because `_` is not a name: `let _ = …` drops the value immediately, the same trap as the [Week 4 checkpoint](L#28)’s future that was never awaited.',
            'No test here catches it, and that is the second lesson: tests check what a request answers, not how much load the service puts on another system. Limits like this one are checked by reading the code, or by a load test against a fake API that counts the calls it receives at the same time.',
          ],
        },
      ],
    },
    {
      title: '5. The Laravel side: Http::fake',
      blocks: [
        {
          text: ['The Laravel half gets its tests in Laravel, with the controller registered as `Route::post(\'/evaluations/analyse\', AnalyseNowController::class)`. `Http::fake` replaces the service with fixed answers, so the controller’s choices are tested without the service running:'],
          path: 'tests/Feature/AnalyseNowTest.php',
          lang: 'php',
          lint: true,
          code: String.raw`<?php

namespace Tests\Feature;

use App\Jobs\WatchAnalysisBatch;
use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class AnalyseNowTest extends TestCase
{
    public function test_a_batch_is_sent_and_watched(): void
    {
        Queue::fake();
        Http::fake(['*/batches' => Http::response(['id' => 7, 'reference' => 'dashboard-x', 'status' => 'queued',
            'total' => 2, 'analysed' => 0, 'failed' => 0, 'error' => null, 'failures' => []], 202)]);

        $this->actingAs(User::factory()->create())
            ->postJson('/evaluations/analyse', ['evaluation_ids' => [1042, 1043]])
            ->assertStatus(202)
            ->assertJson(['batch' => 7, 'status' => 'queued']);

        Http::assertSent(fn (Request $request): bool => $request->hasHeader('X-Api-Key')
            && str_starts_with($request['reference'], 'dashboard-')
            && $request['evaluation_ids'] === [1042, 1043]);
        Queue::assertPushed(WatchAnalysisBatch::class, fn (WatchAnalysisBatch $job): bool => $job->batchId === 7);
    }

    public function test_the_user_is_told_when_the_service_is_down(): void
    {
        Queue::fake();
        Http::fake(['*/batches' => Http::response(['message' => 'The service is temporarily unavailable. Try again shortly.'], 503)]);

        $this->actingAs(User::factory()->create())
            ->postJson('/evaluations/analyse', ['evaluation_ids' => [1042]])
            ->assertStatus(503);

        Http::assertSentCount(3);   // the client retried a 503 three times, with the same reference
        Queue::assertNothingPushed();
    }
}`,
          after: ['The second test checks the retry rule from the Laravel side: three attempts for a `503`. Together with the Rust test `a_retry_returns_the_same_batch`, the two halves prove the promise Omar asked for: a retried click never starts a second batch.'],
        },
      ],
    },
    {
      title: 'The Week 5 exit check',
      blocks: [
        {
          text: ['The week’s goal was a Rust HTTP service a Laravel app can rely on. It is reached when each line holds on your machine:'],
          table: [
            ['Check', 'How'],
            ['`POST /batches` answers `202` at once, and the batch is `done` a moment later', 'The build day’s first run, with the fixture API or your own'],
            ['A retried POST returns the same batch with `200`, and only one batch exists', '`a_retry_returns_the_same_batch`'],
            ['Every error is JSON with a `message`, and a 422 has Laravel’s `errors` map', 'The tests for 400, 401, 404, 409 and 422'],
            ['A database error shows the client `Server Error` and logs the cause', 'The [errors lesson](L#32)’s missing-column request'],
            ['The analysis API down: the batch is `failed` with a clear message, nothing saved', 'Point `ANALYSIS_URL` at a closed port'],
            ['A batch cut off by a stop is resumed at the next start', 'Stop the service with Ctrl-C mid-batch, start it again'],
            ['`/health` answers without a key; everything else needs one', '`health_needs_no_key`, `batches_need_the_key`'],
            ['`cargo test`, `cargo clippy --all-targets` and `cargo fmt --check` are clean', 'Run them before every push, or in CI'],
            ['The Laravel side: the controller and the poll job tested with `Http::fake` and `Queue::fake`', 'Run them in your Laravel app'],
          ],
        },
      ],
    },
  ],
  php: {
    title: 'Laravel feature tests and these tests',
    blocks: [
      {
        table: [
          ['', 'Laravel', 'Rust'],
          ['Send a request without a server', '`$this->postJson(…)`', '`router.oneshot(request)`'],
          ['A clean database', '`RefreshDatabase` (a transaction per test, rolled back)', '`#[sqlx::test]` (a new database per test, dropped)'],
          ['Check the answer', '`->assertStatus(202)->assertJson([…])`', '`assert_eq!(status, …)`, `body["status"]`'],
          ['Fake an outside API', '`Http::fake()`', 'Point the URL at a port nothing listens on, or run a small fake server'],
          ['Where the tests live', '`tests/Feature`', '`tests/`, a separate crate that sees only the public API'],
        ],
        after: ['One honest difference: `RefreshDatabase` wraps each test in a transaction, so it cannot test code that runs in another connection, like the service’s background batch. A database per test has no such limit, which is why it fits a service that works after the response.'],
      },
    ],
  },
  practice: {
    summary: 'Two more tests',
    blocks: [
      {
        title: 'Exercise 1: the batch finishes',
        text: ['Write a test that posts a batch with the analysis URL pointed at the fixture API (`http://127.0.0.1:8000/api/analyse`, started with `node build/fixtures/api.mjs` from this site’s repository), then polls `GET /batches/{id}` every 100 ms, up to 50 times, until the status is `done`, and checks `analysed`. A loop with `tokio::time::sleep`, not one long sleep: the test is as fast as the service.'],
      },
      {
        title: 'Exercise 2: protected and public routes, merged',
        text: ['Rewrite `app` as problem 3’s answer suggests: a `protected` router with the two batch routes and the key check as `.layer`, a `public` router with `/health`, and `protected.merge(public)`. Run the tests: they are the proof that the rewrite changed nothing.'],
      },
    ],
  },
  next: 'Next: put the service next to your own Laravel app, behind the same Http client, and keep the tests running in CI. The Book’s chapters 16 (concurrency) and 17 (async) go deeper into what this week used.',
};
