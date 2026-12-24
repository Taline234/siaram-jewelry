// Tests for the store's Netlify functions, with Supabase and Resend replaced by fakes.
// Run: node --test tests/store-functions-test.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJservice';
process.env.RESEND_API_KEY = 'resend-key';
process.env.ORDER_NOTIFY_EMAIL = 'shop@siaram.test';

const { default: placeOrder } = await import('../supabase/functions/_shared/handlers/place-order.mjs');
const { default: checkVoucher } = await import('../supabase/functions/_shared/handlers/check-voucher.mjs');
const { default: deleteAccount } = await import('../supabase/functions/_shared/handlers/delete-account.mjs');
const { default: inactiveAccounts } = await import('../supabase/functions/_shared/handlers/inactive-accounts.mjs');
const { default: exportSales } = await import('../supabase/functions/_shared/handlers/export-sales.mjs');
const { collectionAmount } = await import('../supabase/functions/_shared/wakilni.mjs');
const { default: orderStatus } = await import('../supabase/functions/_shared/handlers/order-status.mjs');
const { default: courierBook } = await import('../supabase/functions/_shared/handlers/courier-book.mjs');
const { default: courierSync } = await import('../supabase/functions/_shared/handlers/courier-sync.mjs');
const { default: courierCancel } = await import('../supabase/functions/_shared/handlers/courier-cancel.mjs');
const { default: customRequest } = await import('../supabase/functions/_shared/handlers/custom-request.mjs');
const { default: serviceRequest } = await import('../supabase/functions/_shared/handlers/service-request.mjs');
const { default: voucherRequest } = await import('../supabase/functions/_shared/handlers/voucher-request.mjs');
const { default: voucherSend } = await import('../supabase/functions/_shared/handlers/voucher-send.mjs');
const { default: recordSale } = await import('../supabase/functions/_shared/handlers/record-sale.mjs');
const { default: newsletterSubscribe } = await import('../supabase/functions/_shared/handlers/newsletter-subscribe.mjs');
const { default: newsletterUnsubscribe } = await import('../supabase/functions/_shared/handlers/newsletter-unsubscribe.mjs');
const { salesCsv, customersCsv, workbookXlsx } = await import('../supabase/functions/_shared/workbook.mjs');

let calls;
let handlers;
beforeEach(() => {
  calls = [];
  handlers = {};
  globalThis.fetch = async (url, init = {}) => {
    const call = { url: String(url), method: init.method || 'GET', headers: init.headers || {},
                   body: init.body ? JSON.parse(init.body) : null };
    calls.push(call);
    const path = new URL(call.url).pathname;
    const handler = handlers[path] || (path === '/emails' ? () => [200, { id: 'e1' }] : () => [404, {}]);
    const [status, body] = handler(call);
    return new Response(JSON.stringify(body), { status });
  };
  console.error = () => {};
  console.warn = () => {};
  console.log = () => {};
});

const request = (path, body, headers = {}) =>
  new Request(`https://siaram.test${path}`, { method: 'POST', body: JSON.stringify(body), headers });

const savedOrder = {
  reference: 'S016', customer_name: 'Rana <b>Haddad</b>', email: 'rana@example.com', phone: '70',
  governorate: 'Beirut', city: 'Achrafieh', street: 'St 1', building: null, floor: null, notes: null,
  subtotal: 205, delivery_fee: null, voucher_code: null, voucher_amount: 0, total: 205,
  items: [{ sku: 'NK-07', name: 'V-Bird Necklace', unit_price: 120, quantity: 1, metal: 'yellow', size: '', made_to_order: false },
          { sku: 'RG-01', name: 'Crescent Moon Ring', unit_price: 85, quantity: 1, metal: 'rose', size: 'EU 52', made_to_order: true }],
};

const emails = () => calls.filter((c) => c.url === 'https://api.resend.com/emails').map((c) => c.body);

test('guest order is saved and both emails are sent', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [200, savedOrder];
  const res = await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut', city: 'A', street: 'S',
    age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: '2', price: 1 }],
  }));
  assert.equal(res.status, 200);
  const rpc = calls.find((c) => c.url.endsWith('/rpc/place_order'));
  assert.equal(rpc.body.p_user_id, null);
  assert.equal(rpc.body.p.age_confirmed, true);
  assert.equal(rpc.body.p.payment_method, 'cash', 'website orders are cash');
  assert.deepEqual(rpc.body.p.items, [{ slug: 'v-bird-necklace', quantity: 2, metal: 'yellow', size: '', stone: '' }], 'browser prices are dropped');
  assert.equal(rpc.headers.apikey, 'eyJservice');
  assert.equal(rpc.headers.authorization, 'Bearer eyJservice', 'legacy JWT key is also sent as Bearer');

  const [customer, shop] = emails();
  assert.deepEqual(customer.to, ['rana@example.com']);
  assert.match(customer.html, /pay <strong>\$120\.00<\/strong>\s+in cash to the driver/);
  assert.match(customer.html, /Tracking is available when your order is dispatched/);
  assert.match(customer.html, /Delivery<\/td><td align="right" style="padding:6px 0">Confirmed before dispatch/);
  assert.match(customer.html, /plus the delivery fee, which we confirm before dispatch/);
  assert.deepEqual(shop.to, ['shop@siaram.test']);
  assert.equal(shop.reply_to, 'rana@example.com');
  assert.match(shop.subject, /S016/);
  assert.match(shop.html, /NK-07 &middot; V-Bird Necklace/, 'the shop email shows the SKU');
  assert.match(customer.html, /Crescent Moon Ring &times; 1<br><span[^>]*>18k rose gold &middot; EU 52 &middot; Made to order \(usually 7–10 days, up to 2–3 weeks in busy seasons; paid by Whish\)<\/span>/,
    'emails show metal, size and whether the piece is made to order');
  assert.match(customer.html, /V-Bird Necklace &times; 1<br><span[^>]*>18k yellow gold &middot; In stock<\/span>/);
  assert.match(customer.html, /You will pay <strong>\$120\.00<\/strong>\s+in cash/);
  assert.match(customer.html, /made-to-order pieces \(<strong>\$85\.00<\/strong>\) are paid by Whish/);
  assert.match(shop.subject, /\$120\.00 cash \+ \$85\.00 Whish/);
  assert.match(shop.html, /Made to order:<\/strong> send the customer a Whish\s+payment link on WhatsApp for the 50% deposit, \$42\.50/);
  assert.match(shop.html, /send a second link for the remaining \$42\.50, before delivery/);
  assert.doesNotMatch(customer.html, /NK-07/, 'the customer email does not');
  assert.match(shop.html, /For your finance workbook/, 'the shop email lists rows for the finance workbook');
  assert.match(shop.html, /<td[^>]*>S016<\/td><td[^>]*>\d\d\/\d\d\/\d{4}<\/td><td[^>]*>Rana &lt;b&gt;Haddad&lt;\/b&gt;<\/td><td[^>]*>Website<\/td><td[^>]*>NK-07<\/td><td[^>]*>1<\/td><td[^>]*>120\.00<\/td><td[^>]*>Percentage<\/td><td[^>]*>0<\/td><td[^>]*>Cash<\/td>/,
    'rows follow the Sales tab columns');
  assert.match(shop.html, /<td[^>]*>RG-01<\/td><td[^>]*>1<\/td><td[^>]*>85\.00<\/td><td[^>]*>Percentage<\/td><td[^>]*>0<\/td><td[^>]*>Whish<\/td>/, 'made-to-order pieces are paid by Whish');
  assert.doesNotMatch(customer.html, /finance workbook/, 'customers do not see it');
  assert.deepEqual(customer.attachments.map((a) => a.filename), ['Siaram-receipt-S016.pdf', 'Siaram-care-and-warranty-S016.pdf'],
    'the customer gets the receipt and the care and warranty card');
  assert.deepEqual(shop.attachments.map((a) => a.filename), ['Siaram-receipt-S016.pdf'], 'the shop gets the receipt');
  const pdf = Buffer.from(customer.attachments[0].content, 'base64');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-', 'the receipt is a PDF');
  assert.doesNotMatch(shop.html, /<b>Haddad/, 'customer text is escaped in emails');
});

test('an order with everything in stock is sent to the courier automatically, after the emails', async () => {
  const inStock = { ...savedOrder, items: [savedOrder.items[0]], fulfilment: 'delivery' };
  handlers['/rest/v1/rpc/place_order'] = () => [200, inStock];
  handlers['/rest/v1/rpc/auto_ready_order'] = () => [200, true];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut', city: 'A', street: 'S',
    age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  const order = calls.map((c) => c.url);
  const ready = order.findIndex((u) => u.endsWith('/rpc/auto_ready_order'));
  assert.ok(ready > order.lastIndexOf('https://api.resend.com/emails'), 'booked only after both emails are sent');
  assert.equal(calls[ready].body.p_reference, 'S016');
  assert.match(emails()[1].html, /being booked with Wakilni now/);
});

test('an order with a made-to-order piece waits for you to set it ready', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [200, savedOrder];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut', city: 'A', street: 'S',
    age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  assert.ok(!calls.some((c) => c.url.endsWith('/rpc/auto_ready_order')));
  assert.match(emails()[1].html, /set the order to <strong>ready<\/strong> to book Wakilni/);
});

test('pay online: the order waits for the Whish payment, and the driver collects only the delivery fee', async () => {
  const online = { ...savedOrder, items: [savedOrder.items[0]], total: 120, subtotal: 120, payment_method: 'whish', delivery_fee: 5, fulfilment: 'delivery' };
  handlers['/rest/v1/rpc/place_order'] = () => [200, online];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut', city: 'A', street: 'S',
    age_confirmed: true, payment_method: 'whish', items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.payment_method, 'whish', 'the choice is passed on');
  assert.ok(!calls.some((c) => c.url.endsWith('/rpc/auto_ready_order')), 'not booked before it is paid');
  const [customer, shop] = emails();
  assert.match(customer.html, /Whish payment link on WhatsApp for <strong>\$120\.00<\/strong>/);
  assert.match(customer.html, /You will pay <strong>\$5\.00<\/strong>\s+in cash to the driver when your order arrives for delivery/);
  assert.match(shop.html, /<strong>Pay online:<\/strong> send the customer a Whish\s+payment link on WhatsApp for \$120\.00/);
  assert.match(shop.html, /Once the Whish payment arrives, set the order to <strong>ready<\/strong>/);
  assert.equal(collectionAmount(online), 5, 'the driver collects only the delivery fee');
  calls.length = 0;
  await placeOrder(request('/api/place-order', { customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut',
    city: 'A', street: 'S', age_confirmed: true, payment_method: 'bitcoin', items: [{ slug: 'v-bird-necklace', quantity: 1 }] }));
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.payment_method, 'cash', 'anything else is cash on delivery');
});

test('abroad: always Whish, shipping quoted on WhatsApp, customs paid by the customer, never Wakilni', async () => {
  const abroad = { ...savedOrder, items: [savedOrder.items[0]], total: 120, subtotal: 120, payment_method: 'whish', delivery_fee: null,
                   fulfilment: 'international', governorate: null, country: 'France', postal_code: '75008', city: 'Paris', street: '1 Rue X' };
  handlers['/rest/v1/rpc/place_order'] = () => [200, abroad];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '+33 6', fulfilment: 'international', country: 'France', postal_code: '75008',
    city: 'Paris', street: '1 Rue X', payment_method: 'cash', age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  const sent = calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p;
  assert.equal(sent.fulfilment, 'international');
  assert.equal(sent.payment_method, 'whish', 'orders abroad are paid by Whish payment link, never cash');
  assert.equal(sent.country, 'France');
  assert.ok(!calls.some((c) => c.url.endsWith('/rpc/auto_ready_order')), 'never booked with Wakilni');
  const [customer, shop] = emails();
  assert.match(customer.html, /Whish payment link on WhatsApp for <strong>\$120\.00<\/strong> for your in-stock\s+pieces, plus the shipping/);
  assert.match(customer.html, /Customs clearance, import duties and taxes in your country are paid by you/);
  assert.match(customer.html, /Shipping outside Lebanon<\/td><td align="right" style="padding:6px 0">Quoted on WhatsApp/);
  assert.match(customer.html, /Paris, 75008, France/);
  assert.doesNotMatch(customer.html, /driver|cash/i);
  assert.match(shop.html, /<strong>Outside Lebanon \(France\):<\/strong>\s+not booked with Wakilni/);
});

test('pick-up: free, no courier, cash at pick-up, and we arrange the time on WhatsApp', async () => {
  const pickup = { ...savedOrder, items: [savedOrder.items[0]], total: 120, subtotal: 120, payment_method: 'cash', delivery_fee: 0,
                   fulfilment: 'collection', governorate: null, city: null, street: null, pickup_date: '2026-12-08', pickup_time: '11:00' };
  handlers['/rest/v1/rpc/place_order'] = () => [200, pickup];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', fulfilment: 'collection', pickup_date: '2026-12-08', pickup_time: '11:00',
    age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.fulfilment, 'collection', 'the choice is passed on');
  assert.ok(!calls.some((c) => c.url.endsWith('/rpc/auto_ready_order')), 'a pick-up is never booked with the courier');
  const [customer, shop] = emails();
  assert.match(customer.html, /You will pay <strong>\$120\.00<\/strong> in cash when you pick up your order/);
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.pickup_date, '2026-12-08', 'the chosen day is passed on');
  assert.match(customer.html, /Pick-up is free, on <strong>Tuesday 8 December 2026 at 11:00 am<\/strong>\. We will message you on WhatsApp to confirm your time/);
  assert.match(shop.html, /on <strong>Tuesday 8 December 2026 at 11:00 am<\/strong>/);
  assert.match(customer.html, /<td style="padding:6px 0">Pick-up<\/td><td align="right" style="padding:6px 0">Free<\/td>/);
  assert.doesNotMatch(customer.html, /Deliver to|driver/);
  assert.match(shop.html, /<strong>Pick-up:<\/strong> the customer collects/);
  assert.match(shop.html, /\(cash at pick-up\)/);
  assert.match(shop.html, /the customer is emailed that it is ready to pick up/);
});

test('cash on delivery order tells the customer to pay the driver', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [200, { ...savedOrder, payment_method: 'cash', delivery_fee: 5 }];
  await placeOrder(request('/api/place-order', {
    customer_name: 'Rana', email: 'rana@example.com', phone: '70', governorate: 'Beirut', city: 'A', street: 'S',
    payment_method: 'cash', age_confirmed: true, items: [{ slug: 'v-bird-necklace', quantity: 1 }],
  }));
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.payment_method, 'cash');
  const [customer, shop] = emails();
  assert.match(customer.html, /pay <strong>\$125\.00<\/strong>\s+in cash to the driver when your order arrives \(\$120\.00 for your jewellery and \$5\.00 for delivery\)/);
  assert.match(customer.html, /Delivery<\/td><td align="right" style="padding:6px 0">\$5\.00/);
  assert.match(customer.html, /Total to pay in cash on delivery<\/td><td[^>]*>\$125\.00/);
  assert.match(customer.html, /Tracking is available when your order is dispatched/);
  assert.doesNotMatch(customer.html, /via Whish/);
  assert.match(shop.subject, /\$120\.00 cash/);
  assert.match(shop.html, /cash on delivery/);
});

test('any other payment method is sent as cash', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [200, savedOrder];
  await placeOrder(request('/api/place-order', { payment_method: 'card', age_confirmed: true, items: [] }));
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.payment_method, 'cash');
});

test('a repeated submission sends no second set of emails', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [200, { ...savedOrder, duplicate: true }];
  const res = await placeOrder(request('/api/place-order', { submission_id: 'abc', age_confirmed: true, items: [] }));
  assert.equal(res.status, 200);
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/place_order')).body.p.submission_id, 'abc');
  assert.equal(emails().length, 0);
});

test('signed-in order is linked to the account', async () => {
  handlers['/auth/v1/user'] = (c) => c.headers.authorization === 'Bearer user-token'
    ? [200, { id: 'user-1', email: 'rana@example.com' }] : [401, {}];
  handlers['/rest/v1/rpc/place_order'] = () => [200, savedOrder];
  await placeOrder(request('/api/place-order', { items: [], age_confirmed: false },
    { authorization: 'Bearer user-token' }));
  const rpc = calls.find((c) => c.url.endsWith('/rpc/place_order'));
  assert.equal(rpc.body.p_user_id, 'user-1');
  assert.equal(rpc.body.p.age_confirmed, true, 'account holders are already verified as 18+');
});

test('new-style secret keys are sent only as apikey', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_abc';
  try {
    handlers['/rest/v1/rpc/place_order'] = () => [200, savedOrder];
    await placeOrder(request('/api/place-order', { items: [] }));
    const rpc = calls.find((c) => c.url.endsWith('/rpc/place_order'));
    assert.equal(rpc.headers.apikey, 'sb_secret_abc');
    assert.equal(rpc.headers.authorization, undefined);
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJservice';
  }
});

test('rule errors from the database are shown to the customer', async () => {
  handlers['/rest/v1/rpc/place_order'] = () =>
    [400, { code: 'P0001', message: 'Sorry, we do not currently deliver to South.' }];
  const res = await placeOrder(request('/api/place-order', { items: [] }));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Sorry, we do not currently deliver to South.' });
  assert.equal(emails().length, 0);
});

test('unexpected database errors are not leaked', async () => {
  handlers['/rest/v1/rpc/place_order'] = () => [500, { code: '42883', message: 'function does not exist' }];
  const res = await placeOrder(request('/api/place-order', { items: [] }));
  assert.equal(res.status, 500);
  assert.doesNotMatch((await res.json()).error, /function/);
});

test('spam-trap field rejects the request', async () => {
  const res = await placeOrder(request('/api/place-order', { website: 'http://spam', items: [] }));
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

test('voucher check returns balance but not the recipient name', async () => {
  handlers['/rest/v1/rpc/check_voucher'] = () =>
    [200, { code: 'SIARAM-AAAA-BBBB', balance: 50, expires_at: '2027-01-01', recipient_name: 'Lea' }];
  const res = await checkVoucher(request('/api/check-voucher', { code: 'siaram-aaaa-bbbb', email: 'lea@example.com', phone: '70' }));
  assert.deepEqual(await res.json(), { code: 'SIARAM-AAAA-BBBB', balance: 50, expires_at: '2027-01-01' });
  assert.deepEqual(calls.find((c) => c.url.endsWith('/rpc/check_voucher')).body,
    { p_code: 'siaram-aaaa-bbbb', p_email: 'lea@example.com', p_phone: '70' }, 'recipient details are passed on');
});

test('expired voucher message reaches the customer', async () => {
  handlers['/rest/v1/rpc/check_voucher'] = () => [400, { code: 'P0001', message: 'This gift voucher expired on 01 Mar 2026.' }];
  const res = await checkVoucher(request('/api/check-voucher', { code: 'X' }));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /expired on/);
});

test('delete-account requires a signed-in user', async () => {
  const res = await deleteAccount(request('/api/delete-account', {}));
  assert.equal(res.status, 401);
  assert.ok(!calls.some((c) => c.method === 'DELETE'));
});

test('delete-account deletes the signed-in user only', async () => {
  handlers['/auth/v1/user'] = () => [200, { id: 'user-1', email: 'rana@example.com' }];
  handlers['/auth/v1/admin/users/user-1'] = () => [200, {}];
  const res = await deleteAccount(request('/api/delete-account', {}, { authorization: 'Bearer t' }));
  assert.equal(res.status, 200);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/admin/users/user-1')));
});

const cronRequest = (secret) => new Request('https://siaram.test/functions/v1/inactive-accounts',
  { method: 'POST', body: '{}', headers: secret ? { 'x-cron-secret': secret } : {} });

test('only the database scheduler can start the inactivity job', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = (c) => [200, c.body.p_secret === 'right'];
  assert.equal((await inactiveAccounts(cronRequest())).status, 403);
  assert.equal((await inactiveAccounts(cronRequest('wrong'))).status, 403);
  assert.ok(!calls.some((c) => c.url.endsWith('/inactivity_due')), 'nothing is looked up without the secret');
});

test('inactivity job emails, marks, and deletes', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/inactivity_due'] = () => [200, [
    { user_id: 'u1', email: 'a@x.com', first_name: 'Rana', action: 'reminder' },
    { user_id: 'u2', email: 'b@x.com', first_name: 'Maya', action: 'deletion_notice' },
    { user_id: 'u3', email: 'c@x.com', first_name: 'Lea', action: 'delete' },
  ]];
  handlers['/rest/v1/rpc/mark_inactivity_email'] = () => [200, null];
  handlers['/auth/v1/admin/users/u3'] = () => [200, {}];
  assert.deepEqual(await (await inactiveAccounts(cronRequest('right'))).json(), { processed: 3 });
  const marks = calls.filter((c) => c.url.endsWith('/mark_inactivity_email')).map((c) => c.body);
  assert.deepEqual(marks, [{ p_user_id: 'u1', p_action: 'reminder' }, { p_user_id: 'u2', p_action: 'deletion_notice' }]);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/admin/users/u3')));
  assert.deepEqual(emails().map((e) => e.subject), [
    'We miss you at Siaram Jewelry',
    'Your Siaram account will be deleted in 30 days',
    'Your Siaram account has been deleted',
  ]);
});

test('inactivity email is retried tomorrow if sending fails', async () => {
  handlers['/rest/v1/rpc/inactivity_due'] = () => [200, [{ user_id: 'u1', email: 'a@x.com', first_name: 'R', action: 'reminder' }]];
  handlers['/emails'] = () => [500, {}];
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  await inactiveAccounts(cronRequest('right'));
  assert.ok(!calls.some((c) => c.url.endsWith('/mark_inactivity_email')));
});

// ---------------------------------------------------------------- workbook backup download
const exportOrders = [
  { reference: 'S017', sale_date: '2026-11-02', customer_name: 'Rana Haddad', email: 'rana@example.com', phone: '70',
    address: 'St 1, Achrafieh, Beirut', status: 'delivered', payment_method: 'cash', voucher_code: 'GV0001-AAAAAA', voucher_amount: 100,
    items: [{ sku: 'BR-02', unit_price: 450, quantity: 1 }, { sku: 'EA-04', unit_price: 120, quantity: 2 }] },
  { reference: 'S018', sale_date: '2026-11-03', customer_name: 'Lea "Lou" Khoury', email: 'lea@example.com', phone: '71',
    address: '', status: 'received', payment_method: 'cash', voucher_code: null, voucher_amount: 0,
    items: [{ sku: 'NK-01', unit_price: 490, quantity: 1 }] },
];

test('the sales download matches the Sales tab columns and leaves formula columns empty', () => {
  const lines = salesCsv(exportOrders).replace(/^\uFEFF/, '').trim().split('\r\n').map((l) => l.split(','));
  assert.equal(lines[0].length, 27, 'columns A to AA');
  assert.equal(lines[0][24], 'Gift Voucher Code');
  assert.equal(lines[0][26], 'Custom Order #');
  assert.deepEqual(lines[1], ['S017', '2026-11-02', 'Rana Haddad', 'Website', 'BR-02', '', '1', '450.00', 'Percentage', '0', '',
    'Cash', '350.00', '', '', '', '', '', '', '', '', '', '', '', 'GV0001-AAAAAA', '100.00', '']);
  assert.deepEqual(lines[2].slice(0, 13), ['S017', '2026-11-02', 'Rana Haddad', 'Website', 'EA-04', '', '2', '120.00', 'Percentage', '0', '', 'Cash', '240.00']);
  assert.equal(lines[2][24], '', 'the voucher is used up on the first piece');
  assert.equal(lines[3][12], '0.00', 'nothing counts as received before delivery');
});

test('the customers download lists each customer once, quoting names with commas or quotes', () => {
  const csv = customersCsv([...exportOrders, exportOrders[0]]);
  assert.equal(csv.trim().split('\r\n').length, 3);
  assert.match(csv, /"Lea ""Lou"" Khoury",71,,lea@example.com,,,Website/);
});

test('only the owner can download the workbook files', async () => {
  let who = { email: 'rana@example.com', email_confirmed_at: '2026-01-01' };
  handlers['/auth/v1/user'] = () => [200, who];
  handlers['/rest/v1/rpc/sales_export'] = () => [200, exportOrders];
  const get = (q) => exportSales(new Request(`https://siaram.test/api/export-sales?${q}`, { headers: { authorization: 'Bearer t' } }));

  assert.equal((await exportSales(new Request('https://siaram.test/api/export-sales?check=1'))).status, 401);
  assert.deepEqual(await (await get('check=1')).json(), { owner: false }, 'a customer is not the owner');
  assert.equal((await get('kind=sales')).status, 403, 'and cannot download');
  who = { email: 'SiaramJewelry@hotmail.com', email_confirmed_at: null };
  assert.deepEqual(await (await get('check=1')).json(), { owner: false }, 'the owner email must be confirmed');
  who = { email: 'SiaramJewelry@hotmail.com', email_confirmed_at: '2026-01-01' };
  assert.deepEqual(await (await get('check=1')).json(), { owner: true });

  const res = await get('kind=sales&from=2026-11-01&to=bad');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /Siaram-website-sales-from-2026-11-01\.csv/);
  assert.match(await res.text(), /S018,2026-11-03/);
  assert.deepEqual(calls.find((c) => c.url.endsWith('/rpc/sales_export')).body, { p_from: '2026-11-01', p_to: null });
  const bytes = Buffer.from(await (await get('kind=customers')).arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'starts with the marker Excel needs for accents');
  assert.match(bytes.toString('utf8', 3), /^Name,Phone/);
});

test('the website on another domain may call the functions', async () => {
  const { withCors } = await import('../supabase/functions/_shared/http.mjs');
  const wrapped = withCors(checkVoucher);
  const pre = await wrapped(new Request('https://x.supabase.co/functions/v1/check-voucher', { method: 'OPTIONS' }));
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  const res = await wrapped(request('/functions/v1/check-voucher', {}));
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.equal(res.status, 400);
});

// ---------------------------------------------------------------- "on its way" email
const dispatchRequest = (secret, body = { order_id: 'o1' }) => new Request('https://siaram.test/functions/v1/order-status',
  { method: 'POST', body: JSON.stringify(body), headers: secret ? { 'x-cron-secret': secret } : {} });
const dispatched = { ...savedOrder, reference: 'S017', status: 'dispatched', tracking_number: 'WAK-123', delivery_fee: 5 };

test('only the database can ask for the "on its way" email', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = (c) => [200, c.body.p_secret === 'right'];
  assert.equal((await orderStatus(dispatchRequest())).status, 403);
  assert.equal((await orderStatus(dispatchRequest('wrong'))).status, 403);
  assert.ok(!calls.some((c) => c.url.endsWith('/claim_dispatch_email')));
});

test('a dispatched order emails the customer once, with the tracking number and the cash to pay', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_dispatch_email'] = () => [200, true];
  handlers['/rest/v1/rpc/order_summary'] = () => [200, dispatched];
  assert.deepEqual(await (await orderStatus(dispatchRequest('right'))).json(), { sent: true });
  const [mail] = emails();
  assert.equal(mail.to[0], 'rana@example.com');
  assert.equal(mail.subject, 'Your Siaram order S017 is on its way');
  assert.match(mail.html, /Wakilni tracking number: <strong>WAK-123<\/strong>/);
  assert.match(mail.html, /\$125\.00<\/strong> in cash ready for the driver, including the \$5\.00 delivery fee/);

  calls.length = 0;
  handlers['/rest/v1/rpc/claim_dispatch_email'] = () => [200, false];
  assert.deepEqual((await (await orderStatus(dispatchRequest('right'))).json()).sent, false);
  assert.equal(emails().length, 0, 'a second request sends nothing');
});

test('a pick-up order set to ready emails the customer that it is ready to pick up', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_dispatch_email'] = () => [200, true];
  handlers['/rest/v1/rpc/order_summary'] = () => [200, { ...dispatched, status: 'ready', fulfilment: 'collection', delivery_fee: 0,
    tracking_number: null, items: [savedOrder.items[0]], total: 120, subtotal: 120, payment_method: 'cash',
    pickup_date: '2026-12-08', pickup_time: '15:00' }];
  assert.deepEqual(await (await orderStatus(dispatchRequest('right'))).json(), { sent: true });
  const [mail] = emails();
  assert.equal(mail.subject, 'Your Siaram order S017 is ready to pick up');
  assert.match(mail.html, /ready to pick up on <strong>Tuesday 8 December 2026 at 3:00 pm<\/strong>/);
  assert.match(mail.html, /message you on WhatsApp to confirm/);
  assert.match(mail.html, /Please bring <strong>\$120\.00<\/strong> in cash/);
  assert.doesNotMatch(mail.html, /Wakilni|driver/);
});

test('the "on its way" email gives the customer a link to track the parcel', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_dispatch_email'] = () => [200, true];
  handlers['/rest/v1/rpc/order_summary'] = () => [200, { ...dispatched, courier_tracking_url: 'https://track.wakilni.com/WK1' }];
  await orderStatus(dispatchRequest('right'));
  assert.match(emails()[0].html, /<a href="https:\/\/track\.wakilni\.com\/WK1"[^>]*>Track your parcel<\/a>/);
});

test('if the email fails, the order can be emailed again later', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_dispatch_email'] = (c) => [200, !c.body.p_release];
  handlers['/rest/v1/rpc/order_summary'] = () => [200, dispatched];
  handlers['/emails'] = () => [500, {}];
  assert.equal((await orderStatus(dispatchRequest('right'))).status, 502);
  assert.ok(calls.some((c) => c.url.endsWith('/claim_dispatch_email') && c.body.p_release === true));
});


// ---------------------------------------------------------------- Wakilni courier
const courierRequest = (fn, secret = 'right', body = { order_id: 'o1' }) =>
  new Request(`https://siaram.test/functions/v1/${fn}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-cron-secret': secret } });
const readyOrder = { ...savedOrder, reference: 'S017', status: 'ready', delivery_fee: 5, floor: '3', building: 'Rose Bldg',
                     pickup_area: 'Achrafieh', pickup_floor: 2 };
function wakilniOk() {
  process.env.WAKILNI_KEY = 'k'; process.env.WAKILNI_SECRET = 's';
  handlers['/rest/v1/rpc/cron_secret_ok'] = (c) => [200, c.body.p_secret === 'right'];
  handlers['/api/v2/third_party/auth_token'] = () => [200, { message: 'ok', token: 'TOKEN' }];
  handlers['/api/v2/clients/start_bulk'] = () => [200, { message: 'Bulk order opened', bulk_id: 77 }];
  handlers['/api/v2/clients/add_delivery/77'] = () => [200, { message: 'Delivery order added', delivery_id: 98765,
    tracking_id: 'WK1', tracking_url: 'https://track.wakilni.com/WK1', barcode_label: Buffer.from('png').toString('base64') }];
  handlers['/api/v2/clients/end_bulk/77'] = () => [200, { message: 'Closed Bulk order', bulk_id: 77 }];
}

test('only the database can book the courier', async () => {
  wakilniOk();
  assert.equal((await courierBook(courierRequest('courier-book', 'wrong'))).status, 403);
  assert.equal((await courierSync(courierRequest('courier-sync', 'wrong'))).status, 403);
  assert.ok(!calls.some((c) => c.url.includes('wakilni')));
});

test('a ready order is booked with Wakilni as cash on delivery, and you get the label', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/claim_courier_booking'] = () => [200, true];
  handlers['/rest/v1/rpc/courier_booking_details'] = () => [200, readyOrder];
  handlers['/rest/v1/rpc/record_courier_booking'] = () => [200, null];
  const res = await courierBook(courierRequest('courier-book'));
  assert.deepEqual(await res.json(), { booked: true, tracking_id: 'WK1' });
  const auth = calls.find((c) => c.url.includes('/auth_token'));
  assert.match(auth.url, /key=k&secret=s/);
  const bulk = calls.find((c) => c.url.endsWith('/start_bulk'));
  assert.equal(bulk.headers.authorization, 'Bearer TOKEN');
  assert.deepEqual(bulk.body, { location_id: 1, area: 'Achrafieh', floor: 2 });
  const d = calls.find((c) => c.url.endsWith('/add_delivery/77')).body;
  assert.equal(d.waybill, 'S017');
  assert.equal(d.receiver_first_name, 'Rana');
  assert.equal(d.receiver_area, 'Achrafieh');
  assert.equal(d.receiver_floor, 3);
  assert.equal(d.currency, 1);
  assert.equal(d.cash_collection_type_id, 52);
  assert.equal(d.collection_amount, 125, 'the in-stock jewellery ($120) plus the $5 delivery fee; the made-to-order piece is paid by Whish');
  assert.deepEqual(d.packages[0], { quantity: 1, type_id: 59, name: 'Jewellery', sku: 'NK-07, RG-01' });
  assert.ok(calls.some((c) => c.url.endsWith('/end_bulk/77')), 'the pickup is closed so Wakilni receives it');
  const saved = calls.find((c) => c.url.endsWith('/record_courier_booking')).body;
  assert.deepEqual([saved.p_courier_order_id, saved.p_tracking], [98765, 'WK1']);
  const [mail] = emails();
  assert.equal(mail.to[0], 'shop@siaram.test');
  assert.match(mail.subject, /Wakilni booked for S017/);
  assert.match(mail.html, /\$125\.00<\/strong> in cash on delivery/);
  assert.equal(mail.attachments[0].filename, 'wakilni-label-S017.png');
});

test('if Wakilni sends no tracking link, one is made from the tracking number', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/claim_courier_booking'] = () => [200, true];
  handlers['/rest/v1/rpc/courier_booking_details'] = () => [200, readyOrder];
  handlers['/rest/v1/rpc/record_courier_booking'] = () => [200, null];
  handlers['/api/v2/clients/add_delivery/77'] = () => [200, { delivery_id: 98765, tracking_id: 'WK9' }];
  await courierBook(courierRequest('courier-book'));
  assert.equal(calls.find((c) => c.url.endsWith('/record_courier_booking')).body.p_url, 'https://track.wakilni.com/WK9');
});

test('a gift goes to the recipient, with the sender as second phone', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/claim_courier_booking'] = () => [200, true];
  handlers['/rest/v1/rpc/courier_booking_details'] = () => [200, { ...readyOrder, is_gift: true,
    gift_recipient_name: 'Maya Khoury', gift_recipient_phone: '71', total: 0 }];
  handlers['/rest/v1/rpc/record_courier_booking'] = () => [200, null];
  await courierBook(courierRequest('courier-book'));
  const d = calls.find((c) => c.url.endsWith('/add_delivery/77')).body;
  assert.deepEqual([d.receiver_first_name, d.receiver_last_name, d.receiver_phone_number, d.receiver_secondary_phone_number],
                   ['Maya', 'Khoury', '71', '70']);
  assert.equal(d.receiver_email, undefined);
  assert.equal(d.collection_amount, 5, 'a voucher-paid gift: only the delivery fee is collected');
});

test('a booking Wakilni refuses is recorded and you are told why', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/claim_courier_booking'] = () => [200, true];
  handlers['/rest/v1/rpc/courier_booking_details'] = () => [200, readyOrder];
  handlers['/rest/v1/rpc/record_courier_booking'] = () => [200, null];
  handlers['/api/v2/clients/add_delivery/77'] = () => [422, { message: 'The given data was invalid.',
    errors: { receiver_area: ['Area not found.'] } }];
  assert.equal((await courierBook(courierRequest('courier-book'))).status, 502);
  const saved = calls.find((c) => c.url.endsWith('/record_courier_booking')).body;
  assert.match(saved.p_error, /Area not found/);
  const [mail] = emails();
  assert.match(mail.subject, /Wakilni booking failed for S017/);
  assert.match(mail.html, /Area not found/);
});

test('without a pickup area nothing is sent to Wakilni', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/claim_courier_booking'] = () => [200, true];
  handlers['/rest/v1/rpc/courier_booking_details'] = () => [200, { ...readyOrder, pickup_area: null }];
  handlers['/rest/v1/rpc/record_courier_booking'] = () => [200, null];
  assert.equal((await courierBook(courierRequest('courier-book'))).status, 502);
  assert.ok(!calls.some((c) => c.url.includes('start_bulk')));
  assert.match(calls.find((c) => c.url.endsWith('/record_courier_booking')).body.p_error, /courier_pickup_area/);
});

test('cancelling a booked order cancels it with Wakilni', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/courier_cancel_details'] = () => [200, { reference: 'S017', courier_order_id: 98765, status: 'cancelled' }];
  handlers['/rest/v1/rpc/courier_status_update'] = () => [200, { changed: true }];
  handlers['/api/v2/clients/orders/98765/cancel'] = () => [200, { message: 'Order canceled', delivery_id: 98765 }];
  assert.deepEqual(await (await courierCancel(courierRequest('courier-cancel'))).json(), { cancelled: true });
  const put = calls.find((c) => c.url.endsWith('/orders/98765/cancel'));
  assert.equal(put.method, 'PUT');
  assert.match(put.body.reason, /S017 cancelled/);
  assert.equal(emails().length, 0);
});

test('if Wakilni refuses the cancellation, you are asked to cancel it with them', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/courier_cancel_details'] = () => [200, { reference: 'S017', courier_order_id: 98765, status: 'cancelled' }];
  handlers['/api/v2/clients/orders/98765/cancel'] = () => [422, { message: 'Only pending orders can be canceled.' }];
  assert.equal((await courierCancel(courierRequest('courier-cancel'))).status, 502);
  const [mail] = emails();
  assert.match(mail.subject, /Cancel S017 with Wakilni/);
  assert.match(mail.html, /Only pending orders can be canceled/);
});

test('the hourly check follows Wakilni and reports problems', async () => {
  wakilniOk();
  handlers['/rest/v1/rpc/courier_orders_open'] = () => [200, [
    { id: 'o1', reference: 'S017', courier_order_id: 98765, status: 'ready' },
    { id: 'o2', reference: 'S018', courier_order_id: 98766, status: 'dispatched' }]];
  handlers['/api/v2/clients/orders/status'] = (c) => [200, { success: true, data: { logs:
    new URL(c.url).searchParams.get('order_id') === '98765'
      ? [{ status: 'Pending', status_code: 1, created_at: '2026-11-09 10:00:00' },
         { status: 'Processing', status_code: 3, created_at: '2026-11-09 12:00:00' }]
      : [{ status: 'Canceled', status_code: 7, created_at: '2026-11-09 12:00:00' }] } }];
  handlers['/rest/v1/rpc/courier_status_update'] = (c) => [200, c.body.p_code === 3
    ? { changed: true, order_status: 'dispatched', problem: false }
    : { changed: true, order_status: 'dispatched', problem: true }];
  const out = await (await courierSync(courierRequest('courier-sync', 'right', {}))).json();
  assert.equal(out.checked, 2);
  const updates = calls.filter((c) => c.url.endsWith('/courier_status_update')).map((c) => [c.body.p_code, c.body.p_status]);
  assert.deepEqual(updates, [[3, 'Processing'], [7, 'Canceled']], 'the latest status of each order is used');
  const mails = emails();
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject, /Wakilni: Canceled for S018/);
});

// ---------------------------------------------------------------- custom-piece requests
function customForm(extra = {}) {
  const f = new FormData();
  const fields = { piece: 'Ring', gold: 'Rose gold', cut: 'Oval', setting: 'Bezel', size: 'EU 54', description: 'An oval emerald ring',
    name: 'Rana Haddad', email: 'rana@example.com', phone: '+961 70 000 000', preferred_contact: 'WhatsApp', budget: '$500–$1,000', ...extra };
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  f.append('stones', 'Emerald');
  f.append('stones', 'Not a real stone');
  return f;
}
const post = (form) => customRequest(new Request('https://siaram.test/functions/v1/custom-request', { method: 'POST', body: form }));

test('a custom request is saved and emailed to the shop with the sketch, and the customer gets a copy', async () => {
  handlers['/rest/v1/rpc/save_custom_request'] = () => [200, { reference: 'CR001' }];
  const form = customForm();
  form.append('files', new File([new Uint8Array([137, 80, 78, 71])], 'my sketch.png', { type: 'image/png' }));
  const res = await post(form);
  assert.deepEqual(await res.json(), { reference: 'CR001' });
  const saved = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.deepEqual(saved.stones, ['Emerald'], 'only listed stones are kept');
  assert.deepEqual(saved.files, ['my sketch.png']);
  assert.equal(saved.setting, 'Bezel');
  const [shop, customer] = emails();
  assert.equal(shop.subject, 'Custom request CR001 — Ring (Rana Haddad)');
  assert.equal(shop.reply_to, 'rana@example.com');
  assert.deepEqual(shop.attachments.map((a) => a.filename), ['my sketch.png']);
  assert.match(shop.html, /Rose gold/);
  assert.equal(customer.to[0], 'rana@example.com');
  assert.match(customer.html, /aim to respond by WhatsApp\s+within 2 days/);
  assert.equal(saved.guidance, false);
  assert.match(shop.html, /Preferred contact: WhatsApp/, 'the shop sees how the customer wants to be contacted');
  assert.equal(saved.preferred_contact, 'WhatsApp');
  assert.equal(customer.attachments, undefined);
});

test('the simple custom request: no design details, guidance asked for, no phone when replying by email', async () => {
  handlers['/rest/v1/rpc/save_custom_request'] = () => [200, { reference: 'CR002' }];
  const f = new FormData();
  for (const [k, v] of Object.entries({ piece: 'Not sure yet', description: 'A gift for my mother', name: 'Rana Haddad',
    email: 'rana@example.com', preferred_contact: 'Email', guidance: 'yes' })) f.append(k, v);
  assert.deepEqual(await (await post(f)).json(), { reference: 'CR002' });
  const saved = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.equal(saved.guidance, true);
  assert.equal(saved.gold, '');
  assert.equal(saved.phone, '');
  const [shop, customer] = emails();
  assert.match(shop.subject, /guidance requested$/);
  assert.match(shop.html, /Guidance requested/);
  assert.match(customer.html, /You asked for some guidance/);
});

test('a custom request with no stones drops the cut and setting; a call needs a phone number', async () => {
  handlers['/rest/v1/rpc/save_custom_request'] = () => [200, { reference: 'CR003' }];
  const f = customForm();
  f.append('stones', 'No stones');
  await post(f);
  const saved = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.deepEqual([saved.stones, saved.cut, saved.setting], [['No stones'], '', '']);
  assert.match((await (await post(customForm({ phone: '', preferred_contact: 'Call' }))).json()).error, /phone number/);
});

// The next weekday and the next Saturday, as YYYY-MM-DD (at least a week away, so always in the future).
function nextDay(wanted) {
  const d = new Date(Date.now() + 7 * 86400000);
  while (wanted(d.getUTCDay()) === false) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const nextWeekday = nextDay((day) => day >= 1 && day <= 5);
const nextSaturday = nextDay((day) => day === 6);

test('a guidance call is a request within business hours, shown to the shop in Beirut and Ghana time', async () => {
  handlers['/rest/v1/rpc/save_custom_request'] = () => [200, { reference: 'CR004' }];
  const f = customForm({ call_requested: 'yes', call_date: nextWeekday, call_time: '10:30', call_note: 'Any morning' });
  assert.deepEqual(await (await post(f)).json(), { reference: 'CR004' });
  const saved = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.deepEqual([saved.call_requested, saved.call_date, saved.call_time, saved.guidance], [true, nextWeekday, '10:30', true]);
  const [shop, customer] = emails();
  assert.match(shop.subject, /guidance call requested$/);
  assert.match(shop.html, /10:30 am Beirut time/);
  assert.match(shop.html, /(7|8):30 am in Ghana/, 'the owner sees the time in Ghana too');
  assert.match(customer.html, /requested, not yet booked/);
  assert.match(customer.html, /at least 12 hours before/);
  assert.match(customer.html, /more than 10 minutes late/);
  for (const [extra, error] of [[{ call_date: nextSaturday, call_time: '10:00' }, /Monday to Friday/],
    [{ call_date: nextWeekday, call_time: '17:00' }, /between 9am and 5pm/], [{ call_date: '2020-01-06', call_time: '10:00' }, /from today/]]) {
    assert.match((await (await post(customForm({ call_requested: 'yes', ...extra }))).json()).error, error);
  }
});

test('"Not sure yet" needs no idea: the notes for the call are kept with the request', async () => {
  handlers['/rest/v1/rpc/save_custom_request'] = () => [200, { reference: 'CR006' }];
  const f = new FormData();
  for (const [k, v] of Object.entries({ piece: 'Not sure yet', name: 'Rana Haddad', email: 'rana@example.com',
    preferred_contact: 'Email', guidance: 'yes', guidance_notes: 'A gift for my sister' })) f.append(k, v);
  assert.deepEqual(await (await post(f)).json(), { reference: 'CR006' });
  const saved = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.equal(saved.description, 'Notes for the guidance call: A gift for my sister');
  calls.length = 0;
  const g = new FormData();
  for (const [k, v] of Object.entries({ piece: 'Not sure yet', name: 'Rana', email: 'rana@example.com', preferred_contact: 'Email' })) g.append(k, v);
  assert.match((await (await post(g)).json()).error, /what you would like guidance on, or request a guidance call/,
    'without a call, a not-sure customer says what they would like guidance on');
  assert.match((await (await post(customForm({ description: '' }))).json()).error, /tell us a little about your idea/, 'other pieces still need the idea');
  // A ring, "Not sure about the design": no idea needed, guidance is flagged.
  calls.length = 0;
  const h = new FormData();
  for (const [k, v] of Object.entries({ piece: 'Ring', design: 'help', name: 'Rana', email: 'rana@example.com', preferred_contact: 'Email',
    guidance_notes: 'Something simple for every day' })) h.append(k, v);
  assert.deepEqual(await (await post(h)).json(), { reference: 'CR006' });
  const ring = calls.find((c) => c.url.endsWith('/save_custom_request')).body.p;
  assert.equal(ring.description, 'Notes for the guidance call: Something simple for every day');
  assert.equal(ring.guidance, true, '"Not sure about the design" is a guidance request');
  calls.length = 0;
  const k = new FormData();
  for (const [key, v] of Object.entries({ piece: 'Ring', design: 'help', name: 'Rana', email: 'rana@example.com', preferred_contact: 'Email' })) k.append(key, v);
  assert.match((await (await post(k)).json()).error, /what you would like guidance on/, 'without a call, say what you would like help with');
});

test('custom requests refuse a missing choice, wrong files and spam', async () => {
  assert.match((await (await post(customForm({ preferred_contact: 'Pigeon' }))).json()).error, /how you would like us to contact you/);
  assert.match((await (await post(customForm({ piece: 'Spaceship' }))).json()).error, /type of piece/);
  const big = customForm();
  big.append('files', new File([new Uint8Array(9 * 1024 * 1024)], 'huge.jpg', { type: 'image/jpeg' }));
  assert.match((await (await post(big)).json()).error, /larger than 8 MB/);
  const exe = customForm();
  exe.append('files', new File(['x'], 'virus.exe', { type: 'application/octet-stream' }));
  assert.match((await (await post(exe)).json()).error, /not a photo or PDF/);
  assert.equal((await post(customForm({ website: 'spam' }))).status, 400);
  assert.equal(emails().length, 0);
});

// ---------------------------------------------------------------- return and repair requests
function serviceForm(extra = {}) {
  const f = new FormData();
  const fields = { kind: 'Repair', order_ref: 's017', piece: 'Horse Shoe Ring', problem: 'A stone is loose',
    cause: 'I noticed it after it caught on a sweater', name: 'Rana Haddad', email: 'rana@example.com',
    phone: '+961 70 000 000', preferred_contact: 'Email', ...extra };
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}
const withPhoto = (form) => { form.append('files', new File([new Uint8Array([255, 216, 255])], 'ring.jpg', { type: 'image/jpeg' })); return form; };
const postService = (form) => serviceRequest(new Request('https://siaram.test/functions/v1/service-request', { method: 'POST', body: form }));

test('a repair request is saved and emailed to the shop with the photos, and the customer is told to wait for instructions', async () => {
  handlers['/rest/v1/rpc/save_service_request'] = () => [200, { reference: 'RR001' }];
  const form = serviceForm();
  form.append('files', new File([new Uint8Array([255, 216, 255])], 'loose stone.jpg', { type: 'image/jpeg' }));
  const res = await postService(form);
  assert.deepEqual(await res.json(), { reference: 'RR001' });
  const saved = calls.find((c) => c.url.endsWith('/save_service_request')).body.p;
  assert.equal(saved.kind, 'Repair');
  assert.equal(saved.cause, 'I noticed it after it caught on a sweater');
  assert.deepEqual(saved.files, ['loose stone.jpg']);
  const [shop, customer] = emails();
  assert.equal(shop.subject, 'Repair request RR001 — S017 (Rana Haddad)');
  assert.equal(shop.reply_to, 'rana@example.com');
  assert.deepEqual(shop.attachments.map((a) => a.filename), ['loose stone.jpg']);
  assert.match(shop.html, /caught on a sweater/);
  assert.equal(customer.subject, 'Your repair request RR001');
  assert.match(customer.html, /do not send the piece until you receive our instructions/);
  assert.equal(customer.attachments, undefined);
});

test('return and repair requests refuse missing details, wrong files and spam', async () => {
  assert.match((await (await postService(serviceForm({ kind: 'Melt it' }))).json()).error, /return, exchange or repair/);
  assert.match((await (await postService(serviceForm())).json()).error, /at least one photo/);
  assert.match((await (await postService(withPhoto(serviceForm({ cause: '' })))).json()).error, /how the issue happened/);
  assert.match((await (await postService(withPhoto(serviceForm({ order_ref: ' ' })))).json()).error, /order or invoice number/);
  const many = serviceForm();
  for (let i = 0; i < 5; i++) many.append('files', new File(['x'], `p${i}.jpg`, { type: 'image/jpeg' }));
  assert.match((await (await postService(many)).json()).error, /up to 4 photos/);
  const exe = serviceForm();
  exe.append('files', new File(['x'], 'virus.exe', { type: 'application/octet-stream' }));
  assert.match((await (await postService(exe)).json()).error, /not a photo or PDF/);
  assert.equal((await postService(withPhoto(serviceForm({ website: 'spam' })))).status, 400);
  assert.equal(emails().length, 0);
});

// ---------------------------------------------------------------- gift voucher orders
const voucherOrder = (extra = {}) => ({ amount: 150, recipient_name: "Maya O'Neil", recipient_email: 'maya@example.com',
  recipient_phone: '', send_to: 'recipient', send_on: '2026-12-24', name: 'Rana Haddad', email: 'rana@example.com',
  phone: '+961 70 000 000', preferred_contact: 'Call', final_sale: true, ...extra });
const postVoucher = (body) => voucherRequest(new Request('https://siaram.test/functions/v1/voucher-request', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));

test('a gift voucher order is saved, the shop gets the line to issue it and the buyer is told it is final sale', async () => {
  handlers['/rest/v1/rpc/save_voucher_request'] = () => [200, { reference: 'VR001' }];
  const res = await postVoucher(voucherOrder());
  assert.deepEqual(await res.json(), { reference: 'VR001', contact_by: 'phone' });
  const saved = calls.find((c) => c.url.endsWith('/save_voucher_request')).body.p;
  assert.equal(saved.amount, 150);
  assert.equal(saved.send_on, '2026-12-24');
  const [buyer, shop] = emails();
  assert.equal(shop.subject, 'Gift voucher order VR001 — $150 (Rana Haddad)');
  assert.match(shop.html, /<strong>Gift Vouchers<\/strong> tab, and press\s+<strong>Mark as paid<\/strong> beside VR001/);
  assert.doesNotMatch(shop.html, /could not be\s+delivered/, 'the buyer\'s copy went');
  assert.match(shop.html, /sent to the recipient on 2026-12-24/);
  assert.match(shop.html, /Whish payment link \(by phone\)/, 'payment is arranged the way the buyer chose');
  assert.equal(saved.send_to, 'recipient', 'vouchers always go to the recipient');
  assert.equal(buyer.subject, 'Your gift voucher request VR001');
  assert.match(buyer.html, /aim to contact you within 2 days, by phone, to arrange\s+payment by Whish payment link/);
  assert.match(buyer.html, /Nothing is sent to .+ until it is paid/);
  assert.doesNotMatch(buyer.html, /print/i);
  assert.match(buyer.html, /final sale/);
});

test('gift voucher orders refuse small amounts, no recipient contact, no final-sale tick and spam', async () => {
  assert.match((await (await postVoucher(voucherOrder({ amount: 50 }))).json()).error, /\$100 or more/);
  assert.match((await (await postVoucher(voucherOrder({ amount: 120.5 }))).json()).error, /whole dollars/);
  assert.match((await (await postVoucher(voucherOrder({ recipient_email: '' }))).json()).error, /email or WhatsApp/);
  assert.match((await (await postVoucher(voucherOrder({ final_sale: false }))).json()).error, /final sale/);
  assert.equal((await postVoucher(voucherOrder({ website: 'spam' }))).status, 400);
  assert.equal(emails().length, 0);
});

// ---------------------------------------------------------------- sending paid gift vouchers
const sendRequest = (secret, body = { request_id: 'v1' }) => new Request('https://siaram.test/functions/v1/voucher-send',
  { method: 'POST', body: JSON.stringify(body), headers: secret ? { 'x-cron-secret': secret } : {} });
const paidVoucher = { id: 'v1', reference: 'VR001', amount: 150, recipient_name: 'Maya Aoun', recipient_email: 'maya@example.com',
  recipient_phone: null, send_to: 'recipient', name: 'Rana Haddad', email: 'rana@example.com', voucher_code: 'GV0001-K7QM4X',
  expires_at: '2027-05-03T10:00:00Z' };

test('only the database can ask for a voucher to be sent', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = (c) => [200, c.body.p_secret === 'right'];
  assert.equal((await voucherSend(sendRequest())).status, 403);
  assert.equal((await voucherSend(sendRequest('wrong'))).status, 403);
  assert.ok(!calls.some((c) => c.url.endsWith('/claim_voucher_email')));
});

test('a paid voucher is emailed to the recipient with its code, and the buyer and the shop are told', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_voucher_email'] = () => [200, paidVoucher];
  const res = await (await voucherSend(sendRequest('right'))).json();
  assert.deepEqual(res.results, [{ id: 'v1', sent: true, code: 'GV0001-K7QM4X' }]);
  const [gift, shop, buyer] = emails();
  assert.equal(gift.to[0], 'maya@example.com');
  assert.equal(gift.subject, 'Rana Haddad sent you a Siaram gift voucher');
  assert.match(gift.html, /GV0001-K7QM4X/);
  assert.match(gift.html, /Valid until 3 May 2027/);
  assert.match(gift.html, /\/gift-vouchers" style="color:#0a3b2e">Gift Voucher policy<\/a>/, 'the recipient gets the policy link');
  assert.match(gift.html, /\/terms" style="color:#0a3b2e">Terms<\/a>/);
  assert.deepEqual(gift.attachments.map((a) => a.filename), ['Siaram-gift-voucher-GV0001-K7QM4X.pdf'], 'the voucher card is attached');
  assert.equal(Buffer.from(gift.attachments[0].content, 'base64').subarray(0, 4).toString(), '%PDF');
  assert.equal(shop.to[0], 'shop@siaram.test');
  assert.equal(buyer.to[0], 'rana@example.com');
  assert.match(buyer.html, /emailed your \$150\.00 Siaram gift voucher to\s+Maya Aoun/);

  calls.length = 0;
  handlers['/rest/v1/rpc/claim_voucher_email'] = () => [200, null];
  assert.equal((await (await voucherSend(sendRequest('right'))).json()).results[0].sent, false);
  assert.equal(emails().length, 0, 'a second request, or one before the send date, sends nothing');
});

test('a voucher for a recipient with only WhatsApp comes to the shop to send, and the buyer is told', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_voucher_email'] = () => [200, { ...paidVoucher, recipient_email: null, recipient_phone: '+961 71 000 000' }];
  await voucherSend(sendRequest('right'));
  const [toShop, buyer, ...rest] = emails();
  assert.equal(toShop.to[0], 'shop@siaram.test');
  assert.match(toShop.subject, /on WhatsApp/);
  assert.match(toShop.html, /\+961 71 000 000/);
  assert.match(toShop.html, /GV0001-K7QM4X/);
  assert.equal(buyer.to[0], 'rana@example.com');
  assert.match(buyer.html, /on WhatsApp/);
  assert.equal(rest.length, 0);
});

test('an older request for the buyer to give the voucher still goes to the buyer', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_voucher_email'] = () => [200, { ...paidVoucher, send_to: 'purchaser' }];
  await voucherSend(sendRequest('right'));
  const [gift, shop, ...rest] = emails();
  assert.equal(gift.to[0], 'rana@example.com');
  assert.equal(shop.to[0], 'shop@siaram.test');
  assert.equal(rest.length, 0);
});

test('the daily run sends every voucher that is due, and a failed email can be sent again later', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/vouchers_due'] = () => [200, ['v1', 'v2']];
  handlers['/rest/v1/rpc/claim_voucher_email'] = (c) => [200, c.body.p_release ? null : { ...paidVoucher, id: c.body.p_id }];
  const res = await (await voucherSend(sendRequest('right', { due: true }))).json();
  assert.deepEqual(res.results.map((r) => r.id), ['v1', 'v2']);
  calls.length = 0;
  handlers['/emails'] = () => [500, {}];
  assert.equal((await voucherSend(sendRequest('right'))).status, 502);
  assert.ok(calls.some((c) => c.url.endsWith('/claim_voucher_email') && c.body.p_release === true));
});

// ---------------------------------------------------------------- sales recorded by the owner
test('owner-recorded sales show their channel and payment method, and count as paid', () => {
  const lines = salesCsv([{ reference: 'S019', sale_date: '2026-11-03', customer_name: 'Nour', email: '', phone: '', status: 'preparing',
    payment_method: 'card', channel: 'Instagram', voucher_code: null, voucher_amount: 0,
    items: [{ sku: 'NK-01', unit_price: 450, quantity: 1, made_to_order: true }] }]).replace(/^\uFEFF/, '').trim().split('\r\n').map((l) => l.split(','));
  assert.deepEqual(lines[1].slice(0, 13), ['S019', '2026-11-03', 'Nour', 'Instagram', 'NK-01', '', '1', '450.00', 'Percentage', '0', '', 'Card', '450.00']);
});

test('a discounted sale goes to the workbook at the full price with the percentage, and the cash received is the discounted price', () => {
  const lines = salesCsv([{ reference: 'S020', sale_date: '2026-11-27', customer_name: 'Rita', email: '', phone: '', status: 'delivered',
    payment_method: 'cash', channel: 'WhatsApp', voucher_amount: 0, discount_percent: 10,
    items: [{ sku: 'NK-09', unit_price: 520, quantity: 1, made_to_order: false }] }]).replace(/^\uFEFF/, '').trim().split('\r\n').map((l) => l.split(','));
  // The workbook's Final Total is Qty x Price x (1 - Discount Value): 520 x 0.9 = 468.
  assert.deepEqual(lines[1].slice(6, 13), ['1', '520.00', 'Percentage', '0.1', '', 'Cash', '468.00']);
});

test('only the owner can record a sale, and the sale is passed on to the database', async () => {
  let who = { email: 'rana@example.com', email_confirmed_at: '2026-01-01' };
  handlers['/auth/v1/user'] = () => [200, who];
  handlers['/rest/v1/rpc/record_sale'] = () => [200, { reference: 'S019', total: 450, status: 'delivered' }];
  const post = (body) => recordSale(new Request('https://siaram.test/functions/v1/record-sale',
    { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));
  const sale = { channel: 'Instagram', customer_name: 'Nour', payment_method: 'card', sale_date: '2026-11-03',
    items: [{ slug: 'horseshoe-necklace', metal: 'rose', quantity: 1, unit_price: '450', from_stock: true }] };
  assert.equal((await post(sale)).status, 403);
  assert.ok(!calls.some((c) => c.url.endsWith('/record_sale')));
  who = { email: 'SiaramJewelry@hotmail.com', email_confirmed_at: '2026-01-01' };
  assert.deepEqual(await (await post(sale)).json(),
    { reference: 'S019', total: 450, status: 'delivered', receipt_emailed: null, discount_percent: 0, discount_amount: 0 });
  const sent = calls.find((c) => c.url.endsWith('/record_sale')).body.p;
  assert.deepEqual(sent.items[0], { slug: 'horseshoe-necklace', metal: 'rose', size: '', quantity: 1, unit_price: 450, from_stock: true });
  assert.equal(sent.channel, 'Instagram');
  assert.match((await (await post({ ...sale, email: 'not-an-email' })).json()).error, /email/);
  assert.equal(emails().length, 0, 'recording a sale sends no email unless asked');
  // A discount typed as "10%", "10 %" or "10" is 10 percent off; anything else is refused before the database.
  for (const typed of ['10%', '10 %', '10', ' 10% ']) {
    calls.length = 0;
    await post({ ...sale, discount: typed });
    assert.equal(calls.find((c) => c.url.endsWith('/record_sale')).body.p.discount_percent, 10, typed);
  }
  calls.length = 0;
  await post({ ...sale, discount: '12.5%' });
  assert.equal(calls.find((c) => c.url.endsWith('/record_sale')).body.p.discount_percent, 12.5);
  for (const typed of ['$20', '150%', 'ten', '-5%']) {
    calls.length = 0;
    assert.match((await (await post({ ...sale, discount: typed })).json()).error, /percentage, like 10%/, typed);
    assert.ok(!calls.some((c) => c.url.endsWith('/record_sale')), typed);
  }
});

test('a recorded sale can email the customer the receipt and care card, and the owner can download the receipt', async () => {
  handlers['/auth/v1/user'] = () => [200, { email: 'SiaramJewelry@hotmail.com', email_confirmed_at: '2026-01-01' }];
  const recorded = { reference: 'S019', customer_name: 'Nour Saad', email: 'nour@example.com', phone: '70', payment_method: 'card',
    status: 'delivered', subtotal: 450, total: 450, voucher_amount: 0,
    items: [{ sku: 'NK-11', name: 'Horseshoe Necklace', unit_price: 450, quantity: 1, metal: 'rose', size: '', made_to_order: false }] };
  handlers['/rest/v1/rpc/record_sale'] = () => [200, recorded];
  const post = (body) => recordSale(new Request('https://siaram.test/functions/v1/record-sale',
    { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));
  const sale = { channel: 'Instagram', customer_name: 'Nour Saad', email: 'nour@example.com', payment_method: 'card',
    sale_date: '2026-11-03', send_receipt: true,
    items: [{ slug: 'horseshoe-necklace', metal: 'rose', quantity: 1, unit_price: '450', from_stock: true }] };
  const out = await (await post(sale)).json();
  assert.equal(out.receipt_emailed, 'nour@example.com');
  const [mail] = emails();
  assert.equal(mail.to[0], 'nour@example.com');
  assert.equal(mail.subject, 'Your Siaram receipt S019');
  assert.deepEqual(mail.attachments.map((a) => a.filename), ['Siaram-receipt-S019.pdf', 'Siaram-care-and-warranty-S019.pdf']);
  const { PDFDocument } = await import('pdf-lib');
  assert.match((await PDFDocument.load(Buffer.from(mail.attachments[0].content, 'base64'))).getTitle(), /receipt S019/);

  calls.length = 0;
  assert.equal((await (await post({ ...sale, send_receipt: false })).json()).receipt_emailed, null);
  assert.equal(emails().length, 0, 'no email when the box is unticked');

  handlers['/rest/v1/rpc/order_receipt'] = (c) => [200, c.body.p_reference === 'S019' ? { ...recorded, channel: 'Instagram', sale_date: '2026-11-03' } : null];
  const get = (q) => recordSale(new Request(`https://siaram.test/functions/v1/record-sale?receipt=${q}`, { headers: { authorization: 'Bearer t' } }));
  const pdf = await get('s019');
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition'), /Siaram-receipt-S019\.pdf/);
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
  assert.equal((await get('S020')).status, 404);
  assert.equal((await get('drop')).status, 400);

  // An earlier sale's receipt, emailed again: to the address typed in, or else the one saved with the sale.
  calls.length = 0;
  let again = await (await post({ action: 'email_receipt', reference: 's019', email: 'tamara@talebs.com' })).json();
  assert.equal(again.receipt_emailed, 'tamara@talebs.com');
  assert.equal(emails()[0].to[0], 'tamara@talebs.com');
  assert.deepEqual(emails()[0].attachments.map((a) => a.filename), ['Siaram-receipt-S019.pdf', 'Siaram-care-and-warranty-S019.pdf']);
  calls.length = 0;
  again = await (await post({ action: 'email_receipt', reference: 'S019' })).json();
  assert.equal(again.receipt_emailed, 'nour@example.com');
  recorded.email = null;
  calls.length = 0;
  let res = await post({ action: 'email_receipt', reference: 'S019' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /enter the email address/);
  res = await post({ action: 'email_receipt', reference: 'S019', email: 'not-an-email' });
  assert.match((await res.json()).error, /check the email/);
  res = await post({ action: 'email_receipt', reference: 'S020', email: 'a@b.co' });
  assert.match((await res.json()).error, /no sale S020/);
  assert.equal(emails().length, 0);

  handlers['/auth/v1/user'] = () => [200, { email: 'rana@example.com', email_confirmed_at: '2026-01-01' }];
  assert.equal((await get('S019')).status, 403, 'only the owner can download receipts');
  assert.equal((await post({ action: 'email_receipt', reference: 'S019', email: 'a@b.co' })).status, 403, 'or send them');
});

test('the workbook download is one Excel file with a Sales tab and a Customers tab', async () => {
  const bytes = workbookXlsx(exportOrders);
  const text = Buffer.from(bytes).toString('utf8');
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString('hex'), '504b0304', 'a zip file, as .xlsx files are');
  assert.match(text, /<sheet name="Sales" sheetId="1" r:id="rId1"\/><sheet name="Customers" sheetId="2" r:id="rId2"\/>/);
  assert.match(text, /<c r="B2" s="1"><v>46328<\/v><\/c>/, 'sale dates are real dates (2 November 2026)');
  assert.match(text, /<c r="H2"><v>450<\/v><\/c>/, 'prices are numbers');
  assert.match(text, /Lea &quot;Lou&quot; Khoury/, 'names are escaped');
  assert.ok(!/<c r="F2"/.test(text), 'empty formula columns stay empty');
});

test('the personal message is printed on its card and shown in the voucher email', async () => {
  handlers['/rest/v1/rpc/cron_secret_ok'] = () => [200, true];
  handlers['/rest/v1/rpc/claim_voucher_email'] = () => [200, { ...paidVoucher, message: 'Happy birthday, Maya!' }];
  await voucherSend(sendRequest('right'));
  const [gift] = emails();
  assert.match(gift.html, /Happy birthday, Maya!/);
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.load(Buffer.from(gift.attachments[0].content, 'base64'));
  assert.equal(pdf.getPageCount(), 2, 'voucher card and message card');
});

test('a new subscriber gets a welcome email with an unsubscribe link; signing up again sends nothing', async () => {
  const token = '3f2b8a1c-1111-4222-8333-444455556666';
  handlers['/rest/v1/rpc/subscribe_newsletter'] = () => [200, 'subscribed'];
  handlers['/rest/v1/rpc/newsletter_token'] = () => [200, token];
  handlers['/rest/v1/rpc/issue_welcome_code'] = () => [200, 'WELCOME10-ABC234'];
  const res = await newsletterSubscribe(request('/functions/v1/newsletter-subscribe', { email: 'Maya@Example.com', source: 'index.html' }));
  assert.deepEqual(await res.json(), { status: 'subscribed' });
  assert.deepEqual(calls.find((c) => c.url.endsWith('/rpc/subscribe_newsletter')).body, { p_email: 'maya@example.com', p_source: 'index.html' });
  const [welcome] = emails();
  assert.equal(welcome.to[0], 'maya@example.com');
  assert.equal(welcome.subject, 'Welcome to Siaram');
  assert.match(welcome.html, new RegExp(`unsubscribe.html\\?t=${token}`));
  assert.match(welcome.headers['List-Unsubscribe'], /unsubscribe/);
  assert.match(welcome.html, /10% off the jewelry in your first order[\s\S]*WELCOME10-ABC234[\s\S]*valid for 30 days from the day our website launches/,
    'the welcome email gives their own first-order code');
  assert.ok(!calls.some((c) => c.url.includes('/audiences/')), 'no audience sync until RESEND_AUDIENCE_ID is set');

  // Someone who has bought before gets the welcome email without a code.
  calls.length = 0;
  handlers['/rest/v1/rpc/issue_welcome_code'] = () => [200, null];
  await newsletterSubscribe(request('/functions/v1/newsletter-subscribe', { email: 'old@example.com' }));
  assert.doesNotMatch(emails()[0].html, /WELCOME10|10% off/);

  calls.length = 0;
  handlers['/rest/v1/rpc/subscribe_newsletter'] = () => [200, 'already'];
  assert.deepEqual(await (await newsletterSubscribe(request('/functions/v1/newsletter-subscribe', { email: 'maya@example.com' }))).json(), { status: 'already' });
  assert.equal(emails().length, 0);
});

test('with a Resend audience set, subscribing and unsubscribing keep it in step', async () => {
  process.env.RESEND_AUDIENCE_ID = 'aud_1';
  try {
    handlers['/rest/v1/rpc/subscribe_newsletter'] = () => [200, 'subscribed'];
    handlers['/rest/v1/rpc/newsletter_token'] = () => [200, '3f2b8a1c-1111-4222-8333-444455556666'];
    handlers['/audiences/aud_1/contacts'] = () => [200, { id: 'c1' }];
    await newsletterSubscribe(request('/functions/v1/newsletter-subscribe', { email: 'lea@example.com' }));
    assert.deepEqual(calls.find((c) => c.url.endsWith('/audiences/aud_1/contacts')).body, { email: 'lea@example.com', unsubscribed: false });

    calls.length = 0;
    handlers['/rest/v1/rpc/unsubscribe_newsletter'] = () => [200, 'lea@example.com'];
    handlers['/audiences/aud_1/contacts'] = () => [409, {}];
    handlers['/audiences/aud_1/contacts/lea%40example.com'] = () => [200, {}];
    const res = await newsletterUnsubscribe(request('/functions/v1/newsletter-unsubscribe', { token: '3f2b8a1c-1111-4222-8333-444455556666' }));
    assert.deepEqual(await res.json(), { unsubscribed: true });
    assert.ok(calls.some((c) => c.method === 'PATCH' && c.body.unsubscribed === true), 'an existing contact is marked unsubscribed');
  } finally {
    delete process.env.RESEND_AUDIENCE_ID;
  }
});

test('the unsubscribe link refuses a made-up or unknown token', async () => {
  assert.equal((await newsletterUnsubscribe(request('/functions/v1/newsletter-unsubscribe', { token: 'nope' }))).status, 400);
  handlers['/rest/v1/rpc/unsubscribe_newsletter'] = () => [200, null];
  assert.equal((await newsletterUnsubscribe(request('/functions/v1/newsletter-unsubscribe', { token: '3f2b8a1c-1111-4222-8333-444455556666' }))).status, 404);
});

test("the shop email's workbook row uses the customer's payment: cash, Whish, or Whish for made to order", async () => {
  const { financeRowsHtml } = await import('../supabase/functions/_shared/store.mjs');
  const order = (payment_method, made_to_order = false) => ({ reference: 'S001', customer_name: 'Lea', payment_method,
    items: [{ sku: 'NK-07', quantity: 1, unit_price: 120, made_to_order }] });
  const method = (o) => financeRowsHtml(o).match(/120\.00<\/td><td[^>]*>Percentage<\/td><td[^>]*>[^<]*<\/td><td[^>]*>([^<]+)</)[1];
  assert.equal(method(order('cash')), 'Cash');
  assert.equal(method(order('whish')), 'Whish', 'in stock, paid by Whish (abroad, or chosen in Lebanon)');
  assert.equal(method(order('cash', true)), 'Whish', 'made to order is always Whish');
});

test('a first-order code: 10% off in the emails, the deposit and the workbook row', async () => {
  const { financeRowsHtml, orderSummaryHtml, paymentSplit } = await import('../supabase/functions/_shared/store.mjs');
  const order = { reference: 'S030', customer_name: 'Lea', payment_method: 'cash', fulfilment: 'delivery', delivery_fee: 5,
    subtotal: 205, discount_percent: 10, discount_amount: 20.5, total: 184.5, phone: '1', email: 'a@b.c',
    items: [{ sku: 'NK-07', name: 'V-Bird', quantity: 1, unit_price: 120, made_to_order: false },
            { sku: 'RG-01', name: 'Ring', quantity: 1, unit_price: 85, made_to_order: true }] };
  assert.match(orderSummaryHtml(order), /First order 10% off<\/td>\s*<td[^>]*>&minus;\$20\.50/);
  const pay = paymentSplit(order);
  assert.equal(pay.made, 76.5, 'the made-to-order piece is 10% off too');
  assert.equal(pay.deposit, 38.25);
  assert.equal(pay.cash, 108, 'the in-stock piece: $120 less 10%');
  assert.match(financeRowsHtml(order), /120\.00<\/td><td[^>]*>Percentage<\/td><td[^>]*>0\.1<\/td>/, 'Discount Value 0.1, as the workbook expects');
});

test('a sale or custom order sent with the courier: the driver collects what you set, plus the fee; the workbook waits for it', () => {
  const sent = { reference: 'S030', channel: 'Instagram', status: 'ready', fulfilment: 'delivery', payment_method: 'cash', total: 500,
    delivery_fee: 5, discount_percent: 0, items: [{ sku: 'NK-05', unit_price: 500, quantity: 1, made_to_order: false }] };
  assert.equal(collectionAmount({ ...sent, courier_collect: 500 }), 505, 'the price and the delivery fee');
  assert.equal(collectionAmount({ ...sent, courier_collect: 0, payment_method: 'whish' }), 5, 'already paid: only the fee');
  assert.equal(collectionAmount({ ...sent, total: 900, courier_collect: 300 }), 305, 'a custom piece: only the rest still to pay');
  const cashCol = (o) => salesCsv([{ ...o, sale_date: '2026-12-13', customer_name: 'Nour' }]).replace(/^﻿/, '').trim()
    .split('\r\n')[1].split(',')[12];
  assert.equal(cashCol({ ...sent, courier_collect: 500 }), '0.00', 'cash on delivery counts once delivered');
  assert.equal(cashCol({ ...sent, courier_collect: 500, status: 'delivered' }), '500.00');
  assert.equal(cashCol({ ...sent, courier_collect: 0, payment_method: 'whish' }), '500.00', 'already paid counts at once');
});
