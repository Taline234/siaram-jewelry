// Tests for the Google Sheets workbook copy (workbook-sync), against an in-memory fake of Google Sheets.
// Run: node --test tests/workbook-sync-test.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----\n`;

process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJservice';
process.env.RESEND_API_KEY = 'resend-key';
process.env.ORDER_NOTIFY_EMAIL = 'shop@siaram.test';
process.env.GOOGLE_SERVICE_ACCOUNT = JSON.stringify({ client_email: 'robot@siaram.iam.gserviceaccount.com', private_key: pem });
process.env.WORKBOOK_SHEET_ID = 'sheet123';
globalThis.RETRY_DELAY_MS = 0;
let refuse = null;   // a tab Google answers '500 Internal error' for, whenever a write touches it
let unavailable = 0; // how many Google Sheets answers are '503 unavailable' before it works again

const { default: workbookSync } = await import('../supabase/functions/_shared/handlers/workbook-sync.mjs');

const SALES_HEAD = ['Invoice #', 'Sale Date', 'Customer', 'Sales Channel', 'SKU', 'Batch (auto)', 'Qty'];
const col = (letter) => [...letter].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

// The fake workbook: tabs of rows (arrays of strings), like Google returns them.
let sheet;
let db;
let calls;
let emails;
let lastError;
let running;
let pastCustomers; // what the sync sent to set_past_customers
let customs;       // custom orders the database hands the sync
let customSynced;  // what the sync reported back for them

function cellsOf(range) {
  const m = /^'(.+)'!([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/.exec(decodeURIComponent(range));
  return { tab: m[1].replace(/''/g, "'"), from: col(m[2]), row: Number(m[3]), to: m[4] ? col(m[4]) : col(m[2]) };
}

beforeEach(() => {
  sheet = {
    Sales: [['Siaram finance'], SALES_HEAD,
      ['S016', '2026-10-29', 'Maya', 'In Person', 'RG-02', '=batch()', '1', '', '', '', '', 'Cash', '$90.00']],
    Customers: [['Name', 'Phone'], ['Maya', '+961 3']],
    'Custom Orders': [['Custom Orders'], ['Quotes and made-to-order pieces'], ['1) Add the design'],
      ['Order Date', 'Customer', 'Product / Description', 'SKU (custom design)'],
      ['2026-01-24', 'Ayoub', 'Custom Necklace (Efua) - CNK-01', 'CNK-01']],
    Products: [['Products'], ['SKU', 'Product Name'], ['NK-01', 'Fortune Necklace'], ['CNK-01', 'Custom Necklace (Efua)']],
    Expenses: [['Expenses'], ['Date', 'Category', 'Description', 'Amount', 'Paid To (supplier)', 'Payment Method', 'Date Paid', 'Notes'],
      ['2026-11-24', 'Gold', 'Tria restock', '236', 'Raffos', 'Cash', '2026-11-24', '']],
    'Production Batches': [['Production Batches'], ['Batch ID (auto)', 'Date Received', 'Supplier', 'SKU'],
      ['NK-01-B1', '2025-09-24', 'Raffos', 'NK-01'], ['', '', '', '']],
  };
  customs = [];
  refuse = null;
  customSynced = null;
  db = [];
  calls = [];
  emails = [];
  lastError = null;
  running = false;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    const body = init.body && u.hostname !== 'oauth2.googleapis.com' ? JSON.parse(init.body) : init.body;
    calls.push({ url: u, method: init.method || 'GET', body });
    const reply = (status, data) => new Response(JSON.stringify(data), { status });
    if (u.hostname === 'oauth2.googleapis.com') {
      const jwt = new URLSearchParams(body).get('assertion').split('.');
      const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey,
        Buffer.from(jwt[2], 'base64url'), new TextEncoder().encode(`${jwt[0]}.${jwt[1]}`));
      return ok ? reply(200, { access_token: 'tok' }) : reply(400, { error: 'invalid_grant' });
    }
    if (u.hostname === 'api.resend.com') { emails.push(body); return reply(200, { id: 'e' }); }
    if (u.hostname === 'db.test') {
      const name = u.pathname.split('/').pop();
      if (name === 'cron_secret_ok') return reply(200, body.p_secret === 'right');
      if (name === 'workbook_orders') return reply(200, db);
      if (name === 'claim_workbook_sync') { const ok = !running; running = true; return reply(200, ok); }
      if (name === 'set_past_customers') { pastCustomers = body.p; return reply(200, body.p.length); }
      if (name === 'workbook_custom_orders') return reply(200, customs);
      if (name === 'custom_orders_synced') { customSynced = body; return reply(200, null); }
      if (name === 'finish_workbook_sync') { const prev = lastError; lastError = body.p_error || null; running = false; return reply(200, prev); }
    }
    if (u.hostname === 'sheets.googleapis.com' && unavailable > 0) {
      unavailable -= 1;
      return reply(503, { error: { message: 'The service is currently unavailable.' } });
    }
    if (u.hostname === 'sheets.googleapis.com') {
      assert.equal(init.headers.authorization, 'Bearer tok');
      const path = decodeURIComponent(u.pathname.replace('/v4/spreadsheets/sheet123', ''));
      if (path === '' ) return reply(200, { sheets: Object.keys(sheet).map((title, i) => ({ properties: { title, sheetId: i + 10 } })) });
      if (path.startsWith('/values/')) {
        const { tab, from, to } = cellsOf(path.slice(8).replace(/:([A-Z]+)$/, ':$1'));
        const rows = (sheet[tab] || []).map((r) => r.slice(from, to + 1));
        return reply(200, { values: rows });
      }
      if (path === '/values:batchUpdate') {
        if (refuse && body.data.some((d) => cellsOf(d.range).tab === refuse)) return reply(500, { error: { message: 'Internal error encountered.' } });
        for (const d of body.data) {
          const { tab, from, row } = cellsOf(d.range);
          while (sheet[tab].length < row) sheet[tab].push([]);
          const r = sheet[tab][row - 1];
          d.values[0].forEach((v, i) => { while (r.length < from + i) r.push(''); r[from + i] = String(v); });
        }
        return reply(200, {});
      }
      if (path === ':batchUpdate') {
        for (const { deleteDimension: { range } } of body.requests) {
          const title = Object.keys(sheet)[range.sheetId - 10];
          sheet[title].splice(range.startIndex, 1);
        }
        return reply(200, {});
      }
    }
    return reply(404, {});
  };
  console.error = () => {};
});

const run = (secret = 'right') => workbookSync(new Request('https://siaram.test/workbook-sync',
  { method: 'POST', body: '{}', headers: { 'x-cron-secret': secret } }));

const order = (reference, extra = {}) => ({
  reference, sale_date: '2026-11-20', customer_name: 'Rana Haddad', email: 'rana@example.com', phone: '+961 70 123',
  address: 'St 1, Achrafieh, Beirut', status: 'received', payment_method: 'cash', channel: 'Website',
  voucher_code: null, voucher_amount: 0,
  items: [{ sku: 'NK-07', unit_price: 120, quantity: 1, made_to_order: false },
          { sku: 'RG-01', unit_price: 85, quantity: 1, made_to_order: false }],
  ...extra,
});

test('only the database scheduler may start a copy', async () => {
  assert.equal((await run('wrong')).status, 403);
});

test('new pieces and customers are added below the last row, leaving formula columns alone', async () => {
  db = [order('S017')];
  const out = await (await run()).json();
  assert.deepEqual(out, { added: 2, updated: 0, removed: 0, customers: 1 });
  const [a, b] = sheet.Sales.slice(3);
  assert.deepEqual(a.slice(0, 5), ['S017', '2026-11-20', 'Rana Haddad', 'Website', 'NK-07']);
  assert.equal(a[col('F')], '', 'Batch (a formula column) is not written');
  assert.equal(a[col('G')], '1');
  assert.equal(a[col('H')], '120');
  assert.equal(a[col('M')], '0', 'not delivered yet, so no cash received');
  assert.equal(b[col('E')], 'RG-01');
  assert.equal(sheet.Sales[2][col('F')], '=batch()', 'existing rows are untouched');
  assert.deepEqual(sheet.Customers[2], ['Rana Haddad', "'+961 70 123", '', 'rana@example.com', 'St 1, Achrafieh, Beirut', '', 'Website']);
  assert.equal(lastError, null);
});

test('running again adds nothing twice, and rows pasted by hand count as already there', async () => {
  db = [order('S017'), order('S016', { customer_name: 'maya', items: [{ sku: 'RG-02', unit_price: 90, quantity: 1 }], channel: 'In person' })];
  await run();
  const rows = sheet.Sales.length;
  const out = await (await run()).json();
  assert.deepEqual(out, { added: 0, updated: 0, removed: 0, customers: 0 });
  assert.equal(sheet.Sales.length, rows);
  assert.equal(sheet.Sales.filter((r) => r[0] === 'S016').length, 1);
  assert.equal(sheet.Customers.length, 3, 'Maya is matched by name whatever the capitals');
});

test('cash received is filled in once the order is delivered', async () => {
  db = [order('S017')];
  await run();
  db = [order('S017', { status: 'delivered' })];
  const out = await (await run()).json();
  assert.equal(out.updated, 2);
  assert.deepEqual(sheet.Sales.slice(3).map((r) => r[col('M')]), ['120', '85']);
});

test('the rows of a cancelled order are removed', async () => {
  db = [order('S017'), order('S018', { customer_name: 'Lea' })];
  await run();
  db = [order('S017', { status: 'cancelled' }), order('S018', { customer_name: 'Lea' })];
  const out = await (await run()).json();
  assert.equal(out.removed, 2);
  assert.deepEqual(sheet.Sales.slice(2).map((r) => r[0]), ['S016', 'S018', 'S018']);
});

test('each problem is emailed once, and a new problem is emailed too', async () => {
  sheet.Sales[1][0] = 'Invoice';
  db = [order('S017')];
  const res = await run();
  assert.equal(res.status, 500);
  assert.match(lastError, /no "Invoice #" heading/);
  assert.equal(emails.length, 1);
  assert.match(emails[0].html, /Invoice #/);
  await run();
  assert.equal(emails.length, 1, 'no second email for the same problem');
  sheet.Customers[0][0] = 'Client';
  sheet.Sales[1][0] = 'Invoice #';
  await run();
  assert.equal(emails.length, 2, 'a different problem is emailed');
  assert.match(emails[1].html, /no &quot;Name&quot; heading|no "Name" heading/);
  sheet.Customers[0][0] = 'Name';
  await run();
  assert.equal(lastError, null);
});

test('text that looks like a formula is written as text', async () => {
  db = [order('S017', { customer_name: '=HYPERLINK("x")' })];
  await run();
  assert.equal(sheet.Sales[3][col('C')], `'=HYPERLINK("x")`);
});

test('a brief Google outage (503) is tried again, with no error and no email', async () => {
  db = [order('S017')];
  unavailable = 2;
  const out = await (await run()).json();
  assert.equal(out.added, 2);
  assert.equal(lastError, null);
  assert.equal(emails.length, 0);
});

test('a longer Google outage is reported once', async () => {
  db = [order('S017')];
  unavailable = 100;
  assert.equal((await run()).status, 500);
  assert.match(lastError, /503|unavailable/);
  assert.equal(emails.length, 1);
  unavailable = 0;
});

test('the names, phones and emails on the Customers tab are sent to the database for the first-order code', async () => {
  sheet.Customers = [['Name', 'Phone', 'Instagram', 'Email'], ['Maya', '+961 3 123 456', '@maya', ''], ['Lea', '', '', 'lea@example.com'], ['', '', '', '']];
  const res = await workbookSync(new Request('https://x/functions/v1/workbook-sync', { method: 'POST', headers: { 'x-cron-secret': 'right' } }));
  assert.equal(res.status, 200);
  assert.deepEqual(pastCustomers, [{ name: 'Maya', phone: '+961 3 123 456', email: '' }, { name: 'Lea', phone: '', email: 'lea@example.com' }]);
});

test('a custom order gets a custom SKU, a Custom Orders row, and on delivery its batch and Sales row', async () => {
  const base = { id: 'c1', reference: 'CO002', order_date: '2026-12-01', channel: 'In person', customer_name: 'Hiba Saad',
    piece_type: 'Necklace', description: 'Initial H pendant', metal: 'yellow', agreed_price: 800, deposit: 400,
    payment_method: 'cash', estimated_cost: 350, status: 'In Production', updated_at: '2026-12-01T10:00:00Z',
    sku: null, workbook_ref: null, batch_added: false };
  customs = [base];
  let out = await (await run()).json();
  assert.equal(out.custom, 1);
  assert.deepEqual(sheet.Products[4].slice(0, 2), ['CNK-02', 'Custom Necklace (Initial H pendant)'], 'the next custom necklace SKU');
  assert.equal(sheet.Products[4][col('H')], 'Custom one-off');
  const row = sheet['Custom Orders'][5];
  assert.deepEqual(row.slice(0, 5), ['2026-12-01', 'Hiba Saad', 'Custom Necklace (Initial H pendant) - CNK-02', 'CNK-02', '350']);
  assert.deepEqual(row.slice(col('J'), col('Q') + 1), ['800', '400', '2026-12-01', '', '', 'Cash', 'In Production', '']);
  assert.deepEqual(customSynced.p, [{ id: 'c1', updated_at: '2026-12-01T10:00:00Z', sku: 'CNK-02', workbook_ref: 'CO002', batch_added: false }]);
  assert.equal(customSynced.p_next_custom, 3, 'the next CO number follows the tab');

  // Delivered: the rest paid, the supplier cost known.
  customs = [{ ...base, sku: 'CNK-02', workbook_ref: 'CO002', status: 'Delivered', final_payment: 400, final_payment_method: 'whish',
    delivered_on: '2026-12-10', supplier: 'Raffos', supplier_cost: 360, updated_at: '2026-12-10T10:00:00Z' }];
  db = [order('S020', { custom_id: 'c1', custom_ref: 'CO002', custom_sku: 'CNK-02', channel: 'In person', status: 'delivered',
    customer_name: 'Hiba Saad', items: [{ sku: 'CNK-02', unit_price: 800, quantity: 1, made_to_order: false }] })];
  out = await (await run()).json();
  assert.deepEqual(sheet['Custom Orders'][5].slice(col('M'), col('Q') + 1), ['400', '2026-12-10', 'Cash', 'Delivered', '2026-12-10']);
  assert.deepEqual(sheet['Production Batches'][3].slice(1, 4), ['2026-12-10', 'Raffos', 'CNK-02']);
  assert.equal(sheet['Production Batches'][3][col('J')], '360');
  const sale = sheet.Sales.find((r) => r[0] === 'S020');
  assert.equal(sale[col('E')], 'CNK-02');
  assert.equal(sale[col('M')], '', 'the payments are on the Custom Orders tab, not counted twice');
  assert.equal(sale[col('AA')], 'CO002', 'the Sales row points at the custom order');
  assert.equal(customSynced.p[0].batch_added, true);
  assert.deepEqual(sheet.Expenses[3].slice(0, 7), ['2026-12-10', 'Gold', 'Raffos custom necklace for Hiba Saad, CO002 (CNK-02)', '360',
    'Raffos', 'Cash', '2026-12-10'], 'the supplier\'s Gold bill goes on Expenses, so the stock check matches');
  assert.match(sheet.Expenses[3][7], /Added by the website when CO002 was delivered/);
});

test('a custom order whose row is not in the workbook yet waits for it before its Sales row', async () => {
  db = [order('S021', { custom_id: 'c9', custom_ref: null, custom_sku: null, channel: 'In person', status: 'delivered',
    items: [{ sku: null, unit_price: 500, quantity: 1, made_to_order: false }] })];
  await run();
  assert.equal(sheet.Sales.some((r) => r[0] === 'S021'), false);
});

test('when Google refuses one tab, the rest is written, the email names the cells, and the next run adds nothing twice', async () => {
  const base = { id: 'c3', reference: 'CO005', order_date: '2026-12-20', channel: 'In person', customer_name: 'Esme',
    piece_type: 'Earrings', description: 'Esme Earring', metal: 'yellow', agreed_price: 700, deposit: 300,
    payment_method: 'cash', estimated_cost: null, status: 'Delivered', final_payment: 400, final_payment_method: 'cash',
    delivered_on: '2026-12-23', supplier: 'Raffos', supplier_cost: 300, updated_at: '2026-12-23T08:00:00Z',
    sku: null, workbook_ref: null, batch_added: false };
  customs = [base];
  db = [order('S018', { custom_id: 'c3', custom_ref: null, custom_sku: null, channel: 'In person', status: 'delivered',
    customer_name: 'Esme', items: [{ sku: null, unit_price: 700, quantity: 1, made_to_order: false }] })];
  refuse = 'Products';
  const res = await run();
  assert.equal(res.status, 500);
  assert.match(emails[0].html, /Internal error encountered\. \(while writing Products!A5:B5, Products!D5:E5, Products!G5:I5\)/);
  assert.equal(sheet['Custom Orders'][5][2], 'Custom Earrings (Esme Earring) - CEA-01', 'the other tabs are written');
  assert.ok(sheet.Sales.some((r) => r[0] === 'S018'));
  const batchRows = sheet['Production Batches'].filter((r) => r[3] === 'CEA-01').length;
  assert.equal(batchRows, 1);

  refuse = null; // Google works again; the database still has no SKU or CO number for the order.
  await run();
  assert.deepEqual(sheet.Products.filter((r) => r[1] === 'Custom Earrings (Esme Earring)').map((r) => r[0]), ['CEA-01']);
  assert.equal(sheet['Custom Orders'].filter((r) => r[1] === 'Esme').length, 1, 'the Custom Orders row is found again');
  assert.equal(sheet['Production Batches'].filter((r) => r[3] === 'CEA-01').length, 1, 'and the batch');
  assert.equal(sheet.Sales.filter((r) => r[0] === 'S018').length, 1, 'and the Sales row');
  assert.equal(sheet.Expenses.filter((r) => String(r[2]).includes('(CEA-01)')).length, 1, 'and the supplier\'s bill');
  assert.deepEqual(customSynced.p.map((x) => [x.sku, x.workbook_ref, x.batch_added]), [['CEA-01', 'CO002', true]]);
});
