// Week 3 · Day 4 · Streaming CSV: reading records, deserialize with serde, bad rows reported, validation,
// writing CSV, reader options.

const DEPS = ['csv = "1.4.0"', 'serde = { version = "1.0.229", features = ["derive"] }'];

const SURVEY = `evaluation_id,school,question,score,comment
1001,Alexandria STEM,Q1,5,Clear explanations
1001,Alexandria STEM,Q2,4,
1002,Cairo Language School,Q1,3,Too fast
1002,Cairo Language School,Q2,five,
1003,Giza Primary,Q1,9,
1003,Giza Primary,Q2,2,"Needs more examples, and a slower pace"
`;

const FILES = { 'survey.csv': SURVEY };

const RESPONSE = String.raw`#[derive(Deserialize)]
struct Response {
    evaluation_id: u64,
    school: String,
    question: String,
    score: u8,
    comment: Option<String>,
}`;

export default {
  description: 'Week 3, Day 4 of Rust for PHP developers: the csv crate. Read a survey export record by record, deserialize rows into structs with serde, report bad rows with their line numbers instead of stopping, validate values, write CSV, and handle semicolons and spaces.',
  practiceTime: '45–60 min',
  intro: [
    'A school-evaluation export can be a CSV of millions of rows: one row per answer, per question, per evaluation. PHP’s `fgetcsv` reads it a row at a time; the Rust `csv` crate does the same, and with serde it hands you each row as a typed struct.',
    'The important decision today is not a function. It is what to do with a bad row. A form rejects everything on the first error; an import of 1 million rows should report the 13 bad ones and keep going.',
  ],
  sections: [
    {
      title: 'Setup, and the sample',
      blocks: [
        {
          path: 'terminal',
          lang: 'shell',
          fragment: true,
          code: String.raw`cargo add csv
cargo add serde --features derive`,
          after: ['Every program below reads this `survey.csv`. It has two bad rows on purpose: a score written as a word, and a score of 9 on a 1-to-5 scale. The last row has a comma inside a quoted comment, which a naive `split(\',\')` would break on.'],
        },
        {
          path: 'survey.csv',
          lang: 'text',
          fragment: true,
          code: SURVEY,
        },
      ],
    },
    {
      title: '1. Reading records',
      blocks: [
        {
          text: [
            '`Reader::from_path` opens the file and reads the first line as headers. `.records()` is an iterator of `Result<StringRecord>`: each row as a list of text fields, or the reason it could not be read.',
            'The examples today return `Box<dyn Error>` from `main`. It means “any error type”, so `?` works on a CSV error and an I/O error in the same function: the closest thing to catching `\\Throwable`. Fine for short programs; the csv2json build uses a real error enum again.',
          ],
          path: 'src/main.rs',
          deps: DEPS.filter(line => !line.startsWith('serde ')), // this program does not use serde
          code: String.raw`use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = csv::Reader::from_path("survey.csv")?;

    println!("headers: {:?}", reader.headers()?);
    for result in reader.records() {
        let record = result?;
        println!("{} fields: {:?}", record.len(), record);
    }
    Ok(())
}`,
          run: { files: FILES },
          after: ['The quoted comment came through as one field, with the comma kept and the quotes removed. CSV quoting is the reason never to parse CSV with `split`.'],
        },
      ],
    },
    {
      title: '2. Rows as structs',
      blocks: [
        {
          text: [
            '`.deserialize()` uses serde, with the same derive as in the [serde lesson](L#17). Fields are matched to columns by the header names, and each value is converted to the field’s type. The type on `row` says which struct to build.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::error::Error;

use serde::Deserialize;

${RESPONSE}

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = csv::Reader::from_path("survey.csv")?;

    for result in reader.deserialize() {
        let row: Response = result?;
        println!(
            "{} {} {}: {} {:?}",
            row.evaluation_id, row.school, row.question, row.score, row.comment
        );
    }
    Ok(())
}`,
          run: { files: FILES, exit: 1 },
          after: [
            'Three rows printed, then the whole program stopped at the fourth with exit code 1: `?` passed the first bad row up and ended `main`. Returning an error from `main` prints its debug form, as in the [errors lesson](L#10), but everything is in it: line 5, record 4, field 3, not a number. Section 3 prints the same error as a sentence. Either way, one bad answer should not throw away a whole export.',
            'An empty `comment` became `None`. For an `Option` field, the csv crate reads an empty cell as missing.',
          ],
        },
      ],
    },
    {
      title: '3. Report a bad row, keep going',
      blocks: [
        {
          text: [
            'Instead of `?`, `match` each row. A good row is processed; a bad one is reported on stderr with its line number and counted, and the loop goes on. At the end, the program says how many rows it skipped, so a bad import never looks like a clean one.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::error::Error;

use serde::Deserialize;

${RESPONSE}

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = csv::Reader::from_path("survey.csv")?;
    let mut good: u64 = 0;
    let mut bad: u64 = 0;

    for result in reader.deserialize() {
        let row: Response = match result {
            Ok(row) => row,
            Err(error) => {
                bad += 1;
                let line = error.position().map(|p| p.line()).unwrap_or(0);
                eprintln!("skipped line {line}: {error}");
                continue;
            }
        };
        good += 1;
        println!(
            "#{} {} {}: {} {:?}",
            row.evaluation_id, row.school, row.question, row.score, row.comment
        );
    }

    eprintln!("{good} rows read, {bad} skipped");
    Ok(())
}`,
          run: { files: FILES },
          after: [
            '`error.position()` is an `Option`: errors that happen before any row is read (a missing file) have no position. `.map(|p| p.line())` takes the line number out of it if it is there, and `unwrap_or(0)` covers the case where it is not.',
            'Normal output goes to stdout, problems to stderr. Run it as `cargo run > scores.txt` and the file gets only the data, while the skipped lines still appear on screen.',
          ],
        },
      ],
    },
    {
      title: '4. Types are not the whole validation',
      blocks: [
        {
          text: [
            'The score `9` parsed fine as a `u8`, and it is still wrong: the scale is 1 to 5. Rules the type cannot express go in a function that returns a `Result`, and a row is kept only when both the conversion and the rules pass:',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::error::Error;

use serde::Deserialize;

${RESPONSE}

fn validate(row: &Response) -> Result<(), String> {
    if !(1..=5).contains(&row.score) {
        return Err(format!("score {} is outside 1 to 5", row.score));
    }
    if row.school.trim().is_empty() {
        return Err(String::from("school is empty"));
    }
    if !row.question.starts_with('Q') {
        return Err(format!("question '{}' is not like Q1", row.question));
    }
    Ok(())
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = csv::Reader::from_path("survey.csv")?;
    let mut good: u64 = 0;
    let mut bad: u64 = 0;

    for (index, result) in reader.deserialize::<Response>().enumerate() {
        let line = index + 2; // + 1 for counting from 1, + 1 for the header line
        let checked = match result {
            Ok(row) => validate(&row).map(|()| row),
            Err(error) => Err(error.to_string()),
        };
        match checked {
            Ok(row) => {
                good += 1;
                println!(
                    "#{} {} {}: {} {:?}",
                    row.evaluation_id, row.school, row.question, row.score, row.comment
                );
            }
            Err(reason) => {
                bad += 1;
                eprintln!("skipped line {line}: {reason}");
            }
        }
    }

    eprintln!("{good} rows read, {bad} skipped");
    Ok(())
}`,
          run: { files: FILES },
          after: [
            'Both kinds of failure become one `Result<Response, String>`, so they are reported the same way. `validate(&row).map(|()| row)` turns `Ok(())` into `Ok(row)` and leaves an `Err` as it is.',
            'The line number now comes from `enumerate`, plus 2. That is correct as long as no field contains a line break; the csv2json build takes it from the reader instead, which is always right.',
          ],
        },
      ],
    },
    {
      title: '5. Writing CSV',
      blocks: [
        {
          text: [
            '`csv::Writer` is the other direction, with `Serialize`. Writing goes through a buffer, so the last step is `flush()`: it pushes out what is left and reports a write error (a full disk, a closed pipe) that would otherwise be lost.',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::error::Error;
use std::io;

use serde::Serialize;

#[derive(Serialize)]
struct SchoolScore {
    school: String,
    answers: u64,
    average_tenths: u64,
}

fn main() -> Result<(), Box<dyn Error>> {
    let rows = [
        SchoolScore {
            school: String::from("Alexandria STEM"),
            answers: 2,
            average_tenths: 45,
        },
        SchoolScore {
            school: String::from("Giza Primary, east campus"),
            answers: 1,
            average_tenths: 20,
        },
    ];

    let mut writer = csv::Writer::from_writer(io::stdout());
    for row in &rows {
        writer.serialize(row)?;
    }
    writer.flush()?;
    Ok(())
}`,
          run: true,
          after: [
            'The header line came from the field names, and the school with a comma in its name was quoted automatically. `from_writer(io::stdout())` writes to the terminal; `Writer::from_path("scores.csv")` writes to a file.',
            'Averages are kept in tenths (45 means 4.5), the same rule as money in cents: integers until the very end.',
          ],
        },
      ],
    },
    {
      title: '6. Real-world exports: semicolons and spaces',
      blocks: [
        {
          text: [
            'Excel in many European and Arabic locales saves CSV with `;` between fields, and hand-edited files have spaces around values. `ReaderBuilder` configures the reader before opening the file:',
          ],
          path: 'src/main.rs',
          deps: DEPS,
          code: String.raw`use std::error::Error;

use csv::{ReaderBuilder, Trim};
use serde::Deserialize;

${RESPONSE}

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = ReaderBuilder::new()
        .delimiter(b';')
        .trim(Trim::All)
        .from_path("export.csv")?;

    for result in reader.deserialize() {
        let row: Response = result?;
        println!(
            "#{} {} {}: {} {:?}",
            row.evaluation_id, row.school, row.question, row.score, row.comment
        );
    }
    Ok(())
}`,
          run: { files: { 'export.csv': 'evaluation_id ; school ; question ; score ; comment\n1001 ; Alexandria STEM ; Q1 ; 5 ; Clear explanations\n1002;Cairo Language School;Q1;3;\n' } },
          after: ['`b\';\'` is a **byte** literal: one ASCII character as a `u8`, which is what the delimiter is. `Trim::All` trims headers and fields, so ` score ` still matches the `score` field.'],
        },
      ],
    },
  ],
  php: {
    text: ['The PHP version reads row by row too, and every value is a string:'],
    blocks: [
      {
        path: 'import.php',
        lang: 'php',
        code: String.raw`<?php

$file = fopen('survey.csv', 'r');
$headers = fgetcsv($file);

while (($fields = fgetcsv($file)) !== false) {
    $row = array_combine($headers, $fields);   // fails if a row has a different number of fields
    $score = (int) $row['score'];              // "five" silently becomes 0
}`,
        after: [
          'The memory behaviour is the same as Rust’s: one row at a time. The difference is in what reaches your code. `(int) "five"` is a valid score of 0 in PHP; in Rust the row is an `Err` with its line number, and you decide in one place what happens to bad rows.',
        ],
      },
    ],
  },
  practice: {
    summary: 'The csv tutorial, and an average per school',
    text: ['Skim the [csv crate tutorial](https://docs.rs/csv/latest/csv/tutorial/index.html), sections “Reading CSV” and “Writing CSV”.'],
    blocks: [
      {
        title: 'Exercise: average score per school',
        text: [
          'Read `survey.csv`, skip and report bad rows as in section 4, and write a CSV to stdout with one row per school: `school,answers,average_tenths`, sorted by school. Keep a `BTreeMap<String, (u64, u64)>` of (answers, sum of scores), then compute `sum * 10 / answers` for each.',
        ],
      },
      {
        solution: true,
        path: 'src/main.rs',
        deps: DEPS,
        code: String.raw`use std::collections::BTreeMap;
use std::error::Error;
use std::io;

use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Response {
    school: String,
    score: u8,
}

#[derive(Serialize)]
struct SchoolScore {
    school: String,
    answers: u64,
    average_tenths: u64,
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut reader = csv::Reader::from_path("survey.csv")?;
    let mut totals: BTreeMap<String, (u64, u64)> = BTreeMap::new();

    for (index, result) in reader.deserialize::<Response>().enumerate() {
        match result {
            Ok(row) if (1..=5).contains(&row.score) => {
                let entry = totals.entry(row.school).or_insert((0, 0));
                entry.0 += 1;
                entry.1 += u64::from(row.score);
            }
            Ok(row) => eprintln!(
                "skipped line {}: score {} is outside 1 to 5",
                index + 2,
                row.score
            ),
            Err(error) => eprintln!("skipped line {}: {error}", index + 2),
        }
    }

    let mut writer = csv::Writer::from_writer(io::stdout());
    for (school, (answers, sum)) in totals {
        writer.serialize(SchoolScore {
            school,
            answers,
            average_tenths: sum * 10 / answers,
        })?;
    }
    writer.flush()?;
    Ok(())
}`,
        run: { files: FILES },
        after: [
          'The struct only lists the two columns it needs; the other columns are ignored, as with JSON. `Ok(row) if …` is a match guard: the arm applies only when the condition also holds, and the next arm catches the rest.',
          '`answers` can never be 0 in the division: a school only enters the map with its first answer.',
        ],
      },
    ],
  },
  next: 'Tomorrow: rayon, and how changing iter() to par_iter() puts every core to work.',
};
