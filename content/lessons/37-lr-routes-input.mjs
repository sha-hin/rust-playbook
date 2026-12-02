// Week 6 · Day 2 · Routes, handlers and typed input in Laravel Rust: handler modules, Params with a
// tuple and an enum (a bad value is a 404), #[laravel::input] with #[validate] rules, Valid<T>,
// who may submit, and the 422 Laravel's PHP client already reads.

const EVALUATIONS = String.raw`use laravel::prelude::*;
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

const BATCHES = String.raw`use laravel::prelude::*;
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

const API_EXPORT = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::evaluations;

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

    route.fallback(async || laravel::abort(404));
}`;

const API = String.raw`use laravel::prelude::*;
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

const MODS_EXPORT = String.raw`pub mod evaluations;
pub mod welcome;`;
const MODS = String.raw`pub mod batches;
pub mod evaluations;
pub mod welcome;`;

const appFile = (path, code, extra = {}) => ({ path, code, app: true, crate: 'nordic', ...extra });
const curl = (path, ...extra) => ['-si', ...extra, `http://127.0.0.1:3000${path}`];
const post = body => curl('/api/batches', '-H', 'content-type: application/json', '-d', body);

// The whole application as it stands after a section, for the runs.
const EXPORT_FILES = { 'src/http/handlers/evaluations.rs': EVALUATIONS, 'src/http/handlers/mod.rs': MODS_EXPORT };
const ALL_FILES = { ...EXPORT_FILES, 'src/http/handlers/batches.rs': BATCHES, 'src/http/handlers/mod.rs': MODS };

export default {
  description: 'Week 6, Day 2 of Rust for PHP developers: routes, handlers and typed input in Laravel Rust 0.1.4. Handler modules as controllers, route parameters parsed into a tuple and an enum (a bad value is a 404), #[laravel::input] with #[validate] rules like a Form Request, Valid<T>, the compile error for input that does not say who may submit it, and the 422 body Laravel’s Http client already reads.',
  practiceTime: '45 min',
  intro: [
    'In PHP Laravel a route points at a controller method, and a Form Request validates the input before the method runs. Laravel Rust has both, with one change of habit: the rules live on the struct the input is read into, so a handler that receives the input can only receive valid input.',
    'This lesson adds two API routes to the `nordic` application from [the previous lesson](L#36): one with route parameters, and the `POST /api/batches` of [the Week 5 service](L#34), validated the Laravel Rust way. Storing the batch needs a model, the subject of [the models lesson](L#38).',
  ],
  sections: [
    {
      title: '1. A handler module',
      blocks: [
        {
          text: [
            'Handlers are async functions in `src/http/handlers`, one module per resource, the way controllers are one class per resource. A handler’s arguments are extractors, as in axum: here `Params`, which parses the route’s parameters into the type you give it. Two parameters arrive as a tuple, in the order the URI names them.',
            'The type is the constraint. `i64` accepts only whole numbers, and `Format` accepts only `csv` and `xlsx`: `#[serde(rename_all = "lowercase")]` from the [serde lesson](L#17) maps the variants to those words.',
          ],
          ...appFile('src/http/handlers/evaluations.rs', EVALUATIONS, { files: { 'src/http/handlers/mod.rs': MODS_EXPORT, 'src/routes/api.rs': API_EXPORT } }),
        },
        {
          text: ['A module exists once a `mod` line names it, as in the [modules lesson](L#08). The handlers’ `mod.rs` gets one:'],
          ...appFile('src/http/handlers/mod.rs', MODS_EXPORT, { files: { 'src/http/handlers/evaluations.rs': EVALUATIONS, 'src/routes/api.rs': API_EXPORT } }),
        },
        {
          text: ['And the route file points a route at the handler by its path, `evaluations::export`, as `routes/api.php` points at `[EvaluationController::class, \'export\']`:'],
          ...appFile('src/routes/api.rs', API_EXPORT, {
            files: EXPORT_FILES,
            run: {
              setup: [['migrate']],
              serve: {
                port: 3000,
                requests: [curl('/api/evaluations/1042/export/csv'), curl('/api/evaluations/1042/export/pdf'), curl('/api/evaluations/abc/export/csv')],
              },
            },
          }),
          after: [
            '`pdf` is not a `Format` and `abc` is not an `i64`, so both are a `404`, and the handler never ran. That is a difference from plain axum, which answered a parameter that did not parse with `400` in the [routing lesson](L#29). Laravel’s reading is that `/evaluations/abc` names no evaluation, so the page is not found.',
            'If a handler takes an argument the framework cannot build, or puts them in the wrong order, the route line fails to compile with “this function can’t handle requests”. Adding `#[laravel::routing::debug_handler]` above the handler makes the compiler name the argument at fault.',
          ],
        },
      ],
    },
    {
      title: '2. Input with its rules',
      blocks: [
        {
          text: [
            '`#[laravel::input]` marks a struct as request input: it derives `Deserialize` and `Validate` for it. Each field carries its rules in `#[validate(…)]`, in the order they run, like the `rules()` array of a Form Request, with the names you know: `required`, `max_length`, `max_items`, `distinct`, and `each(…)` for the rules of every item of a list.',
            'The field’s type is a rule too. A `String` field accepts only text and a `Vec<i64>` only a list of whole numbers, so there is no `string` or `array` rule to write.',
            '`Valid<T>` is the extractor that reads the body into `T` and checks every rule. The handler runs only when the input passed; it receives a `NewBatch`, never an unchecked one. As in Week 5 the body-reading extractor must be the last argument.',
          ],
          ...appFile('src/http/handlers/batches.rs', BATCHES, { files: { ...ALL_FILES, 'src/routes/api.rs': API } }),
        },
        {
          text: ['The module and the route, as in section 1:'],
          ...appFile('src/http/handlers/mod.rs', MODS, { files: { ...ALL_FILES, 'src/routes/api.rs': API } }),
        },
        {
          ...appFile('src/routes/api.rs', API, {
            files: ALL_FILES,
            run: {
              setup: [['migrate']],
              serve: {
                port: 3000,
                requests: [
                  post('{"reference": "dashboard-7f3e", "evaluation_ids": [1042, 1043]}'),
                  post('{"reference": "", "evaluation_ids": [1042, 1042, 0]}'),
                  post('{"reference": "dashboard-7f3e", "evaluation_ids": "1042"}'),
                  post('{"reference": '),
                ],
              },
            },
          }),
          after: [
            'The `422` is the body a PHP Laravel API sends: `message` with the first error and a count of the rest, and `errors` with every field’s messages, items of a list in dot notation (`evaluation_ids.2`). In Week 5 that took a [hand-written function](L#30); here it is the default. Laravel’s `Http` client and `$response->json(\'errors\')` read it unchanged.',
            'A body that is not JSON at all is a `400` with the parser’s message, and a field of the wrong type (`"1042"` for the list) is a `422` saying so. The same struct also reads a form post (`reference=x&evaluation_ids[]=5`): a route in `web.rs` would redirect back with the errors in the session instead, as a PHP form does.',
          ],
        },
      ],
    },
    {
      title: '3. Who may submit it',
      blocks: [
        {
          text: [
            '`#[validate(anyone)]` on the struct says who may submit this input: anyone who can reach the route. It is the `authorize()` method of a Form Request, and it is not optional. Remove the line and the application no longer compiles: the error reads “`NewBatch` doesn’t say who may submit it”, and its note lists the choices.',
            'The choices are `anyone`, `authenticated` (any logged-in user), a policy with `authorize(Policy::method)`, or your own `authorize` function. A PHP Form Request without an `authorize()` method lets every request through without a word; here the decision is forced at compile time, before the route can exist.',
            '`anyone` is right for this route only because the batch routes will sit behind an API key check, the [middleware lesson](L#39)’s subject. A route that anyone on the internet can reach gets `authenticated` or a policy.',
          ],
        },
      ],
    },
  ],
  php: {
    title: 'The same route in PHP Laravel',
    blocks: [
      {
        path: 'app/Http/Requests/StoreBatchRequest.php',
        lang: 'php',
        lint: true,
        code: String.raw`<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'reference' => ['required', 'string', 'max:100'],
            'evaluation_ids' => ['required', 'array', 'max:500', 'distinct'],
            'evaluation_ids.*' => ['integer', 'min:1'],
        ];
    }
}`,
        after: [
          'The rules match one for one. The difference is what the controller receives: `$request->validated()[\'evaluation_ids\']` is still `mixed` to PHPStan, while `batch.evaluation_ids` is a `Vec<i64>` the compiler knows. And a forgotten `authorize()` in PHP means “everyone”; in Laravel Rust, input without an answer to “who may submit this” does not compile.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The routing, handlers and validation guides',
    text: ['Read [routing](https://laravel.com/rust/docs/routing) (parameters and groups), [handlers](https://laravel.com/rust/docs/handlers) and the first half of [validation](https://laravel.com/rust/docs/validation), up to “Displaying errors”. The same files are in the crate’s `docs/` folder.'],
    blocks: [
      {
        title: 'Exercise: an optional channel',
        text: ['Add `channel: Option<Channel>` to `NewBatch`, where `Channel` is an enum of `email` and `sms` with `#[derive(Clone, Copy, Debug, Serialize, Deserialize, Enum)]`. Check that a missing `channel` passes, `"sms"` passes, and `"fax"` is a `422` naming the field.'],
      },
    ],
  },
  next: 'Tomorrow: models and migrations. A #[model] for the Week 4 evaluations table, queries the compiler checks, and the batch stored for real.',
};
