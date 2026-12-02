// Week 6 · Day 3 · Models and migrations in Laravel Rust: make:migration and a Rust migration, a #[model],
// create! in a seeder, route model binding, typed queries the compiler checks, a relationship loaded with
// `with`, and the analysis batch stored for real with a JSON column.

const M_EVALUATIONS = String.raw`use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("evaluations", |table| {
            table.id();
            table.string("school");
            table.string("status").length(20).default("pending");
            table.integer("average_tenths").nullable();
            table.timestamps();
        })
        .await
}`;
const M_ANSWERS = String.raw`use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("answers", |table| {
            table.id();
            table.foreign_id("evaluation_id").constrained();
            table.string("question").length(20);
            table.small_integer("score");
            table.text("comment").nullable();
            table.timestamps();
        })
        .await
}`;
const M_BATCHES = String.raw`use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("analysis_batches", |table| {
            table.id();
            table.string("reference").length(100).unique();
            table.string("status").length(20).default("queued");
            table.jsonb("evaluation_ids");
            table.timestamps();
        })
        .await
}`;
const EVALUATION_MODEL = String.raw`use laravel::model::model;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// Where an evaluation is in the analysis.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Pending,
    Analysed,
}

#[model]
pub struct Evaluation {
    pub id: i64,
    pub school: String,
    #[default]
    pub status: Status,
    pub average_tenths: Option<i32>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}`;
const EVALUATION_MODEL_ANSWERS = String.raw`use laravel::model::{HasMany, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Answer;

/// Where an evaluation is in the analysis.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Pending,
    Analysed,
}

#[model]
pub struct Evaluation {
    pub id: i64,
    pub school: String,
    #[default]
    pub status: Status,
    pub average_tenths: Option<i32>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    pub answers: HasMany<Answer>,
}`;
const ANSWER_MODEL = String.raw`use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::Evaluation;

#[model]
pub struct Answer {
    pub id: i64,
    pub evaluation_id: i64,
    pub question: String,
    pub score: i16,
    pub comment: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub evaluation: BelongsTo<Evaluation>,
}`;
const BATCH_MODEL = String.raw`use laravel::db::Json;
use laravel::model::model;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// Where a batch is: queued until a worker takes it, then done or failed.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BatchStatus {
    Queued,
    Running,
    Done,
    Failed,
}

#[model]
pub struct AnalysisBatch {
    pub id: i64,
    pub reference: String,
    #[default]
    pub status: BatchStatus,
    pub evaluation_ids: Json<Vec<i64>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}`;
const MODELS = String.raw`mod evaluation;
mod user;

pub use evaluation::{Evaluation, Status};
pub use user::{User, UserFactory};`;
const MODELS_ANSWERS = String.raw`mod answer;
mod evaluation;
mod user;

pub use answer::Answer;
pub use evaluation::{Evaluation, Status};
pub use user::{User, UserFactory};`;
const MODELS_BATCH = String.raw`mod analysis_batch;
mod answer;
mod evaluation;
mod user;

pub use analysis_batch::{AnalysisBatch, BatchStatus};
pub use answer::Answer;
pub use evaluation::{Evaluation, Status};
pub use user::{User, UserFactory};`;
const SEEDER = String.raw`use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Evaluation, User};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    create!(User::factory() {
        name: "Test User",
        email: "test@example.com",
    })
    .await?;

    create!(Evaluation {
        school: "Alexandria STEM"
    })
    .await?;
    create!(Evaluation {
        school: "Cairo Language School"
    })
    .await?;

    Ok(())
}`;
const SEEDER_ANSWERS = String.raw`use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Answer, Evaluation, User};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    create!(User::factory() {
        name: "Test User",
        email: "test@example.com",
    })
    .await?;

    let stem = create!(Evaluation {
        school: "Alexandria STEM"
    })
    .await?;
    create!(Answer {
        evaluation: &stem,
        question: "Q1",
        score: 5_i16,
        comment: "Clear explanations"
    })
    .await?;
    create!(Answer {
        evaluation: &stem,
        question: "Q2",
        score: 4_i16
    })
    .await?;
    create!(Evaluation {
        school: "Cairo Language School"
    })
    .await?;

    Ok(())
}`;
const HANDLERS_SHOW = String.raw`use laravel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::models::Evaluation;

/// The formats an evaluation can be exported in. Any other value in the URI is a 404.
#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Csv,
    Xlsx,
}

#[derive(Serialize)]
pub struct Export {
    evaluation: i64,
    format: Format,
    url: String,
}

pub async fn export(Params((id, format)): Params<(i64, Format)>) -> Json<Export> {
    let extension = match format {
        Format::Csv => "csv",
        Format::Xlsx => "xlsx",
    };
    Json(Export {
        evaluation: id,
        format,
        url: format!("/exports/evaluation-{id}.{extension}"),
    })
}

/// One evaluation, found by the {evaluation} in the URI. An unknown id is a 404 before this runs.
pub async fn show(evaluation: Evaluation) -> Json<Evaluation> {
    Json(evaluation)
}`;
const HANDLERS_PENDING = String.raw`use laravel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::models::{Evaluation, Status};

/// The formats an evaluation can be exported in. Any other value in the URI is a 404.
#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Csv,
    Xlsx,
}

#[derive(Serialize)]
pub struct Export {
    evaluation: i64,
    format: Format,
    url: String,
}

pub async fn export(Params((id, format)): Params<(i64, Format)>) -> Json<Export> {
    let extension = match format {
        Format::Csv => "csv",
        Format::Xlsx => "xlsx",
    };
    Json(Export {
        evaluation: id,
        format,
        url: format!("/exports/evaluation-{id}.{extension}"),
    })
}

/// One evaluation, found by the {evaluation} in the URI. An unknown id is a 404 before this runs.
pub async fn show(evaluation: Evaluation) -> Json<Evaluation> {
    Json(evaluation)
}

/// Every evaluation still waiting for the analysis, oldest first.
pub async fn pending() -> laravel::Result<Json<Vec<Evaluation>>> {
    let evaluations = Evaluation::query()
        .filter(Evaluation::status.eq(Status::Pending))
        .order_by(Evaluation::id)
        .get()
        .await?;
    Ok(Json(evaluations))
}`;
const HANDLERS_ANSWERS = String.raw`use laravel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::models::{Evaluation, Status};

/// The formats an evaluation can be exported in. Any other value in the URI is a 404.
#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Csv,
    Xlsx,
}

#[derive(Serialize)]
pub struct Export {
    evaluation: i64,
    format: Format,
    url: String,
}

pub async fn export(Params((id, format)): Params<(i64, Format)>) -> Json<Export> {
    let extension = match format {
        Format::Csv => "csv",
        Format::Xlsx => "xlsx",
    };
    Json(Export {
        evaluation: id,
        format,
        url: format!("/exports/evaluation-{id}.{extension}"),
    })
}

/// One evaluation, found by the {evaluation} in the URI. An unknown id is a 404 before this runs.
pub async fn show(evaluation: Evaluation) -> Json<Evaluation> {
    Json(evaluation)
}

/// Every evaluation still waiting for the analysis, oldest first.
pub async fn pending() -> laravel::Result<Json<Vec<Evaluation>>> {
    let evaluations = Evaluation::query()
        .filter(Evaluation::status.eq(Status::Pending))
        .order_by(Evaluation::id)
        .get()
        .await?;
    Ok(Json(evaluations))
}

/// One evaluation with its answers, in two queries whatever the number of answers.
pub async fn with_answers(Params(id): Params<i64>) -> laravel::Result<Json<Evaluation>> {
    let evaluation = Evaluation::query().with(Evaluation::answers).find_or_fail(id).await?;
    Ok(Json(evaluation))
}`;
const API_SHOW = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::{batches, evaluations};

/// What /api/status reports, for Laravel's health checks and for people.
#[derive(Serialize)]
struct Status {
    service: &'static str,
    laravel: &'static str,
}

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/status", async || {
        Json(Status {
            service: "nordic",
            laravel: laravel::VERSION,
        })
    });
    route.get("/evaluations/{evaluation}", evaluations::show);
    route.get("/evaluations/{evaluation}/export/{format}", evaluations::export);
    route.post("/batches", batches::store);

    route.fallback(async || laravel::abort(404));
}`;
const API_PENDING = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::{batches, evaluations};

/// What /api/status reports, for Laravel's health checks and for people.
#[derive(Serialize)]
struct Status {
    service: &'static str,
    laravel: &'static str,
}

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/status", async || {
        Json(Status {
            service: "nordic",
            laravel: laravel::VERSION,
        })
    });
    route.get("/evaluations/pending", evaluations::pending);
    route.get("/evaluations/{evaluation}", evaluations::show);
    route.get("/evaluations/{evaluation}/export/{format}", evaluations::export);
    route.post("/batches", batches::store);

    route.fallback(async || laravel::abort(404));
}`;
const API_ANSWERS = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::{batches, evaluations};

/// What /api/status reports, for Laravel's health checks and for people.
#[derive(Serialize)]
struct Status {
    service: &'static str,
    laravel: &'static str,
}

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/status", async || {
        Json(Status {
            service: "nordic",
            laravel: laravel::VERSION,
        })
    });
    route.get("/evaluations/pending", evaluations::pending);
    route.get("/evaluations/{evaluation}", evaluations::show);
    route.get("/evaluations/{evaluation}/answers", evaluations::with_answers);
    route.get("/evaluations/{evaluation}/export/{format}", evaluations::export);
    route.post("/batches", batches::store);

    route.fallback(async || laravel::abort(404));
}`;
const BATCHES = String.raw`use laravel::db::Json as JsonColumn;
use laravel::model::create;
use laravel::prelude::*;

use crate::models::AnalysisBatch;

/// A batch of evaluations to analyse, as Laravel posts it.
#[laravel::input]
#[validate(anyone)]
pub struct NewBatch {
    #[validate(required, max_length(100), unique(AnalysisBatch::reference))]
    reference: String,
    #[validate(required, max_items(500), distinct, each(min_value(1)))]
    evaluation_ids: Vec<i64>,
}

/// Stores the batch as queued. The queue lesson gives it to a worker.
pub async fn store(Valid(batch): Valid<NewBatch>) -> laravel::Result<(StatusCode, Json<AnalysisBatch>)> {
    let evaluation_ids = JsonColumn(batch.evaluation_ids);
    let stored = create!(AnalysisBatch {
        reference: batch.reference,
        evaluation_ids
    })
    .await?;
    Ok((StatusCode::ACCEPTED, Json(stored)))
}`;
const EVALUATIONS_37 = String.raw`use laravel::prelude::*;
use serde::{Deserialize, Serialize};

/// The formats an evaluation can be exported in. Any other value in the URI is a 404.
#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Csv,
    Xlsx,
}

#[derive(Serialize)]
pub struct Export {
    evaluation: i64,
    format: Format,
    url: String,
}

pub async fn export(Params((id, format)): Params<(i64, Format)>) -> Json<Export> {
    let extension = match format {
        Format::Csv => "csv",
        Format::Xlsx => "xlsx",
    };
    Json(Export {
        evaluation: id,
        format,
        url: format!("/exports/evaluation-{id}.{extension}"),
    })
}`;
const API_37 = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::{batches, evaluations};

/// What /api/status reports, for Laravel's health checks and for people.
#[derive(Serialize)]
struct Status {
    service: &'static str,
    laravel: &'static str,
}

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/status", async || {
        Json(Status {
            service: "nordic",
            laravel: laravel::VERSION,
        })
    });
    route.get("/evaluations/{evaluation}/export/{format}", evaluations::export);
    route.post("/batches", batches::store);

    route.fallback(async || laravel::abort(404));
}`;
const BATCHES_37 = String.raw`use laravel::prelude::*;
use serde::Serialize;

/// A batch of evaluations to analyse, as Laravel posts it.
#[laravel::input]
#[validate(anyone)]
pub struct NewBatch {
    #[validate(required, max_length(100))]
    reference: String,
    #[validate(required, max_items(500), distinct, each(min_value(1)))]
    evaluation_ids: Vec<i64>,
}

#[derive(Serialize)]
pub struct Accepted {
    reference: String,
    evaluations: usize,
}

pub async fn store(Valid(batch): Valid<NewBatch>) -> (StatusCode, Json<Accepted>) {
    let accepted = Accepted {
        evaluations: batch.evaluation_ids.len(),
        reference: batch.reference,
    };
    (StatusCode::ACCEPTED, Json(accepted))
}`;

const MODS_HANDLERS = String.raw`pub mod batches;
pub mod evaluations;
pub mod welcome;`;

const MIGRATION_EVALUATIONS = 'database/migrations/2026_12_07_000000_create_evaluations_table.rs';
const MIGRATION_ANSWERS = 'database/migrations/2026_12_07_000001_create_answers_table.rs';
const MIGRATION_BATCHES = 'database/migrations/2026_12_07_000002_create_analysis_batches_table.rs';

// The application after each section: the files of the routes and input lesson, then what each section adds.
const AFTER_37 = {
  'src/http/handlers/evaluations.rs': EVALUATIONS_37,
  'src/http/handlers/batches.rs': BATCHES_37,
  'src/http/handlers/mod.rs': MODS_HANDLERS,
  'src/routes/api.rs': API_37,
};
const S1 = { ...AFTER_37, [MIGRATION_EVALUATIONS]: M_EVALUATIONS };
const S2 = { ...S1, 'src/models/evaluation.rs': EVALUATION_MODEL, 'src/models/mod.rs': MODELS };
const S3 = { ...S2, 'database/seeders/mod.rs': SEEDER };
const S4 = { ...S3, 'src/http/handlers/evaluations.rs': HANDLERS_SHOW, 'src/routes/api.rs': API_SHOW };
const S5 = { ...S4, 'src/http/handlers/evaluations.rs': HANDLERS_PENDING, 'src/routes/api.rs': API_PENDING };
const S6 = {
  ...S5,
  [MIGRATION_ANSWERS]: M_ANSWERS,
  'src/models/answer.rs': ANSWER_MODEL,
  'src/models/evaluation.rs': EVALUATION_MODEL_ANSWERS,
  'src/models/mod.rs': MODELS_ANSWERS,
  'database/seeders/mod.rs': SEEDER_ANSWERS,
  'src/http/handlers/evaluations.rs': HANDLERS_ANSWERS,
  'src/routes/api.rs': API_ANSWERS,
};
const S7 = {
  ...S6,
  [MIGRATION_BATCHES]: M_BATCHES,
  'src/models/analysis_batch.rs': BATCH_MODEL,
  'src/models/mod.rs': MODELS_BATCH,
  'src/http/handlers/batches.rs': BATCHES,
};

// The application at the end of this lesson, where the next one starts.
export const AFTER_MODELS = S7;

// One file of the application as it stands at a step, built and checked with all the others.
const at = (stage, path, extra = {}) => {
  const files = { ...stage };
  delete files[path];
  return { path, code: stage[path], app: true, crate: 'nordic', files, ...extra };
};
const curl = path => ['-si', `http://127.0.0.1:3000${path}`];
const post = body => ['-si', '-H', 'content-type: application/json', '-d', body, 'http://127.0.0.1:3000/api/batches'];
const seeded = requests => ({ setup: [['migrate', '--seed']], serve: { port: 3000, requests } });

export default {
  description: 'Week 6, Day 3 of Rust for PHP developers: models and migrations in Laravel Rust 0.1.4. make:migration and a migration written in Rust (forward-only, no down), a #[model] with an enum column, create! in a seeder, route model binding, typed queries the compiler checks, a has_many relationship loaded up front with with(), and the analysis batch stored with a JSON column and a unique rule.',
  practiceTime: '45 min',
  intro: [
    'Eloquent in Laravel Rust is a struct with `#[model]` on it. Each field is a column, with the column’s type, so the compiler knows the shape of every row. A query that compares a column with the wrong kind of value, or reads a relationship that was not loaded, is caught before it runs, not when a user opens the page.',
    'This lesson gives the `nordic` application the Week 4 tables, `evaluations` and `answers`, as migrations and models, and stores the batch that [the routes and input lesson](L#37) only validated.',
  ],
  sections: [
    {
      title: '1. A migration',
      blocks: [
        {
          text: [
            '`laravel make:migration` writes a migration file named after the current time, as `php artisan make:migration` does. The name decides the start: `create_evaluations_table` gives a `create("evaluations", …)` with an `id` and timestamps.',
            'The migration is a Rust function. `tx.schema().create(…)` takes the table’s name and a closure that adds the columns, with Laravel’s method names: `id()`, `string`, `integer`, `timestamps()`, and modifiers such as `.nullable()` and `.default(…)`.',
          ],
          ...at(AFTER_37, 'src/routes/api.rs', { hideCode: true, run: { commands: [['make:migration', 'create_evaluations_table']] } }),
        },
        {
          text: ['The file it wrote has only the `id` and the timestamps. With the columns of the Week 4 table filled in, renamed to a fixed date so that every page of this course shows the same name (yours carries the time you ran the command):'],
          ...at(S1, MIGRATION_EVALUATIONS, { run: { commands: [['migrate']] } }),
          after: [
            'The migration runs inside a transaction (`AnyTransaction`) together with its line in the `migrations` table, so on Postgres a migration that fails leaves nothing half-done.',
            'There is no `down()`. Migrations only go forward: to undo a change in a live application you write a new migration that reverses it. Once a migration has run on a shared database, never edit it, because an edited migration does not run again. The `answers` table therefore gets a migration of its own in section 6, not a few more lines in this one.',
          ],
        },
      ],
    },
    {
      title: '2. A model',
      blocks: [
        {
          text: [
            '`#[model]` turns a struct into a model of the table named after it in snake case, plural: `Evaluation` reads and writes `evaluations`. Every column is a field with its Rust type, and a nullable column is an `Option`, so `average_tenths` is `None` until the analysis fills it.',
            '`status` is an enum column: the `Enum` derive stores each variant as its serde name, `"pending"` or `"analysed"`, like a PHP backed enum cast. `#[default]` says the database has a default for it, so creating an evaluation may leave it out.',
          ],
          ...at(S2, 'src/models/evaluation.rs'),
        },
        {
          text: ['Each model is a module of `src/models`, re-exported from its `mod.rs`, so handlers write `use crate::models::Evaluation`:'],
          ...at(S2, 'src/models/mod.rs'),
          after: ['`#[model]` also derives `Clone`, `Debug` and `Serialize`, and gives the struct its query functions: `find`, `query`, `all` and the rest. That is why a field cannot be called `query`.'],
        },
      ],
    },
    {
      title: '3. Creating rows',
      blocks: [
        {
          text: [
            '`create!(Evaluation { school: "Alexandria STEM" })` inserts a row and returns the stored model, with its new `id`, its timestamps and the database default for `status`. The fields left out get their default or `NULL`. It is `Evaluation::create([...])`, checked: a field that is not a column, or a value of the wrong type, does not compile.',
            'Sample rows go in the seeder, as in PHP. `laravel migrate --seed` runs the migrations, then the default seeder:',
          ],
          ...at(S3, 'database/seeders/mod.rs', { run: { commands: [['migrate', '--seed']] } }),
        },
      ],
    },
    {
      title: '4. Route model binding',
      blocks: [
        {
          text: [
            'A handler that takes an `Evaluation` gets the one the URI names. Laravel matches the `{evaluation}` parameter by name, the model’s name in snake case, and loads it by its key. No row with that id, or an id that is not a number, and the request is a `404` before the handler runs. It is `show(Evaluation $evaluation)`, as in PHP.',
          ],
          ...at(S4, 'src/http/handlers/evaluations.rs'),
        },
        {
          ...at(S4, 'src/routes/api.rs', { run: seeded([curl('/api/evaluations/1'), curl('/api/evaluations/99'), curl('/api/evaluations/abc')]) }),
          after: ['`Json(evaluation)` is the whole model, because `#[model]` derived `Serialize`: the enum as its name, timestamps in ISO 8601 UTC. A column that must never leave the server, like the `password` of the skeleton’s `User`, gets `#[serde(skip)]`.'],
        },
      ],
    },
    {
      title: '5. Queries the compiler checks',
      blocks: [
        {
          text: [
            '`Evaluation::query()` starts a query on the table; `filter`, `order_by` and `get` build and run it. `Evaluation::status` is not a string with a column name in it: `#[model]` generated a typed column for every field, so `Evaluation::status.eq(…)` accepts only a `Status`.',
            'Writing `.eq("pending")` instead does not compile: the error reads “a `Status` column can’t be compared with `&str`”. In Eloquent, `where(\'stauts\', \'pending\')` with a typo in the column runs and fails in production; here a wrong column name or a wrong type stops the build.',
          ],
          ...at(S5, 'src/http/handlers/evaluations.rs'),
        },
        {
          ...at(S5, 'src/routes/api.rs', { run: seeded([curl('/api/evaluations/pending')]) }),
          after: [
            '`/evaluations/pending` is registered before `/evaluations/{evaluation}`, but its order does not matter: a fixed segment such as `pending` beats a parameter whichever comes first. The handler returns `laravel::Result<…>` because a query can fail; `?` passes a database error up, and Laravel answers it with a `500` that logs the cause, like [the errors lesson](L#32)’s `AppError`.',
          ],
        },
      ],
    },
    {
      title: '6. A relationship, loaded up front',
      blocks: [
        {
          text: [
            'The `answers` table gets its own migration. `foreign_id("evaluation_id").constrained()` is the same foreign key as in PHP:',
          ],
          ...at(S6, MIGRATION_ANSWERS),
        },
        {
          text: [
            'An `Answer` model with `#[belongs_to]`, and on `Evaluation` a `#[has_many]` field. A relationship field is not a column; it holds the related rows once they are loaded.',
          ],
          ...at(S6, 'src/models/answer.rs'),
        },
        {
          ...at(S6, 'src/models/evaluation.rs'),
        },
        {
          ...at(S6, 'src/models/mod.rs'),
        },
        {
          text: ['The seeder gives the first evaluation two answers. `evaluation: &stem` sets `evaluation_id` from the model:'],
          ...at(S6, 'database/seeders/mod.rs'),
        },
        {
          text: [
            'Relationships are **never lazy-loaded**. There is no `$evaluation->answers` that quietly runs a query; you ask for them with `with(Evaluation::answers)`, and Laravel runs the evaluations query, then one query for the answers of all of them. The N+1 problem that `preventLazyLoading()` warns about in PHP cannot happen.',
          ],
          ...at(S6, 'src/http/handlers/evaluations.rs'),
        },
        {
          ...at(S6, 'src/routes/api.rs', { run: seeded([curl('/api/evaluations/1/answers'), curl('/api/evaluations/1')]) }),
          after: [
            'The first response has `answers`, the second does not: a relationship that was not loaded is left out of the JSON. Reading it in Rust, `evaluation.answers.len()` without `with`, panics with a message naming the missing `with(Evaluation::answers)`, so the mistake shows at the first test, not as a slow page.',
          ],
        },
      ],
    },
    {
      title: '7. The batch, stored',
      blocks: [
        {
          text: ['The batch’s table, with a unique `reference` and the evaluation ids as JSON:'],
          ...at(S7, MIGRATION_BATCHES),
        },
        {
          text: [
            '`Json<Vec<i64>>` is the model’s type for a JSON column holding a list, the `array` cast of PHP. `BatchStatus` is the same kind of enum column as `Status`.',
          ],
          ...at(S7, 'src/models/analysis_batch.rs'),
        },
        {
          ...at(S7, 'src/models/mod.rs'),
        },
        {
          text: [
            '`store` now creates the batch. `unique(AnalysisBatch::reference)` is the `unique:analysis_batches,reference` rule, with a typed column instead of a string. `laravel::db::Json` is imported as `JsonColumn` because the prelude’s `Json` is the response type, and one module cannot use one name for two things.',
          ],
          ...at(S7, 'src/http/handlers/batches.rs', {
            run: {
              setup: [['migrate']],
              serve: {
                port: 3000,
                requests: [
                  post('{"reference": "dashboard-7f3e", "evaluation_ids": [1, 2]}'),
                  post('{"reference": "dashboard-7f3e", "evaluation_ids": [1, 2]}'),
                ],
              },
            },
          }),
          after: [
            'The second post is a `422`: the rule found the reference taken. The rule checks, then the insert runs, so two requests at the same moment could both pass the check; the unique index in the migration is what stops the second one. [The Week 5 service](L#34) answered a repeated reference with the same batch, so that a retried request is safe; the build day of this week brings that back.',
          ],
        },
      ],
    },
  ],
  php: {
    title: 'The same model in Eloquent',
    blocks: [
      {
        path: 'app/Models/Evaluation.php',
        lang: 'php',
        lint: true,
        code: String.raw`<?php

namespace App\Models;

use App\Enums\EvaluationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Evaluation extends Model
{
    protected $fillable = ['school'];

    protected function casts(): array
    {
        return ['status' => EvaluationStatus::class];
    }

    public function answers(): HasMany
    {
        return $this->hasMany(Answer::class);
    }
}`,
        after: [
          'The Eloquent model lists none of its columns: they come from the database at runtime, and `$evaluation->schol` is `null` without a word. The Laravel Rust model lists every column with its type, so the same typo is a compile error, and the JSON a handler sends is the struct, field for field. The price is keeping the struct in step with the migrations, which in PHP the database does for you.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The models, relationships and migrations guides',
    text: ['Read [models](https://laravel.com/rust/docs/models) up to “Updating models”, the “Eager loading” part of [relationships](https://laravel.com/rust/docs/model-relationships), and [migrations](https://laravel.com/rust/docs/migrations). The same files are in the crate’s `docs/` folder.'],
    blocks: [
      {
        title: 'Exercise: the answers of a school',
        text: ['Add `GET /api/schools/{school}/answers`: every answer of every evaluation of that school, in two queries. Load the evaluations with `filter(Evaluation::school.eq(…))` and `with(Evaluation::answers)`, and answer with the evaluations. Then try `Evaluation::school.eq(42)` and read the error.'],
      },
    ],
  },
  next: 'Tomorrow: errors, middleware and the HTTP client. laravel::Result and abort, an API key check, and calling the analysis API with retries.',
};
