// Checks the app's assumptions against a running mock API. Read-only except where noted:
// it completes two deliveries, so restart the mock afterwards to reset its data.
// Usage: node scripts/contract-check.mjs [baseUrl]   (default http://localhost:4000)
const BASE = (process.argv[2] ?? 'http://localhost:4000').replace(/\/+$/, '');
const AUTH = { Authorization: 'Bearer courier-demo-token' };
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });

async function call(method, path, { body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...AUTH, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, json };
}

// 1. Paging with the cursor.
const pages = [];
const all = [];
let after = null;
for (let i = 0; i < 10; i++) {
  const r = await call('GET', `/deliveries?limit=25${after === null ? '' : `&after=${after}`}`);
  if (r.status !== 200) {
    check('page request', false, `status ${r.status}`);
    break;
  }
  pages.push(r.json.items.length);
  all.push(...r.json.items);
  after = r.json.next;
  if (after === null) break;
}
const ids = all.map((d) => d.id);
check('pages are 25 + 25 + 10', JSON.stringify(pages) === '[25,25,10]', JSON.stringify(pages));
check('60 records, 60 unique ids', ids.length === 60 && new Set(ids).size === 60, `${ids.length} / ${new Set(ids).size}`);
check('every amount is a number', all.every((d) => typeof d.amount === 'number'));
check('paymentMode is cash|paid', all.every((d) => d.paymentMode === 'cash' || d.paymentMode === 'paid'));

// 2. Detail shape.
const cash = all.find((d) => d.paymentMode === 'cash' && d.status !== 'delivered');
const paid = all.find((d) => d.paymentMode === 'paid' && d.status !== 'delivered');
const cashDetail = await call('GET', `/deliveries/${cash.id}`);
check('detail has cashDue = amount for cash', cashDetail.json.cashDue === cashDetail.json.amount, `${cashDetail.json.cashDue}`);
const paidDetail = await call('GET', `/deliveries/${paid.id}`);
check('detail has cashDue = 0 for paid', paidDetail.json.cashDue === 0, `${paidDetail.json.cashDue}`);
check('unknown id is 404', (await call('GET', '/deliveries/99999')).status === 404);
check('no auth is 401', (await fetch(`${BASE}/deliveries`)).status === 401);

// 3. Completion (mutates the mock).
const wrong = await call('POST', `/deliveries/${cash.id}/complete`, { body: { cashCollected: cash.amount + 1 }, headers: { 'Idempotency-Key': 'cc-wrong' } });
check('wrong cash -> 422 cash_mismatch with expected', wrong.status === 422 && wrong.json.code === 'cash_mismatch' && wrong.json.expected === cash.amount, JSON.stringify(wrong));
const afterWrong = await call('GET', `/deliveries/${cash.id}`);
check('wrong cash leaves status unchanged', afterWrong.json.status === cash.status, afterWrong.json.status);

const right = await call('POST', `/deliveries/${cash.id}/complete`, { body: { cashCollected: cash.amount }, headers: { 'Idempotency-Key': 'cc-right' } });
check('correct cash -> 200 delivered', right.status === 200 && right.json.status === 'delivered', JSON.stringify(right));
const replay = await call('POST', `/deliveries/${cash.id}/complete`, { body: { cashCollected: cash.amount }, headers: { 'Idempotency-Key': 'cc-right' } });
check('same Idempotency-Key replay is safe (200 or 409, never a second record)', replay.status === 200 || replay.status === 409, JSON.stringify(replay));
const again = await call('POST', `/deliveries/${cash.id}/complete`, { body: { cashCollected: cash.amount }, headers: { 'Idempotency-Key': 'cc-new' } });
check('new key on a delivered record -> 409', again.status === 409, JSON.stringify(again));

const paidOk = await call('POST', `/deliveries/${paid.id}/complete`, { body: { cashCollected: 0 }, headers: { 'Idempotency-Key': 'cc-paid' } });
check('paid with cashCollected 0 -> 200', paidOk.status === 200 && paidOk.json.status === 'delivered', JSON.stringify(paidOk));

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\nids used: cash ${cash.id}, paid ${paid.id}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
