// Week 6 · Day 7 · Checkpoint: tests for the Laravel Rust service with #[laravel::test], a fresh database
// per test, client::fake and queue::fake, app.job for one attempt of a job, two mistakes that the tests
// catch, and the Week 6 exit check.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AFTER_SERVICE } from './41-lr-service.mjs';

const TESTS = String.raw`//! The batch API from the outside: each test gets a fresh application and a fresh database, and
//! the analysis API is faked, so no test touches the network.

use app::jobs::AnalyseBatch;
use app::models::{AnalysisBatch, Answer, Evaluation};
use laravel::http::client;
use laravel::model::create;
use laravel::queue;
use laravel::testing::prelude::*;

const KEY: &str = "test-key-0123456789";

/// One evaluation with a comment, the smallest batch that has something to analyse.
async fn an_evaluation() -> laravel::Result<Evaluation> {
    let evaluation = create!(Evaluation {
        school: "Alexandria STEM"
    })
    .await?;
    create!(Answer {
        evaluation: &evaluation,
        question: "Q1",
        score: 5_i16,
        comment: "Clear explanations"
    })
    .await?;
    Ok(evaluation)
}

#[laravel::test]
async fn batches_need_the_key(app: Application) {
    app.post("/api/batches")
        .json(json!({ "reference": "a", "evaluation_ids": [1] }))
        .await
        .assert_status(401);
    app.get("/api/status").await.assert_ok();
}

#[laravel::test]
async fn a_new_batch_is_queued_once(app: Application) {
    let queue = queue::fake();
    let batch = json!({ "reference": "dashboard-1", "evaluation_ids": [2, 1, 1] });

    app.post("/api/batches")
        .header("x-api-key", KEY)
        .json(batch.clone())
        .await
        .assert_accepted();
    app.post("/api/batches")
        .header("x-api-key", KEY)
        .json(batch)
        .await
        .assert_ok();

    app.assert_database_count("analysis_batches", 1).await;
    app.assert_database_has(
        "analysis_batches",
        json!({ "reference": "dashboard-1", "status": "queued" }),
    )
    .await;
    // The retry pushed a second job for the still-queued batch: two jobs, one batch.
    queue.assert_pushed_times::<AnalyseBatch>(2);
}

#[laravel::test]
async fn a_reference_cannot_be_reused_for_other_ids(app: Application) {
    let _queue = queue::fake();
    app.post("/api/batches")
        .header("x-api-key", KEY)
        .json(json!({ "reference": "r", "evaluation_ids": [1] }))
        .await;

    app.post("/api/batches")
        .header("x-api-key", KEY)
        .json(json!({ "reference": "r", "evaluation_ids": [2] }))
        .await
        .assert_status(409)
        .assert_json(json!({ "message": "This reference was already used for other evaluations." }));
}

#[laravel::test]
async fn an_empty_batch_is_invalid(app: Application) {
    app.post("/api/batches")
        .header("x-api-key", KEY)
        .json(json!({ "reference": "r", "evaluation_ids": [] }))
        .await
        .assert_unprocessable()
        .assert_json_path("errors.evaluation_ids.0", "The evaluation ids field is required.");
}

#[laravel::test]
async fn the_job_saves_results_and_failures(app: Application) -> laravel::Result<()> {
    let http = client::fake().with(
        "analysis.test/*",
        json!({ "evaluation_id": 1, "positive": 1, "negative": 0, "neutral": 0 }),
    );
    let evaluation = an_evaluation().await?;
    let batch = create!(AnalysisBatch {
        reference: "b",
        evaluation_ids: laravel::db::Json(vec![evaluation.id, 99])
    })
    .await?;

    app.job(AnalyseBatch { batch_id: batch.id }).await.assert_succeeded();

    app.assert_database_has(
        "analysis_batches",
        json!({ "id": batch.id, "status": "done", "analysed": 1, "failed": 1 }),
    )
    .await;
    app.assert_database_has(
        "evaluations",
        json!({ "id": evaluation.id, "status": "analysed", "positive": 1 }),
    )
    .await;
    app.assert_database_has(
        "analysis_batch_failures",
        json!({ "evaluation_id": 99, "retryable": false }),
    )
    .await;
    http.assert_sent_count(1);
    Ok(())
}

#[laravel::test]
async fn an_unreachable_api_saves_nothing(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with("analysis.test/*", client::failed_connection());
    let evaluation = an_evaluation().await?;
    let batch = create!(AnalysisBatch {
        reference: "c",
        evaluation_ids: laravel::db::Json(vec![evaluation.id])
    })
    .await?;

    app.job(AnalyseBatch { batch_id: batch.id }).await.assert_failed();

    app.assert_database_empty("analysis_batch_failures").await;
    app.assert_database_has("evaluations", json!({ "id": evaluation.id, "status": "pending" }))
        .await;
    Ok(())
}

#[laravel::test]
async fn running_the_job_twice_changes_nothing(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with(
        "analysis.test/*",
        json!({ "evaluation_id": 1, "positive": 1, "negative": 0, "neutral": 0 }),
    );
    let evaluation = an_evaluation().await?;
    let batch = create!(AnalysisBatch {
        reference: "d",
        evaluation_ids: laravel::db::Json(vec![evaluation.id, 99])
    })
    .await?;

    app.job(AnalyseBatch { batch_id: batch.id }).await.assert_succeeded();
    app.job(AnalyseBatch { batch_id: batch.id }).await.assert_succeeded();

    app.assert_database_count("analysis_batch_failures", 1).await;
    Ok(())
}`;

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'build', 'fixtures', 'laravel-app');
// The skeleton's test settings, with the two required variables given test values.
const TESTING = readFileSync(join(APP, 'src', 'testing.rs'), 'utf8').replace(
  '            ("QUEUE_CONNECTION", "sync"),\n',
  '            ("QUEUE_CONNECTION", "sync"),\n            ("SERVICE_API_KEY", "test-key-0123456789"),\n            ("ANALYSIS_URL", "http://analysis.test/api/analyse"),\n',
).replace(/\n$/, '');
if (!TESTING.includes('ANALYSIS_URL')) throw new Error('42-checkpoint-6: the skeleton testing.rs changed');
const JOB = AFTER_SERVICE['src/jobs/analyse_batch.rs'];
const SKIP = `        // A second job for the same batch (see the store handler) finds it finished and stops.
        if matches!(batch.status, BatchStatus::Done | BatchStatus::Failed) {
            return Ok(());
        }
`;
if (!JOB.includes(SKIP)) throw new Error('42-checkpoint-6: the job in 41-lr-service.mjs changed; update SKIP');
const JOB_WITHOUT_SKIP = JOB.replace(SKIP, '');

const NO_FAKE_LINE = '    let queue = queue::fake();\n    let batch = json!';
const NO_FAKE_ASSERT = '    // The retry pushed a second job for the still-queued batch: two jobs, one batch.\n    queue.assert_pushed_times::<AnalyseBatch>(2);\n';
if (!TESTS.includes(NO_FAKE_LINE) || !TESTS.includes(NO_FAKE_ASSERT)) throw new Error('42-checkpoint-6: the queue test changed; update NO_FAKE_*');
const TESTS_WITHOUT_FAKE = TESTS.replace(NO_FAKE_LINE, '    let batch = json!').replace(NO_FAKE_ASSERT, '');

const S1 = { ...AFTER_SERVICE, 'src/testing.rs': TESTING, 'tests/batches.rs': TESTS };

const at = (stage, path, extra = {}) => {
  const files = { ...stage };
  delete files[path];
  return { path, code: stage[path], app: true, crate: 'nordic', files, ...extra };
};

export default {
  description: 'Week 6 checkpoint for PHP developers learning Rust: tests for a Laravel Rust 0.1.4 service. #[laravel::test] with a fresh database per test, app.post(…).json(…) and assert_json like a Laravel feature test, client::fake and queue::fake, app.job for one attempt of a queued job, database assertions, two mistakes the tests catch, and the Week 6 exit check.',
  practiceTime: '1–2 h',
  intro: [
    'The tests of [the Week 5 checkpoint](L#35) built the router by hand, sent requests with `oneshot` and read the bodies with `http-body-util`. A Laravel developer would recognise none of it. The tests here read like a feature test in `tests/Feature`, because Laravel Rust ships the same helpers: `$this->postJson()`, `Http::fake()`, `Queue::fake()`, `assertDatabaseHas`.',
  ],
  sections: [
    {
      title: '1. The test settings',
      blocks: [
        {
          text: [
            '`src/testing.rs` is where the tests’ application is built: the skeleton’s `.env` overrides, and `refresh_database()`, which gives each test a database of its own, migrated from scratch. The `QUEUE_CONNECTION=sync` override means a dispatched job runs at once, inside the test.',
            'The two required variables get test values here, so the tests run with no `.env` at all, as in CI. `analysis.test` is a domain that never resolves: a request the tests forgot to fake fails instead of reaching a real API.',
          ],
          ...at(S1, 'src/testing.rs'),
        },
      ],
    },
    {
      title: '2. The tests',
      blocks: [
        {
          text: [
            '`#[laravel::test]` with an `app: Application` argument gets a fresh application. `app.post(uri).header(…).json(…).await` sends a request through every middleware and handler without a server, and returns a response with assertions: `assert_accepted`, `assert_status(409)`, `assert_json` for a partial match, `assert_json_path` for one value.',
            '`queue::fake()` records dispatched jobs instead of running them, and `client::fake().with(pattern, response)` answers outgoing HTTP calls, `client::failed_connection()` included. Both stay active until their handle is dropped, which is why the handles are kept in variables, `_queue` and `_http` when nothing asserts on them.',
            '`app.job(AnalyseBatch { … })` runs one attempt of a job, with no worker and no retries, and `assert_succeeded` or `assert_failed` checks the outcome. `app.assert_database_has(table, columns)` reads the table, as `assertDatabaseHas` does.',
          ],
          ...at(S1, 'tests/batches.rs'),
        },
        {
          ...at(S1, 'tests/batches.rs', { hideCode: true, test: true }),
          after: [
            'Nine tests: the skeleton’s two (the version route and the welcome page) and the seven above, each against its own database, in a fraction of a second. Each one guards a promise of the build day: the key, the retry that returns the same batch, the `409`, the Laravel-shaped `422`, results and failures saved together, nothing saved when the API is down, and a second run that changes nothing.',
          ],
        },
      ],
    },
    {
      title: '3. Problem: a refactor drops one early return',
      blocks: [
        {
          text: ['A teammate shortens the job: the batch is set to `running` right away, so the check for a finished batch looks redundant, and the four lines go. Everything compiles, and the batch still ends `done`:'],
          path: 'src/jobs/analyse_batch.rs (part)',
          fragment: true,
          code: String.raw`        let mut batch = AnalysisBatch::find_or_fail(self.batch_id).await?;
        update!(batch { status: BatchStatus::Running }).await?;`,
        },
        {
          ...at({ ...S1, 'src/jobs/analyse_batch.rs': JOB_WITHOUT_SKIP }, 'tests/batches.rs', { hideCode: true, noTrack: true, test: { exit: 101 } }),
        },
        {
          solution: 'Show what went wrong',
          text: [
            'The second run of the job analysed the batch again and inserted its failure a second time: two rows for one failed evaluation. The batch can be run twice for ordinary reasons: the store handler pushes a second job when a retried request finds the batch still `queued`, and a worker that dies mid-job leaves the job for the next worker. The early return is what makes either harmless.',
            'The test `running_the_job_twice_changes_nothing` exists for exactly this: a promise that is not obvious from the code, written down where a refactor cannot quietly break it. Put the four lines back.',
          ],
        },
      ],
    },
    {
      title: '4. Problem: a test without its fake',
      blocks: [
        {
          text: ['Someone copies `a_new_batch_is_queued_once` and leaves out `queue::fake()`, since the test does not assert on jobs any more:'],
          ...at({ ...S1, 'tests/batches.rs': TESTS_WITHOUT_FAKE }, 'tests/batches.rs', { hideCode: true, noTrack: true, test: { args: ['--test', 'batches', 'a_new_batch'], exit: 101 } }),
        },
        {
          solution: 'Show what went wrong',
          text: [
            'Without the fake, the test’s `sync` queue ran the job inside the `POST` request. Evaluations 1 and 2 do not exist in the test’s empty database, so the job saved two failures and marked the batch `done` before the response was even sent; the assertion expected `queued` and found `done`.',
            'The failure message shows the row it found, which points straight at the cause. The fix is the fake. The lesson is general: in tests, a job dispatched without `queue::fake()` runs, with all its side effects, as `Queue::fake()` prevents in PHP. A test that does not fake the queue is a test of the job too, whether you meant it or not.',
          ],
        },
      ],
    },
    {
      title: 'The Week 6 exit check',
      blocks: [
        {
          text: ['The week’s goal was to build a real service the Laravel Rust way and to know when to choose it. It is reached when each line holds on your machine:'],
          table: [
            ['Check', 'How'],
            ['`laravel new --rust`, `migrate`, `dev`, `route:list` work, and you can find each folder’s PHP counterpart', '[The install lesson](L#36)'],
            ['Input is a struct with its rules; a route parameter’s type is its constraint', '`an_empty_batch_is_invalid`, and `/api/evaluations/abc` answers `404`'],
            ['Models with typed columns; relationships loaded with `with`', '[The models lesson](L#38), and the `with(AnalysisBatch::failures)` of `show`'],
            ['The application refuses to start without its required settings', '`laravel migrate` with no `SERVICE_API_KEY`'],
            ['A retried POST returns the same batch, even at the same moment', '`a_new_batch_is_queued_once`, and the five parallel requests of the build day'],
            ['Results all or nothing; the API down means a retry, not a half-saved batch', '`the_job_saves_results_and_failures`, `an_unreachable_api_saves_nothing`'],
            ['A job is safe to run twice', '`running_the_job_twice_changes_nothing`'],
            ['`cargo test`, `cargo clippy --all-targets` and `cargo fmt --check` are clean', 'Before every push, or in CI'],
            ['The PHP Laravel client of Week 5 talks to the new service unchanged', 'Its `Http::fake` tests from [the Week 5 checkpoint](L#35), and one real call'],
          ],
        },
      ],
    },
  ],
  php: {
    title: 'A Laravel feature test, and this one',
    blocks: [
      {
        table: [
          ['PHP Laravel', 'Laravel Rust'],
          ['`use RefreshDatabase;`', '`.refresh_database()` in `src/testing.rs`: a new database per test, so tests run in parallel'],
          ['`$this->withHeader(…)->postJson(…)`', '`app.post(…).header(…).json(…).await`'],
          ['`->assertStatus(409)->assertJson([…])`', '`.assert_status(409).assert_json(json!({…}))`'],
          ['`Http::fake([…])`, `Queue::fake()`', '`client::fake().with(…)`, `queue::fake()`, kept alive by their handle'],
          ['`(new AnalyseBatch(1))->handle(…)`', '`app.job(AnalyseBatch { batch_id }).await.assert_succeeded()`'],
          ['`$this->assertDatabaseHas(…)`', '`app.assert_database_has(…).await`'],
        ],
        after: ['Almost a translation, which is the point of the framework. One difference matters: `RefreshDatabase` rolls back a transaction per test, so code that commits its own transaction, like this job, is awkward to test with it; a database per test has no such limit.'],
      },
    ],
  },
  practice: {
    summary: 'The testing guide, and two more tests',
    text: ['Read [testing](https://laravel.com/rust/docs/testing), and the “Testing” parts of [queues](https://laravel.com/rust/docs/queues) and [the HTTP client](https://laravel.com/rust/docs/http-client).'],
    blocks: [
      {
        title: 'Exercise 1: one evaluation fails, one succeeds',
        text: ['Fake the analysis API with `client::sequence()`: one success, then `client::failed_connection()` for every later call (`when_empty`). With two evaluations, the batch must be `done` with one analysed and one failure with `retryable: true`.'],
      },
      {
        title: 'Exercise 2: the failed hook',
        text: ['`app.job` runs one attempt and never calls `failed`. Write a test that calls the hook’s effect another way: create a `running` batch, run the job three times with `attempt(n)` against a failing API, and decide what the test can and cannot prove about the hook. Then read the queues guide on `assert_failed`.'],
      },
    ],
  },
  next: 'Next: what this week left out is in the crate’s own `docs/` folder, matched to the version you installed: authentication, mail, the scheduler and durable workflows.',
};
