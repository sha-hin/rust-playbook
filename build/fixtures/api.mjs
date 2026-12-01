// A small stand-in for a Laravel API, used only by build/check-rust.mjs so Week 4 and 5 programs can make
// real HTTP calls and their output can be recorded. It answers the way Laravel does: JSON bodies, 404 with
// a "message", 422 with "errors", 429 with Retry-After.
//
//   node build/fixtures/api.mjs        # listens on 127.0.0.1:8000, like `php artisan serve`

import { createServer } from 'node:http';

const PORT = Number(process.env.FIXTURE_PORT || 8000);

const BOOKINGS = [
  { id: 5521, guest: 'Lina', nights: 3, status: 'confirmed' },
  { id: 5522, guest: 'Omar', nights: 7, status: 'confirmed' },
  { id: 5523, guest: 'Sara', nights: 2, status: 'pending' },
  { id: 5524, guest: 'Youssef', nights: 14, status: 'confirmed' },
  { id: 5525, guest: 'Mona', nights: 1, status: 'cancelled' },
];

// Failures that clear up after a few tries, counted per ?key= so each program gets its own sequence.
const attempts = new Map();
const attempt = key => { const n = (attempts.get(key) || 0) + 1; attempts.set(key, n); return n; };

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return raw ? JSON.parse(raw) : {}; } catch { return null; }
}

// A deterministic "sentiment" for the analysis endpoint: enough to make results checkable.
function sentiment(comment) {
  const text = (comment || '').toLowerCase();
  if (/(clear|thank|great|patient|useful|واضح|شكرا)/.test(text)) return 'positive';
  if (/(too fast|slow|confusing|boring)/.test(text)) return 'negative';
  return 'neutral';
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  const delay = Number(url.searchParams.get('delay') || 0);
  if (delay) await sleep(Math.min(delay, 10_000));
  const key = url.searchParams.get('key') || path;

  let m;
  if (req.method === 'GET' && path === '/api/health') return send(res, 200, { status: 'ok' });

  if (req.method === 'GET' && (m = path.match(/^\/api\/bookings\/(\d+)$/))) {
    const booking = BOOKINGS.find(b => b.id === Number(m[1]));
    return booking ? send(res, 200, { data: booking })
      : send(res, 404, { message: `No query results for model [App\\Models\\Booking] ${m[1]}` });
  }

  if (req.method === 'GET' && path === '/api/bookings') {
    const page = Number(url.searchParams.get('page') || 1), per = 2, last = Math.ceil(BOOKINGS.length / per);
    return send(res, 200, { data: BOOKINGS.slice((page - 1) * per, page * per), current_page: page, last_page: last, total: BOOKINGS.length });
  }

  if (req.method === 'POST' && (m = path.match(/^\/api\/bookings\/(\d+)\/reminders$/))) {
    const body = await readJson(req);
    if (body === null) return send(res, 400, { message: 'Malformed JSON.' });
    const errors = {};
    if (!body.channel) errors.channel = ['The channel field is required.'];
    else if (!['email', 'sms'].includes(body.channel)) errors.channel = ['The selected channel is invalid.'];
    if (Object.keys(errors).length) return send(res, 422, { message: Object.values(errors)[0][0], errors });
    return send(res, 201, { data: { id: 901, booking_id: Number(m[1]), channel: body.channel } });
  }

  if (req.method === 'GET' && path === '/api/slow') { await sleep(3_000); return send(res, 200, { status: 'finally' }); }

  if (req.method === 'GET' && path === '/api/unstable') {
    return attempt(key) <= 2 ? send(res, 503, { message: 'Service Unavailable' }) : send(res, 200, { status: 'ok' });
  }

  if (req.method === 'GET' && path === '/api/limited') {
    return attempt(key) <= 1 ? send(res, 429, { message: 'Too Many Attempts.' }, { 'Retry-After': '1' }) : send(res, 200, { status: 'ok' });
  }

  if (req.method === 'POST' && path === '/api/analyse') {
    const body = await readJson(req);
    if (!body || typeof body.evaluation_id !== 'number') return send(res, 422, { message: 'The evaluation id field is required.', errors: { evaluation_id: ['The evaluation id field is required.'] } });
    await sleep(100);   // a real analysis service takes time; this is what makes concurrency matter
    const comments = Array.isArray(body.comments) ? body.comments : [];
    const counts = { positive: 0, negative: 0, neutral: 0 };
    for (const c of comments) counts[sentiment(c)]++;
    return send(res, 200, { evaluation_id: body.evaluation_id, ...counts });
  }

  send(res, 404, { message: 'Not Found' });
});

server.listen(PORT, '127.0.0.1', () => { if (process.send) process.send('ready'); else console.log(`fixture API on http://127.0.0.1:${PORT}`); });
