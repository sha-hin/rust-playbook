// Week 6 · Day 1 · Laravel Rust: what it is, installing the CLI, a new application, every folder next to
// the PHP Laravel one, app.rs, migrate, route:list, a first API route, and the axum underneath.
//
// Every Rust block of this week is built inside the official skeleton (build/fixtures/laravel-app,
// laravel-rust pinned to 0.1.4), and the `laravel …` outputs are the application's real ones.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'build', 'fixtures', 'laravel-app');
const skeleton = path => readFileSync(join(APP, path), 'utf8').replace(/\n$/, '');

const appFile = (path, code, extra = {}) => ({ path, code, app: true, crate: 'nordic', ...extra });

const API = String.raw`use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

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

    route.fallback(async || laravel::abort(404));
}`;

const curl = path => ['-si', `http://127.0.0.1:3000${path}`];

export default {
  description: 'Week 6, Day 1 of Rust for PHP developers: Laravel Rust, the official Laravel framework for Rust (beta, 0.1.4). Installing the Laravel CLI next to Herd, laravel new --rust, every folder next to its PHP Laravel counterpart, src/app.rs as bootstrap/app.php, laravel migrate and route:list, a first API route, and the axum underneath.',
  practiceTime: '45 min',
  intro: [
    'On 1 December 2026 Laravel released the first beta of **Laravel Rust**: the Laravel framework itself, written in Rust. It is not a bridge to your PHP application and not a way to speed it up. A Laravel Rust application is a Rust program from the first line, with routes, handlers, models, queues and tests organised the way a Laravel developer expects.',
    'It is built on axum and tokio, so [Week 5](L#29) was not a detour: the router, the extractors, the middleware layers and the async handlers are all still there, with Laravel’s conventions on top. This week builds the [Week 5 service](L#34) again on it, and compares what the framework takes over.',
    'It is a beta. The docs say releases before 1.0 may change APIs and configuration, and four releases came out in its first three days. Everything on these pages is pinned to `laravel-rust` **0.1.4** and the application skeleton of 1 December, and every output was recorded from them.',
  ],
  sections: [
    {
      title: '1. Install the Laravel CLI',
      blocks: [
        {
          text: [
            'Laravel Rust needs Rust 1.99 or later, newer than the toolchain [the setup page](S#install-rust) installed. `rustup update` brings it up to date. You also need Node.js (for the frontend that new applications come with) and Git.',
          ],
          lang: 'shell',
          code: String.raw`rustup update
rustc --version          # 1.99 or later

curl -fsSL https://laravel.com/install.sh | sh
laravel --version        # must start with "Laravel CLI"`,
          after: [
            'The installer puts a new `laravel` command in `~/.laravel/bin`. If you have **Laravel Herd** or the old Composer installer, they have a `laravel` command too, and whichever comes first on your `PATH` wins. If `laravel --version` prints anything other than `Laravel CLI …`, move the line the installer added to `~/.zshrc` below Herd’s. The new CLI also creates PHP applications, so nothing is lost.',
          ],
        },
      ],
    },
    {
      title: '2. A new application',
      blocks: [
        {
          lang: 'shell',
          code: String.raw`laravel new nordic --rust
cd nordic
laravel migrate
laravel dev`,
          after: [
            '`laravel new` downloads the skeleton, writes `.env` with a fresh `APP_KEY`, installs the frontend and compiles the application, which takes a few minutes the first time. `laravel dev` then starts the application, a queue worker and Vite together, and rebuilds and restarts the application whenever a `.rs` file or `.env` changes, like `composer dev` in a new PHP application.',
            'This course’s application is called `nordic` and listens on port 3000: the fake Laravel API from Week 4 already uses 8000, the default. One line in `.env` moves it: `SERVER_PORT=3000`.',
          ],
        },
      ],
    },
    {
      title: '3. Every folder, next to the PHP one',
      blocks: [
        {
          table: [
            ['Laravel Rust', 'What it holds', 'In PHP Laravel'],
            ['`src/app.rs`', 'Route files, middleware, migrations and auth, registered in one place', '`bootstrap/app.php`'],
            ['`src/routes/web.rs`, `api.rs`', 'Route files; `api.rs` routes get the `/api` prefix and no session', '`routes/web.php`, `routes/api.php`'],
            ['`src/http/handlers/`', 'Handlers: async functions, one module per resource', '`app/Http/Controllers/`'],
            ['`src/http/middleware/`', 'Middleware: `#[middleware]` functions', '`app/Http/Middleware/`'],
            ['`src/models/`', 'Models: structs marked `#[model]`', '`app/Models/`'],
            ['`database/migrations/`', 'Migrations, one Rust file each, compiled into the binary', '`database/migrations/`'],
            ['`src/config/`', 'Config files for what `.env` cannot express', '`config/`'],
            ['`src/console/`', 'Console commands and the schedule', '`app/Console/`, `routes/console.php`'],
            ['`tests/`', 'Tests; each file is its own crate', '`tests/Feature/`'],
            ['`resources/`, `public/`', 'The Inertia + React frontend, and static files', 'the same'],
          ],
          after: [
            'Two differences matter from the first day. The library inside is always named `app`, whatever the project is called, so your imports read `use app::models::User`. And there is no autoloading: a new module exists only once a `mod` line names it, as in the [modules lesson](L#08). `src/lib.rs` is where those lines live.',
          ],
        },
      ],
    },
    {
      title: '4. src/app.rs, the bootstrap file',
      blocks: [
        {
          text: [
            '`app.rs` is the application’s `bootstrap/app.php`: one builder chain that registers the migrations, the authentication guard, the route files, the health route and the middleware. `main.rs` only calls `app::configure().run()`, which serves the application, or runs a command when given one.',
          ],
          ...appFile('src/app.rs', skeleton('src/app.rs'), {
            run: { commands: [['route:list']] },
          }),
          after: [
            '`route:list` is the application’s own command. Like `php artisan route:list`, it lists every route with its handler, including the framework’s own (`/broadcasting/auth` for private channels, `/_workflow/resume` for durable workflows) and the two fallbacks that answer 404. `/up`, the health route, is answered before routing, so it is not in the list.',
            '`laravel route:list` and every other `laravel` command compile the application first, if anything changed, then run it with the command’s name. A new application’s commands are listed by `laravel list`: `migrate`, `queue:work`, `schedule:run`, `make:migration`, `key:generate` and the rest, the names you know from artisan.',
          ],
        },
      ],
    },
    {
      title: '5. Migrations',
      blocks: [
        {
          text: ['A new application has three migrations: users, cache and the queue tables. They are Rust files in `database/migrations`, compiled into the binary, so a server runs them with no source code present:'],
          ...appFile('src/app.rs', skeleton('src/app.rs'), {
            hideCode: true,
            run: { commands: [['migrate'], ['migrate:status']] },
          }),
          after: [
            'Laravel records each migration in a `migrations` table, as in PHP. The names follow PHP Laravel’s too, down to the `0001_01_01_` dates of the framework’s own migrations. Do not point a Laravel Rust application at the database of a PHP Laravel application: both keep their own `migrations` table, and each would try to manage the other’s tables.',
          ],
        },
      ],
    },
    {
      title: '6. A first API route',
      blocks: [
        {
          text: [
            'A route file is a function that receives the `Router`. `route.get(uri, handler)` adds a route; the handler here is a closure, `async || …`, that returns a response. `Json(…)` is axum’s, re-exported by Laravel’s prelude, so a `#[derive(Serialize)]` struct from the [serde lesson](L#17) becomes the body.',
          ],
          ...appFile('src/routes/api.rs', API, {
            run: {
              setup: [['migrate']],
              serve: { port: 3000, requests: [curl('/api/status'), curl('/api/nothing-here'), curl('/up')] },
            },
          }),
          after: [
            'The route is defined as `/status` and answers at `/api/status`: the `api` group adds the prefix. The unknown URI reaches the fallback, whose `abort(404)` became `{"message":"Not Found"}`, the shape Laravel gives API clients; a browser asking for a page gets an HTML error page instead. The other headers come from the default middleware: `x-frame-options` and `x-content-type-options` for security, and an `x-request-id` to find the request in the log.',
            '`access-control-allow-origin: *` deserves a look. The skeleton’s `src/config/cors.rs` lets **any** website call the `api/*` routes from a visitor’s browser, a convenient default for a public API. For an internal service, which only Laravel calls server to server, narrow it as the [middleware lesson](L#33) did: `origins: Allowed::only([…])`, or no paths at all.',
            'The log has one line per request, with the status and the time it took: the framework’s request logging, the job `TraceLayer` did in Week 5. `/up` is missing from it, because the health route answers before any middleware runs, logging included. A load balancer that checks it every few seconds does not fill the log.',
          ],
        },
      ],
    },
    {
      title: '7. What is underneath',
      blocks: [
        {
          text: [
            'The `Router` here wraps an axum router, the handlers are async functions whose arguments are extractors, and the server is tokio’s. Laravel adds the conventions: the route files and their middleware groups, the container that hands handlers their services, models, validation, sessions and the rest.',
            'You can still reach the layer below when you need it. Any tower layer, such as `tower-http`’s compression, is added in `app.rs` with `middleware.append(layer(…))`, and the HTTP client and the database use the same tokio runtime. What Week 5 taught is what this framework runs on, so an error message that mentions axum, tower or sqlx will make sense.',
          ],
        },
      ],
    },
  ],
  php: {
    title: 'artisan and the laravel command',
    blocks: [
      {
        table: [
          ['PHP Laravel', 'Laravel Rust', 'The difference'],
          ['`php artisan migrate`', '`laravel migrate`', 'The command compiles the application first, if anything changed'],
          ['`php artisan route:list`', '`laravel route:list`', 'The same table'],
          ['`composer dev`', '`laravel dev`', 'A `.rs` change means a rebuild: seconds, not instant'],
          ['`php artisan serve`', '`cargo run --release` in production', 'Production is one compiled binary; no PHP-FPM, no web server needed'],
          ['A missing class: a runtime error', 'A missing `mod` line or a wrong type: a compile error', 'Most mistakes are found before the application starts'],
        ],
        after: ['The rebuild is the honest cost. A one-line change in a handler recompiles the application crate, a few seconds on a recent laptop; PHP shows it on the next request. In exchange, a typo in a route, a model field or a job name stops the build instead of a request in production.'],
      },
    ],
  },
  practice: {
    summary: 'The installation and structure guides',
    text: [
      'Read the [installation](https://laravel.com/rust/docs/installation) and [directory structure](https://laravel.com/rust/docs/structure) guides. The same guides, for the exact version in your `Cargo.lock`, are inside the crate: the framework ships its documentation as Markdown files, so `ls ~/.cargo/registry/src/*/laravel-rust-0.1.4/docs` lists them, readable offline.',
    ],
    blocks: [
      {
        title: 'Exercise: a route with a parameter',
        text: ['Add `route.get("/echo/{word}", …)` to `api.rs` that answers `{"word": …}`. The closure takes `Params(word): Params<String>` from the prelude. Try `/api/echo/salam`, then look at how `route:list` shows the parameter.'],
      },
    ],
  },
  next: 'Tomorrow: routes and handlers properly. Handler modules, route parameters, a model bound from the URI, and input validated by its type.',
};
