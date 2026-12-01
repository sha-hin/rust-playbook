// Week 4 · Day 3 · sqlx on Postgres: a pool, query_as and FromRow, types and NULL, binding, fetch_*,
// execute and RETURNING, transactions, query_as! checked at compile time.

const DEPS = [
  'sqlx = { version = "0.9.1", features = ["runtime-tokio", "postgres"] }',
  'tokio = { version = "1.54.1", features = ["full"] }',
];

// What `php artisan migrate` creates for the migration shown in section 0, plus a few rows.
const SCHEMA = `
drop table if exists payments, bookings;
create table bookings (
    id bigserial primary key,
    guest varchar(255) not null,
    nights integer not null,
    total_cents bigint not null,
    status varchar(20) not null default 'pending',
    note varchar(255) null,
    created_at timestamp(0) without time zone null,
    updated_at timestamp(0) without time zone null
);
create table payments (
    id bigserial primary key,
    booking_id bigint not null references bookings (id),
    provider_ref varchar(255) not null unique,
    amount_cents bigint not null
);
insert into bookings (guest, nights, total_cents, status, note) values
    ('Lina', 3, 45030, 'confirmed', null),
    ('Omar', 7, 105070, 'pending', 'Late check-in'),
    ('Sara', 2, 30020, 'pending', null);
insert into payments (booking_id, provider_ref, amount_cents) values (1, 'pi_3QX2', 45030);
`;

const POOL = String.raw`/// One pool for the whole program, built from DATABASE_URL.
async fn connect() -> Result<PgPool, Box<dyn Error>> {
    let url = env::var("DATABASE_URL").map_err(|_| "DATABASE_URL is not set")?;
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(3))
        .connect(&url)
        .await?;
    Ok(pool)
}`;

const USES = String.raw`use std::env;
use std::error::Error;
use std::time::Duration;

use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;`;

const BOOKING = String.raw`#[derive(sqlx::FromRow)]
struct Booking {
    id: i64,
    guest: String,
    nights: i32,
    total_cents: i64,
    status: String,
    note: Option<String>,
}`;

const db = { db: SCHEMA, deps: DEPS };

export default {
  description: 'Week 4, Day 3 of Rust for PHP developers: sqlx on the Postgres database a Laravel app uses. A connection pool, query_as with FromRow, Postgres types and NULL, bound parameters, fetch_one, fetch_optional and fetch_all, inserts with RETURNING, transactions that roll back on error, and query_as! checked against the database at compile time.',
  practiceTime: '60 min',
  intro: [
    'A Rust worker next to a Laravel app reads and writes the **same** database. sqlx is the usual way: plain SQL, async, with rows decoded into your structs. It is not an ORM: there is no Eloquent here, and for a worker that runs a few well-known queries, that is a feature.',
    'Every program below runs against a real Postgres 16 database, reset before each one to the tables a Laravel migration creates. Laravel owns the schema: the Rust side never runs migrations of its own.',
  ],
  sections: [
    {
      title: 'Setup',
      blocks: [
        {
          path: 'terminal',
          lang: 'shell',
          fragment: true,
          code: String.raw`cargo add sqlx --features runtime-tokio,postgres
cargo add tokio --features full
export DATABASE_URL=postgres://user:password@127.0.0.1:5432/nordic`,
          after: [
            'sqlx takes one URL. Laravel’s `.env` usually has separate `DB_HOST`, `DB_DATABASE`… keys; build the URL from them, or set `DB_URL`, which Laravel 11 and later also read. For MySQL, use the `mysql` feature and `MySqlPool`; everything else today works the same.',
          ],
        },
        {
          title: 'The table, as Laravel creates it',
          path: 'database/migrations/2026_11_01_000000_create_bookings_table.php',
          lang: 'php',
          lint: true,
          code: String.raw`<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();                                   // bigserial: i64 in Rust
            $table->string('guest');                        // varchar(255): String
            $table->integer('nights');                      // integer: i32
            $table->bigInteger('total_cents');              // bigint: i64
            $table->string('status', 20)->default('pending');
            $table->string('note')->nullable();             // may be NULL: Option<String>
            $table->timestamps();
        });
    }
};`,
          after: ['There is also a `payments` table with a `booking_id`, an `amount_cents` and a **unique** `provider_ref`, which section 6 relies on.'],
        },
      ],
    },
    {
      title: '1. A pool, not a connection',
      blocks: [
        {
          text: [
            'A `PgPool` holds a few open connections and lends one to each query. Like reqwest’s `Client`, you build it once, and it is cheap to clone into tasks. `acquire_timeout` bounds how long a query waits for a free connection, so a database that is down fails in 3 seconds instead of hanging.',
          ],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let count: i64 = sqlx::query_scalar("select count(*) from bookings")
        .fetch_one(&pool)
        .await?;
    println!("{count} bookings");
    Ok(())
}`,
          run: true,
          after: [
            '`query_scalar` is for a query that returns one value. `count(*)` is a `bigint` in Postgres, so it decodes into an `i64`; decoding it into an `i32` would be a runtime error.',
            '`map_err(|_| "DATABASE_URL is not set")?`: a plain `&str` converts into `Box<dyn Error>`, so a missing variable becomes a readable error instead of a panic.',
          ],
        },
        {
          hideCode: true,
          ...db,
          code: String.raw`${USES}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let count: i64 = sqlx::query_scalar("select count(*) from bookings")
        .fetch_one(&pool)
        .await?;
    println!("{count} bookings");
    Ok(())
}`,
          run: { exit: 1, env: { DATABASE_URL: 'postgres://postgres@127.0.0.1:5999/nordic' } },
          after: ['The same program with Postgres not running (a wrong port): after the 3-second acquire timeout, `PoolTimedOut` and exit code 1. Returning the error from `main` prints its terse debug form; the next lesson’s worker reports it as a sentence that says which database it could not reach.'],
        },
      ],
    },
    {
      title: '2. Rows into structs',
      blocks: [
        {
          text: [
            '`#[derive(sqlx::FromRow)]` maps columns to fields **by name**, and `query_as` returns your struct. A column that may be `NULL` must be an `Option` field.',
          ],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${BOOKING}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let bookings: Vec<Booking> = sqlx::query_as(
        "select id, guest, nights, total_cents, status, note from bookings order by id",
    )
    .fetch_all(&pool)
    .await?;

    for b in &bookings {
        println!(
            "#{} {} · {} nights · {} cents · {} · note: {:?}",
            b.id, b.guest, b.nights, b.total_cents, b.status, b.note
        );
    }
    Ok(())
}`,
          run: true,
        },
        {
          title: 'The types',
          table: [
            ['Laravel column', 'Postgres type', 'Rust field'],
            ['`$table->id()`, `foreignId()`', '`bigint`', '`i64`'],
            ['`integer()`', '`integer`', '`i32`'],
            ['`bigInteger()`', '`bigint`', '`i64`'],
            ['`string()`, `text()`', '`varchar`, `text`', '`String`'],
            ['`boolean()`', '`boolean`', '`bool`'],
            ['`->nullable()`', 'may be `NULL`', '`Option<…>`'],
            ['`timestamps()`, `date()`', '`timestamp`, `date`', 'needs the `chrono` or `time` feature of sqlx'],
          ],
          after: ['Postgres has no unsigned integers, so ids are `i64`, not `u64`. Convert at the edge of your program if the rest of it uses `u64`.'],
        },
        {
          title: 'A NULL into a String',
          text: ['If `note` were a `String` field, the query compiles and fails on the first row whose note is `NULL`:'],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

#[derive(sqlx::FromRow)]
struct Note {
    id: i64,
    note: String,
}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let notes: Vec<Note> = sqlx::query_as("select id, note from bookings order by id")
        .fetch_all(&pool)
        .await?;
    for n in &notes {
        println!("#{}: {}", n.id, n.note);
    }
    Ok(())
}`,
          run: { exit: 1 },
          after: ['Read it from the inside out: decoding column `note` failed because the value was an unexpected NULL. The fix is `note: Option<String>`. Section 7 shows how to catch this mismatch at compile time instead.'],
        },
      ],
    },
    {
      title: '3. Bind values, never format them into SQL',
      blocks: [
        {
          text: [
            '`$1`, `$2` are placeholders, and `.bind(value)` fills them in order. The value travels separately from the SQL text, so a guest called `O\'Brien`, or `\'; drop table bookings; --`, is only ever a name. This is Eloquent’s `where(\'guest\', $name)`; never `format!` a value into a query string.',
          ],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${BOOKING}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let pending: Vec<Booking> = sqlx::query_as(
        "select id, guest, nights, total_cents, status, note from bookings
         where status = $1 and nights >= $2 order by id",
    )
    .bind("pending")
    .bind(2_i32)
    .fetch_all(&pool)
    .await?;
    for b in &pending {
        println!(
            "#{} {} ({} nights, {} cents, {}, {:?})",
            b.id, b.guest, b.nights, b.total_cents, b.status, b.note
        );
    }

    let hostile = "'; drop table bookings; --";
    let found: Vec<Booking> = sqlx::query_as(
        "select id, guest, nights, total_cents, status, note from bookings where guest = $1",
    )
    .bind(hostile)
    .fetch_all(&pool)
    .await?;
    println!("guests named {hostile:?}: {}", found.len());
    Ok(())
}`,
          run: true,
          after: ['The bound type must match the column: `.bind(2_i32)` for an `integer`. `2_i32` is the number 2 with its type written on it, since a bare `2` here could be any integer type.'],
        },
      ],
    },
    {
      title: '4. One, maybe one, or all',
      blocks: [
        {
          table: [
            ['Method', 'Returns', 'Eloquent'],
            ['`fetch_all`', '`Vec<T>`, possibly empty', '`->get()`'],
            ['`fetch_optional`', '`Option<T>`: `None` when there is no row', '`->first()`'],
            ['`fetch_one`', '`T`, or `Err(RowNotFound)` when there is no row', '`->firstOrFail()`'],
          ],
        },
        {
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${BOOKING}

${POOL}

const FIND: &str =
    "select id, guest, nights, total_cents, status, note from bookings where id = $1";

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    for id in [2_i64, 99] {
        let booking: Option<Booking> = sqlx::query_as(FIND).bind(id).fetch_optional(&pool).await?;
        match booking {
            Some(b) => println!(
                "#{}: {} ({} nights, {} cents, {}, {:?})",
                b.id, b.guest, b.nights, b.total_cents, b.status, b.note
            ),
            None => println!("#{id}: no such booking"),
        }
    }

    let missing: Result<Booking, sqlx::Error> =
        sqlx::query_as(FIND).bind(99_i64).fetch_one(&pool).await;
    if let Err(error) = missing {
        println!("fetch_one for #99: {error}");
    }
    Ok(())
}`,
          run: true,
          after: ['`const FIND: &str` gives the query a name, and is checked once, at compile time, like any other constant. Use `fetch_optional` when “not there” is normal, `fetch_one` when it means something is wrong.'],
        },
      ],
    },
    {
      title: '5. Writing: execute and RETURNING',
      blocks: [
        {
          text: [
            '`sqlx::query(…).execute()` runs a statement and returns how many rows it changed. For an insert whose new id you need, add `RETURNING id` and use `query_scalar`, which Postgres answers in the same round trip.',
          ],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let id: i64 = sqlx::query_scalar(
        "insert into bookings (guest, nights, total_cents, created_at, updated_at)
         values ($1, $2, $3, now(), now()) returning id",
    )
    .bind("Youssef")
    .bind(14_i32)
    .bind(210_140_i64)
    .fetch_one(&pool)
    .await?;
    println!("created booking #{id}");

    let result = sqlx::query(
        "update bookings set status = 'confirmed', updated_at = now() where status = 'pending'",
    )
    .execute(&pool)
    .await?;
    println!("confirmed {} bookings", result.rows_affected());
    Ok(())
}`,
          run: true,
          after: ['Eloquent fills `created_at` and `updated_at` for you. Plain SQL does not: a Rust worker that writes Laravel’s tables sets them itself, or Laravel will show those rows with empty dates.'],
        },
      ],
    },
    {
      title: '6. Transactions: all or nothing',
      blocks: [
        {
          text: [
            'Confirming a booking means two writes: the booking’s status, and a payment row. `pool.begin()` starts a transaction; each query runs on it with `&mut *tx`; `commit()` makes both permanent. If anything fails before the commit, `?` returns early, `tx` is dropped, and **dropping an uncommitted transaction rolls it back**. Here the second payment reuses a `provider_ref`, which the unique index rejects:',
          ],
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${POOL}

async fn confirm(pool: &PgPool, booking_id: i64, provider_ref: &str) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;

    sqlx::query("update bookings set status = 'confirmed', updated_at = now() where id = $1")
        .bind(booking_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("insert into payments (booking_id, provider_ref, amount_cents) select id, $2, total_cents from bookings where id = $1")
        .bind(booking_id)
        .bind(provider_ref)
        .execute(&mut *tx)
        .await?;

    tx.commit().await
}

async fn status(pool: &PgPool, id: i64) -> Result<String, sqlx::Error> {
    sqlx::query_scalar("select status from bookings where id = $1")
        .bind(id)
        .fetch_one(pool)
        .await
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    for (id, provider_ref) in [(2_i64, "pi_3QY7"), (3, "pi_3QX2")] {
        match confirm(&pool, id, provider_ref).await {
            Ok(()) => println!("#{id}: confirmed"),
            Err(error) => println!("#{id}: not confirmed: {error}"),
        }
        println!("#{id}: status is now {}", status(&pool, id).await?);
    }
    Ok(())
}`,
          run: true,
          after: [
            'Booking #3’s status update ran, then the payment insert failed, and the update was undone: its status is still `pending`. Without the transaction, it would be `confirmed` with no payment, the kind of row finance finds a month later.',
            '`&mut *tx` lends the transaction to one query at a time. This is Laravel’s `DB::transaction(fn () => …)`, with the rollback tied to the variable going out of scope instead of to an exception.',
          ],
        },
      ],
    },
    {
      title: '7. query_as!: checked against the database while compiling',
      blocks: [
        {
          text: [
            'The `query_as!` macro sends your SQL to the database **at compile time**, using `DATABASE_URL`, and checks the columns and their types against your struct. A typo in a column name becomes a build error:',
          ],
          path: 'src/main.rs',
          ...db,
          broken: true,
          code: String.raw`${USES}

${BOOKING}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let b = sqlx::query_as!(
        Booking,
        "select id, guset, nights, total_cents, status, note from bookings where id = $1",
        1_i64
    )
    .fetch_one(&pool)
    .await?;
    println!("#{} {}", b.id, b.guest);
    Ok(())
}`,
          after: ['No error code: the message comes from Postgres, through the macro. Fix the typo and it compiles; make `note` a `String` again and you get section 2’s NULL problem as a compile error instead of a runtime one.'],
        },
        {
          path: 'src/main.rs',
          ...db,
          code: String.raw`${USES}

${BOOKING}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let b = sqlx::query_as!(
        Booking,
        "select id, guest, nights, total_cents, status, note from bookings where id = $1",
        1_i64
    )
    .fetch_one(&pool)
    .await?;
    println!(
        "#{} {}, {} nights, {} cents, {}, {:?}",
        b.id, b.guest, b.nights, b.total_cents, b.status, b.note
    );
    Ok(())
}`,
          run: true,
          after: [
            'With the macro, the parameters go inside it instead of in `.bind()` calls, and their types are checked too. The trade-off: every build needs a database, including in CI. `cargo sqlx prepare` (from `cargo install sqlx-cli`) saves the checked queries into a `.sqlx` folder you commit, so later builds work offline.',
            'This course uses both: `query_as` with `FromRow` where the build should not need a database, the macro where catching a schema mismatch early is worth it.',
          ],
        },
      ],
    },
  ],
  php: {
    text: ['The transaction from section 6 in Laravel:'],
    blocks: [
      {
        path: 'app/Actions/ConfirmBooking.php (part)',
        lang: 'php',
        lint: true,
        code: String.raw`<?php

use Illuminate\Support\Facades\DB;

DB::transaction(function () use ($booking, $providerRef) {
    $booking->update(['status' => 'confirmed']);
    $booking->payments()->create([
        'provider_ref' => $providerRef,
        'amount_cents' => $booking->total_cents,
    ]);
});   // any exception inside rolls back`,
        after: [
          'Same guarantees, different trigger: Laravel rolls back when an exception escapes the closure; sqlx rolls back when the transaction is dropped without `commit()`, which every early `?` does. And Eloquent’s attributes are untyped until a cast says otherwise, while every sqlx row is a struct whose field types the decoder enforces.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The sqlx README, and a report query',
    text: ['Read the [sqlx README](https://github.com/launchbadge/sqlx), sections “Usage” and “Compile-time verification”.'],
    blocks: [
      {
        title: 'Exercise: revenue per status',
        text: [
          'Write a query that returns, per status, the number of bookings and the sum of `total_cents`, sorted by status, into a `struct StatusTotal { status: String, bookings: i64, revenue_cents: i64 }`. Careful: in Postgres, `sum(bigint)` returns a `numeric`, not a `bigint`; cast it with `::bigint`. Print one line per status.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        ...db,
        code: String.raw`${USES}

#[derive(sqlx::FromRow)]
struct StatusTotal {
    status: String,
    bookings: i64,
    revenue_cents: i64,
}

${POOL}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let pool = connect().await?;

    let totals: Vec<StatusTotal> = sqlx::query_as(
        "select status, count(*) as bookings, sum(total_cents)::bigint as revenue_cents
         from bookings group by status order by status",
    )
    .fetch_all(&pool)
    .await?;
    for t in &totals {
        println!(
            "{:<10} {:>3} bookings {:>10} cents",
            t.status, t.bookings, t.revenue_cents
        );
    }
    Ok(())
}`,
        run: true,
        after: ['`as bookings` names the column so `FromRow` can match it to the field. Without the `::bigint` cast, decoding fails at runtime with a message about `NUMERIC`, the same kind of error as section 2’s NULL.'],
      },
    ],
  },
  next: 'Tomorrow: configuration from .env, logging with tracing, and the exit codes PHP will rely on.',
};
