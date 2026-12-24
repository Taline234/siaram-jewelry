// End-to-end store test in a real browser against server.mjs.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import pg from 'pg';
import fs from 'node:fs';

const ORIGIN = 'http://127.0.0.1:8788';
const SHOTS = process.argv[2] || new URL('./screenshots', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const db = new pg.Client({ host: process.env.PGHOST, port: process.env.PGPORT, user: 'postgres', database: process.env.E2E_DB || 'siaram_e2e' });
await db.connect();
const q = async (sql, args) => (await db.query(sql, args)).rows;
const setState = (s) => fetch(`${ORIGIN}/__state`, { method: 'POST', body: JSON.stringify(s) }).then((r) => r.json());

const step = (name) => console.log(`ok - ${name}`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm', (route) =>
  route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(new URL('./supabase.esm.js', import.meta.url)) }));
// The 10% offer pop-up is tested on its own below; keep it out of the way of the main flow.
await ctx.addInitScript(() => { try { if (!localStorage.getItem('siaram-offer-popup')) localStorage.setItem('siaram-offer-popup', 'subscribed'); } catch {} });
const errors = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('dialog', (d) => d.accept());
const failed = [];
page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`); });
const shot = async (name) => { await page.evaluate(() => document.querySelectorAll('.reveal,.product-card').forEach((e) => e.classList.add('in-view'))); await page.addStyleTag({ content: '.site-header{position:static}' }); await page.waitForTimeout(800); return page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };

// ------------------------------------------------ store off: site behaves as before
await setState({ storeOn: false });
await page.goto(`${ORIGIN}/product-v-bird-necklace.html`);
await page.waitForTimeout(500);
assert.equal(await page.locator('.product-price').textContent(), '$535.00');
assert.equal(await page.locator('.product-buy').isHidden(), true);
assert.equal(await page.locator('.nav-store').count(), 0);
await page.goto(`${ORIGIN}/cart.html`);
assert.match(await page.locator('#store-root').textContent(), /Online ordering is not available right now/);
assert.equal(await page.evaluate(() => document.documentElement.classList.contains('store-pending')), false, 'ordering buttons are not left hidden');
step('without the store: catalogue prices, no cart icons, and a clear "not available" message with contact options');

// ------------------------------------------------ store on, guest shopping
await setState({ storeOn: true, emails: [] });
await page.goto(`${ORIGIN}/shop.html`);
await page.waitForSelector('.nav-store');
await page.waitForFunction(() => document.querySelector('[data-price-for="v-bird-necklace"]').textContent === '$120.00');
assert.equal(await page.locator('[data-price-for="horseshoe-ring"]').first().textContent(), '');
assert.equal(await page.locator('[data-price-for="v-bird-necklace"]').locator('xpath=..').locator('.card-add').count(), 1);
assert.equal(await page.locator('[data-price-for="horseshoe-ring"]').first().locator('xpath=..').locator('.card-add').count(), 0);
assert.equal(await page.locator('[data-price-for="crescent-moon-ring"]').first().locator('xpath=..').locator('a.card-add').getAttribute('href'),
  'product-crescent-moon-ring.html', 'rings send shoppers to the page to choose a size');
await page.locator('[data-price-for="v-bird-necklace"]').first().locator('xpath=..').locator('.card-add').click();
await page.waitForSelector('.store-toast.show');
assert.equal(await page.locator('.nav-store .cart-count').textContent(), '1');
await page.evaluate(() => localStorage.clear());
step('shop cards show prices and Add to Cart; unpriced pieces keep the email enquiry');

await page.goto(`${ORIGIN}/index.html`);
await page.waitForSelector('.nav-store');
assert.equal(await page.locator('[data-grid="bestsellers"] .product-card').count(), 4, 'the four horseshoe bestsellers on the home page');
assert.equal(await page.locator('[data-grid="bestsellers"] .card-badge').count(), 4);
assert.equal(await page.locator('[data-grid="bestsellers"] [data-price-for="horseshoe-necklace"]').count(), 0, 'the Fortune Necklace is not a bestseller');
assert.equal(await page.locator('[data-grid="bestsellers"] [data-price-for="horse-eye-necklace"]').count(), 0);
await page.fill('.newsletter-form [name=email]', 'not an email');
await page.click('.newsletter-form button');
assert.match(await page.locator('.newsletter-msg').textContent(), /valid email/);
await page.fill('.newsletter-form [name=email]', 'Maya@Example.com');
await page.click('.newsletter-form button');
await page.waitForFunction(() => /on the list/.test(document.querySelector('.newsletter-msg').textContent));
const [sub] = await q("select status, source, consent_wording from newsletter_subscribers where email = 'maya@example.com'");
assert.equal(sub.status, 'subscribed');
assert.equal(sub.source, 'index.html');
await page.fill('.newsletter-form [name=email]', 'maya@example.com');
await page.click('.newsletter-form button');
await page.waitForFunction(() => /already on our list/.test(document.querySelector('.newsletter-msg').textContent));
const welcome = (await setState({})).emails.filter((e) => e.subject === 'Welcome to Siaram');
assert.equal(welcome.length, 1, 'one welcome email, not one per sign-up attempt');
const unsubLink = welcome[0].html.match(/unsubscribe\.html\?t=([0-9a-f-]{36})/)[1];
const welcomeCode = welcome[0].html.match(/WELCOME10-[A-Z2-9]{6}/)?.[0];
assert.ok(welcomeCode, 'the welcome email gives a 10% first-order code');
await setState({ emails: [] });

{
  // A first visit: the "10% off your first order" pop-up appears once the visitor scrolls.
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(new URL('./supabase.esm.js', import.meta.url)) }));
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  const scrollDown = () => p2.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.6));
  await p2.goto(`${ORIGIN}/cart.html`);
  await p2.waitForSelector('.nav-store');
  await scrollDown();
  await p2.waitForTimeout(400);
  assert.equal(await p2.locator('.offer-dialog').count(), 0, 'no pop-up on the cart page');
  await p2.goto(`${ORIGIN}/shop.html`);
  await p2.waitForSelector('.nav-store');
  assert.equal(await p2.locator('.offer-dialog').count(), 0, 'not straight away');
  await scrollDown();
  await p2.waitForSelector('.offer-dialog[open]');
  assert.match(await p2.locator('.offer-dialog h2').textContent(), /10% off your first order/);
  await p2.screenshot({ path: `${SHOTS}/offer-popup.png` });
  await p2.click('.offer-dialog .offer-no');
  await p2.waitForSelector('.offer-dialog', { state: 'detached' });
  assert.match(await p2.evaluate(() => localStorage.getItem('siaram-offer-popup')), /^closed:\d+$/);
  await p2.reload();
  await p2.waitForSelector('.nav-store');
  await scrollDown();
  await p2.waitForTimeout(400);
  assert.equal(await p2.locator('.offer-dialog').count(), 0, 'closed: not shown again for a while');

  await p2.evaluate(() => localStorage.clear());
  await p2.goto(`${ORIGIN}/about.html`);
  await p2.waitForSelector('.nav-store');
  await scrollDown();
  await p2.waitForSelector('.offer-dialog[open]');
  await p2.fill('.offer-dialog [name=email]', 'popup@example.com');
  await p2.click('.offer-dialog button[type=submit]');
  await p2.waitForFunction(() => /10% code/.test(document.querySelector('.offer-dialog .newsletter-msg').textContent));
  const [ps] = await q("select status, source from newsletter_subscribers where email = 'popup@example.com'");
  assert.equal(ps.status, 'subscribed');
  assert.equal(ps.source, 'popup:about.html');
  const mails = (await setState({})).emails.filter((e) => e.to === 'popup@example.com' || String(e.to).includes('popup@example.com'));
  assert.equal(mails.length, 1);
  assert.match(mails[0].html, /WELCOME10-[A-Z2-9]{6}/, 'the pop-up sign-up gets its code by email');
  await setState({ emails: [] });
  await p2.click('.offer-dialog .offer-close');
  assert.equal(await p2.evaluate(() => localStorage.getItem('siaram-offer-popup')), 'subscribed');
  await p2.goto(`${ORIGIN}/index.html`);
  await p2.waitForSelector('.nav-store');
  await scrollDown();
  await p2.waitForTimeout(400);
  assert.equal(await p2.locator('.offer-dialog').count(), 0, 'never again after signing up');
  await ctx2.close();
}
step('the 10% pop-up shows on scroll (not on the cart), stays away after "No thanks", and a sign-up gets the code by email');
step('home shows the horseshoe bestsellers; the sign-up saves the email once, with its consent wording, and sends a welcome email');

await page.goto(`${ORIGIN}/unsubscribe.html?t=${unsubLink}`);
await page.click('.unsubscribe-btn');
await page.waitForFunction(() => /You're unsubscribed/.test(document.querySelector('.unsubscribe-text').textContent));
assert.equal((await q("select status from newsletter_subscribers where email = 'maya@example.com'"))[0].status, 'unsubscribed');
step('the unsubscribe link in the welcome email removes the subscriber');

await page.goto(`${ORIGIN}/custom.html`);
await page.waitForSelector('.custom-form');
assert.ok(await page.locator('.design-question').isHidden(), 'the design question waits for the type of piece');
assert.equal(await page.locator('.custom-form h2, .custom-request h2').first().textContent(), 'Tell us about your idea');
assert.match(await page.locator('.custom-form .reply-time').textContent(), /within 2 days/);
await page.click('.custom-form button[type=submit]');
assert.match(await page.locator('.custom-form .form-msg').textContent(), /type of piece/);
// "Not sure yet" offers guidance; the guidance checkbox flags the request without booking anything.
assert.ok(await page.locator('.guidance-box').isHidden());
await page.evaluate(() => window.scrollTo(0, document.querySelector('.custom-form').getBoundingClientRect().top + window.scrollY - 120));
await page.check('.custom-form [name=piece][value="Not sure yet"]', { force: true });
assert.ok(await page.locator('.guidance-box').isVisible(), '"Not sure yet" shows "Need a little guidance?"');
assert.ok(await page.locator('.call-fields').isVisible(), '"Not sure yet" opens the guidance call request straight away');
assert.ok(await page.locator('.guidance-notes').isVisible(), 'with an optional notes box');
assert.ok(await page.locator('.idea-fields').isHidden(), 'the idea, inspiration, budget and design details step aside');
await page.click('.call-cancel');
assert.ok(await page.locator('.call-fields').isHidden(), '"I\'d rather you message me" hides the call fields');
assert.equal(await page.locator('.guidance-notes-label').textContent(), 'What would you like guidance on?');
assert.ok(await page.locator('.message-route').isVisible(), 'and says we will contact them by their chosen method');
assert.ok(await page.locator('.custom-form [name=guidance_notes]').evaluate((t) => t.required), 'without a call, the guidance box must be filled in');
assert.equal(await page.locator('.custom-form').getByText(/book a guidance call/i).count(), 0, 'no booking button until a booking system exists');
assert.ok(await page.locator('.size-studio').isHidden(), 'no size question until the type of piece has sizes');
await page.check('.custom-form [name=piece][value=Ring]', { force: true });
assert.ok(await page.locator('.guidance-box').isHidden(), 'the guidance box goes once a piece is chosen');
assert.ok(await page.locator('.design-question').isVisible(), 'a piece asks: do you know what you would like it to look like?');
assert.ok(await page.locator('.idea-fields').isHidden(), 'nothing more until that is answered');
await page.click('.custom-form button[type=submit]');
assert.match(await page.locator('.custom-form .form-msg').textContent(), /know what you would like it to look like/);
// "Not sure about the design": guidance instead of the design questions; size, photos, budget and date stay.
await page.check('.custom-form [name=design][value=help]', { force: true });
assert.ok(await page.locator('.guidance-box').isVisible(), '"Not sure about the design" offers guidance');
assert.ok(await page.locator('.design-details').isHidden(), 'and skips the design questions');
assert.ok(await page.locator('.size-panel[data-for=Ring]').isVisible(), 'the ring size picker is still there');
assert.ok(await page.locator('.guidance-check').isHidden(), 'the guidance tick box is implied');
assert.equal(await page.locator('.guidance-notes-label').textContent(), 'What would you like guidance on?');
// "Yes, I have an idea": the design section, open (no fold-out), with the idea first.
await page.check('.custom-form [name=design][value=know]', { force: true });
assert.ok(await page.locator('.guidance-box').isHidden(), 'knowing the design needs no guidance box');
assert.ok(await page.locator('.design-details').isVisible() && await page.locator('.custom-form [name=description]').isVisible(),
  '"Yes, I have an idea" shows the idea box and the design choices straight away');
// The phone is required only for a call, text or WhatsApp.
await page.check('.custom-form [name=preferred_contact][value=Email]');
assert.match(await page.locator('.phone-label').textContent(), /optional/);
await page.check('.custom-form [name=preferred_contact][value=WhatsApp]');
assert.doesNotMatch(await page.locator('.phone-label').textContent(), /optional/);
// Design details: "Not sure" in a field offers help.
await page.check('.custom-form [name=gold][value="Not sure — please advise"]', { force: true });
assert.ok(await page.locator('[data-help-for=gold]').isVisible(), '"Not sure" in a design field shows help beside it');
await page.click('[data-help-for=gold] .ask-guidance');
assert.ok(await page.locator('.custom-form [name=guidance]').isChecked(), 'asking for guidance ticks the one guidance box');
assert.ok(await page.locator('.guidance-box').isVisible());
await page.check('.custom-form [name=gold][value="Rose gold"]', { force: true });
await page.check('.custom-form [name=stones][value="No stones"]', { force: true });
assert.ok(await page.locator('.stone-style').isHidden(), '"No stones" hides the cut and setting questions');
await page.check('.custom-form [name=stones][value=Diamond]', { force: true });
assert.ok(!(await page.locator('.custom-form [name=stones][value="No stones"]').isChecked()) && await page.locator('.stone-style').isVisible(),
  'choosing a gemstone clears "No stones" and brings back cut and setting');
await page.check('.custom-form [name=stones][value=Other]', { force: true });
assert.ok(await page.locator('.custom-form [name=stones_other]').isVisible(), '"Other" gemstones asks which ones');
await page.fill('.custom-form [name=stones_other]', 'Amethyst');
await page.selectOption('.custom-form [name=cut]', 'Oval');
await page.selectOption('.custom-form [name=setting]', 'Halo');
assert.ok(await page.locator('.size-panel[data-for=Ring]').isVisible(), 'a ring shows ring sizes');
assert.ok(await page.locator('.neck-picker').isHidden(), 'a ring hides the necklace lengths');
await page.locator('.ring-range').fill('8');
assert.match(await page.locator('.ring-picker .dial-readout').textContent(), /EU 54US 7 · 17\.2 mm inside/, 'the ring slider shows EU, US and the inside size');
await page.click('.finger-choice[data-finger=ring]');
assert.equal(await page.inputValue('.custom-form [name=size]'), 'EU 54 · US 7, ring finger', 'choosing a finger adds it to the size');
await page.click('.finger-choice[data-finger=ring]');
assert.equal(await page.inputValue('.custom-form [name=size]'), 'EU 54 · US 7', 'choosing a size fills the size box');
await page.check('.custom-form [name=design][value=help]', { force: true });
await page.check('.custom-form [name=design][value=know]', { force: true });
assert.equal(await page.inputValue('.custom-form [name=stones_other]'), 'Amethyst', 'switching the design answer back and forth keeps what was entered');
await page.fill('.custom-form [name=description]', 'An oval diamond ring with my initials inside');
await page.setInputFiles('.custom-form [name=files]', { name: 'sketch.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) });
await page.fill('.custom-form [name=name]', 'Nour Aoun');
await page.fill('.custom-form [name=email]', 'nour@example.com');
await page.click('.custom-form button[type=submit]');
assert.match(await page.locator('.custom-form .form-msg').textContent(), /phone number/, 'WhatsApp needs a phone number');
await page.fill('.custom-form [name=phone]', '+44 7700 900123');
// "Request a guidance call": weekdays only, 9am to 5pm Beirut time, and clearly a request, not a booking.
const dayIso = (want) => { const d = new Date(Date.now() + 7 * 86400000); while (!want(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
assert.ok(await page.locator('.call-fields').isHidden());
await page.click('.call-toggle');
assert.match(await page.locator('.call-fields').textContent(), /Monday to Friday, 9am to 5pm Beirut time[\s\S]*booked only once we confirm[\s\S]*12 hours[\s\S]*10 minutes late/);
assert.equal(await page.locator('.call-fields [name=call_time] option').count(), 17, 'times from 9:00 am to 4:30 pm, so a 30-minute call ends by 5pm');
await page.fill('.custom-form [name=call_date]', dayIso((d) => d === 6));
await page.selectOption('.custom-form [name=call_time]', '10:30');
await page.click('.custom-form button[type=submit]');
assert.match(await page.locator('.custom-form .form-msg').textContent(), /Monday to Friday/, 'a weekend day is refused');
await page.fill('.custom-form [name=call_date]', dayIso((d) => d >= 1 && d <= 5));
assert.equal(await page.locator('.custom-form a[href="size-guide.html"]').count(), 1, 'the form links to the size guide');
await page.click('.custom-form [data-guide=settings]');
assert.ok(await page.locator('#size-guide-settings').isVisible(), 'the settings guide opens as a pop-up on the same page');
assert.equal(await page.locator('#size-guide-settings img.cut-photo').count(), 8, 'the settings guide shows 8 setting photos');
await page.click('#size-guide-settings .size-guide-close');
await page.click('.custom-form button[type=submit]');
await page.waitForSelector('.custom-done');
assert.match(await page.locator('.custom-done').textContent(), /CR\d{3}/);
const [customRow] = await q("select piece, gold, stones, cut, setting, files, preferred_contact, guidance, call_time from custom_requests where email = 'nour@example.com'");
assert.equal(customRow.guidance, true, 'the guidance request is flagged for the team');
assert.match(await page.locator('.custom-done').textContent(), /requested, not yet booked/);
assert.equal(customRow.call_time, '10:30', 'the requested call time is saved');
assert.equal(customRow.preferred_contact, 'WhatsApp', 'the custom request keeps how the customer wants to be contacted');
assert.deepEqual([customRow.piece, customRow.gold, customRow.stones, customRow.cut, customRow.setting, customRow.files],
  ['Ring', 'Rose gold', ['Diamond', 'Other: Amethyst'], 'Oval', 'Halo', ['sketch.png']]);
const customMails = (await setState({})).emails.filter((e) => /Custom request|custom piece request/.test(e.subject));
assert.equal(customMails.length, 2);
assert.deepEqual(customMails.find((e) => e.to[0] === 'customerservice@siaramjewelry.com').attachments.map((a) => a.filename), ['sketch.png']);
await setState({ emails: [] });
await page.goto(`${ORIGIN}/size-guide.html`);
assert.equal(await page.locator('#rings .size-table tbody tr').count(), 21);
await page.goto(`${ORIGIN}/materials.html`);
assert.match(await page.locator('#gemstones').textContent(), /Diamond/);
assert.equal(await page.locator('#birthstones tbody tr').count(), 12);
step('custom request form: choices, sketch upload, saved with a CR number, emailed to the shop with the sketch; guide pages');

await page.goto(`${ORIGIN}/return-repair.html`);
await page.waitForSelector('.service-form');
await page.click('.service-form button[type=submit]');
assert.match(await page.locator('.service-form .form-msg').textContent(), /return, exchange or repair/);
await page.check('.service-form [name=kind][value=Repair]', { force: true });
await page.fill('.service-form [name=order_ref]', 's017');
await page.fill('.service-form [name=piece]', 'Horse Shoe Ring');
await page.fill('.service-form [name=problem]', 'One of the small stones is loose');
await page.fill('.service-form [name=cause]', 'Noticed it after it caught on my sweater');
await page.setInputFiles('.service-form [name=files]', { name: 'ring.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255]) });
await page.fill('.service-form [name=name]', 'Nour Aoun');
await page.fill('.service-form [name=phone]', '+961 70 123 456');
await page.fill('.service-form [name=email]', 'nour@example.com');
await page.check('.service-form [name=preferred_contact][value=Email]');
await page.click('.service-form button[type=submit]');
await page.waitForSelector('.service-done');
assert.match(await page.locator('.service-done').textContent(), /RR\d{3}/);
const [serviceRow] = await q("select kind, order_ref, piece, cause, files from service_requests where email = 'nour@example.com'");
assert.deepEqual([serviceRow.kind, serviceRow.order_ref, serviceRow.piece, serviceRow.cause, serviceRow.files],
  ['Repair', 'S017', 'Horse Shoe Ring', 'Noticed it after it caught on my sweater', ['ring.jpg']]);
const serviceMails = (await setState({})).emails.filter((e) => /Repair request|repair request/.test(e.subject));
assert.equal(serviceMails.length, 2);
assert.deepEqual(serviceMails.find((e) => e.to[0] === 'customerservice@siaramjewelry.com').attachments.map((a) => a.filename), ['ring.jpg']);
await setState({ emails: [] });
step('return and repair form: saved with an RR number, emailed to the shop with the photos and a copy to the customer');

await page.goto(`${ORIGIN}/gift-voucher.html`);
await page.waitForSelector('.voucher-form');
await page.check('.voucher-form [name=amount_choice][value=other]', { force: true });
assert.ok(await page.locator('.voucher-other').isVisible(), 'choosing Other shows the amount box');
await page.fill('.voucher-form [name=amount_other]', '80');
await page.click('.voucher-form button[type=submit]');
assert.match(await page.locator('.voucher-form .form-msg').textContent(), /start at \$100/);
await page.fill('.voucher-form [name=amount_other]', '400');
await page.fill('.voucher-form [name=recipient_name]', 'Maya Aoun');
await page.fill('.voucher-form [name=recipient_phone]', '+961 71 222 333');
assert.equal(await page.locator('.voucher-form [name=send_to]').count(), 0, 'vouchers always go to the recipient: no "send it to me" option');
assert.doesNotMatch(await page.locator('.voucher-form').textContent(), /print/i, 'the voucher is digital: nothing is printed');
await page.fill('.voucher-form [name=name]', 'Nour Aoun');
await page.fill('.voucher-form [name=phone]', '+961 70 123 456');
await page.fill('.voucher-form [name=email]', 'nour@example.com');
await page.check('.voucher-form [name=preferred_contact][value=Call]');
await page.fill('.voucher-form [name=message]', 'Happy birthday, Maya!');
await page.click('.voucher-form button[type=submit]');
assert.match(await page.locator('.voucher-form .form-msg').textContent(), /final sale/);
await page.check('.voucher-form [name=final_sale]');
await page.click('.voucher-form button[type=submit]');
await page.waitForSelector('.voucher-done');
assert.match(await page.locator('.voucher-done').textContent(), /VR\d{3}/);
const [voucherRow] = await q("select amount, recipient_phone, send_to, message from voucher_requests where email = 'nour@example.com'");
assert.deepEqual([Number(voucherRow.amount), voucherRow.recipient_phone, voucherRow.send_to, voucherRow.message],
  [400, '+961 71 222 333', 'recipient', 'Happy birthday, Maya!'], 'the personal message is saved with the request');
assert.match(await page.locator('.voucher-done').textContent(), /contact you within 2 days, by phone/, 'payment is arranged the way the buyer chose');
const voucherMails = (await setState({})).emails.filter((e) => /gift voucher (order|request)/i.test(e.subject));
assert.equal(voucherMails.length, 2);
await setState({ emails: [] });
step('gift voucher request: amount check, final-sale tick, always for the recipient, saved with a VR number, emailed to the shop and the buyer');

await page.goto(`${ORIGIN}/product-horseshoe-ring.html`);
await page.waitForSelector('.product-buy:not([hidden])');
assert.equal(await page.locator('.add-to-cart').count(), 0);
assert.equal(await page.locator('.product-price').textContent(), 'Price on request');
assert.equal(await page.locator('.wishlist-btn').count(), 1);
step('unpriced piece: no Add to Cart, enquiry + wishlist only');

await page.goto(`${ORIGIN}/product-v-bird-necklace.html`);
await page.waitForSelector('.add-to-cart');
assert.equal(await page.locator('.product-price').textContent(), '$120.00');
assert.equal(await page.locator('.product-actions a[href^="mailto:"]').count(), 0);
assert.match(await page.locator('[data-metal-note=yellow]').textContent(), /If this piece is out of stock in yellow gold, it is made to order: usually 7–10 days, up to 2–3 weeks in busy seasons/);
assert.ok(await page.locator('[data-metal-note=other]').isHidden(), 'the rose and white gold note only shows for those metals');
assert.match(await page.locator('.made-to-order-terms').textContent(), /including any piece with a different stone or pearl, are paid by Whish\s+payment link: a 50% deposit before production and 50% before delivery or pick-up\. They are final sale\./);
await page.waitForSelector('.stock-status .availability');
assert.match(await page.locator('.stock-status').textContent(), /In stock · delivered in 2–4 business days/, 'yellow gold is in stock');
await page.selectOption('.product-buy .qty-select', '2');
assert.match(await page.locator('.stock-status').textContent(), /1 in stock \+ 1 made to order\s+The piece made to order is usually ready in 7–10 days, up to 2–3 weeks in busy seasons\s+\(50% deposit by Whish, final sale\), and your whole order is delivered or ready to pick up together/,
  'asking for more than is in stock says 1 in stock + 1 made to order before the order, as the database will decide');
await page.selectOption('.product-buy .qty-select', '1');
assert.match(await page.locator('.stock-status').textContent(), /In stock/, 'back to one: in stock again');
await page.click('.metal-choice:has([value=rose])');
assert.ok(await page.locator('[data-metal-note=other]').isVisible() && await page.locator('[data-metal-note=yellow]').isHidden(), 'choosing rose gold shows the rose and white gold note');
assert.match(await page.locator('.stock-status').textContent(), /Made to order · usually ready in 7–10 days \(up to 2–3 weeks in busy seasons\), 50% deposit by Whish, final sale/, 'rose gold is made to order');
assert.ok(await page.locator('#alt-stone').isHidden(), 'the different stone list stays folded away until asked for');
await page.click('.alt-stone summary');
await page.selectOption('#alt-stone', 'black zircon');
await page.waitForSelector('#alt-stone-dialog[open]');
assert.match(await page.locator('#alt-stone-dialog').textContent(), /Made to order[\s\S]*usually 7–10 days, up to 2–3 weeks in busy seasons/, 'choosing a different stone says at once that it is made to order');
assert.match(await page.locator('#alt-stone-dialog').textContent(), /confirm the stone, its availability and the price/);
await page.click('#alt-stone-dialog .mto-cancel');
assert.equal(await page.inputValue('#alt-stone'), '', 'cancelling puts the piece back to the stones shown');
assert.ok(await page.locator('#alt-stone option[value=emerald]').count() === 1, 'other gemstones are offered');
await page.selectOption('#alt-stone', 'black zircon');
await page.waitForSelector('#alt-stone-dialog[open]');
await page.click('#alt-stone-dialog .mto-ok');
assert.ok(await page.locator('#alt-stone-dialog').isHidden());
assert.equal(await page.inputValue('#alt-stone'), 'black zircon', 'confirming keeps the choice');
await page.selectOption('.product-buy .qty-select', '2');
await page.click('.add-to-cart');
await page.waitForSelector('.store-toast.show');
assert.equal(await page.locator('.nav-store .cart-count').textContent(), '2');
await shot('product-page');
step('add 2 x V-Bird Necklace to cart; badge shows 2');

await page.goto(`${ORIGIN}/cart.html`);
await page.waitForSelector('.cart-line');
assert.equal(await page.locator('.cart-options').textContent(), '18k rose gold · Made with black zircon (to be confirmed)');
assert.match(await page.locator('.cart-line .availability').textContent(), /Made to order/);
assert.match(await page.locator('.cart-total').textContent(), /\$240\.00/);
await page.selectOption('.cart-line .qty-select', '1');
await page.waitForFunction(() => document.querySelector('.cart-total').textContent.includes('$120.00'));
await shot('cart');
step('cart totals update when quantity changes');

// 2 in yellow gold with 1 in stock: "1 in stock + 1 made to order", and the choice to order only the one in stock.
const keptCart = await page.evaluate(() => localStorage.getItem('siaram-cart'));
await page.evaluate(() => localStorage.setItem('siaram-cart', JSON.stringify([{ slug: 'v-bird-necklace', quantity: 2, metal: 'yellow', size: '', stone: '' }])));
await page.reload();
await page.waitForSelector('.cart-line .order-ready');
assert.match(await page.locator('.cart-line').textContent(), /1 in stock \+ 1 made to order[\s\S]*Happy to wait\? Keep 2\.[\s\S]*only order the\s+1 in stock/);
await page.click('.cart-line .order-ready');
await page.waitForFunction(() => document.querySelector('.cart-total').textContent.includes('$120.00'));
assert.match(await page.locator('.cart-line .availability').textContent(), /In stock/);
await page.evaluate((c) => localStorage.setItem('siaram-cart', c), keptCart);
await page.reload();
await page.waitForSelector('.cart-line');
step('more than in stock: "1 in stock + 1 made to order", with the choice to order only the one in stock');

await page.click('a.btn[href="checkout.html"]');
await page.waitForSelector('form.checkout-layout');
const govs = await page.locator('[name=governorate] option').allTextContents();
assert.ok(!govs.includes('South') && !govs.includes('Nabatieh'), 'South and Nabatieh are not offered');
assert.ok(govs.includes('Bekaa') && govs.includes('Beirut'));
assert.match(await page.locator('.checkout-main').textContent(), /within Lebanon, except Baalbek-Hermel, Nabatieh, South, by Wakilni/);
assert.equal(await page.locator('[name=fulfilment][value=collection]').count(), 1, 'free pick-up is offered');
assert.equal(await page.locator('[name=fulfilment][value=delivery]').isChecked(), true, 'delivery is the default');
assert.equal(await page.locator('.checkout-mode a[href="account.html?next=checkout.html#create"]').count(), 1, 'guests can create an account');
step('checkout lists Lebanese governorates without South');

// Delivery outside Lebanon is switched off for now (INTERNATIONAL in js/checkout.js).
assert.equal(await page.locator('[name=fulfilment][value=international]').count(), 0, 'no delivery outside Lebanon yet');
assert.doesNotMatch(await page.locator('.terms-summary').textContent(), /international/i);
step('delivery outside Lebanon is not offered yet');

await page.fill('[name=customer_name]', 'Lea Saab');
await page.fill('[name=phone]', '+961 3 123 456');
await page.fill('[name=email]', 'lea@example.com');
await page.check('[name=preferred_contact][value="Text message"]');
await page.selectOption('[name=governorate]', 'Beirut');
await page.fill('[name=city]', 'Achrafieh');
await page.fill('[name=street]', 'Rue Monnot');
await page.fill('[name=voucher_code]', 'SIARAM-OLD0-0000');
await page.click('.voucher-apply');
await page.waitForFunction(() => /expired on/.test(document.querySelector('.voucher-msg').textContent));
step('expired gift voucher is refused at checkout');

await page.fill('[name=voucher_code]', 'siaram-good-0001');
await page.click('.voucher-apply');
await page.waitForFunction(() => /Voucher applied/.test(document.querySelector('.voucher-msg').textContent));
assert.ok(await page.locator('.pay-choice').isHidden(), 'no cash / online choice when no in-stock piece is left to pay');
assert.match(await page.locator('.summary-lines').textContent(),
  /50% deposit by Whish before production\s*\$35\.00\s*By Whish before delivery\s*\$35\.00/,
  'the rose gold piece is made to order: a 50% deposit by Whish, and the rest before delivery');
// A pick-up with a made-to-order piece: the first pick-up day is 10 days away, on a weekday.
await page.check('[name=fulfilment][value=collection]', { force: true });
assert.ok(await page.locator('.pickup-fields').isVisible(), 'a pick-up asks for the day and time');
const firstDay = await page.locator('[name=pickup_date] option').nth(1).getAttribute('value');
const tenDays = new Date(); tenDays.setDate(tenDays.getDate() + 10); tenDays.setHours(0, 0, 0, 0);
assert.ok(new Date(`${firstDay}T12:00:00`) >= tenDays, `the first pick-up day (${firstDay}) is at least 10 days away`);
const latestFirst = new Date(); latestFirst.setDate(latestFirst.getDate() + 13); latestFirst.setHours(0, 0, 0, 0);
assert.ok(new Date(`${firstDay}T12:00:00`) <= latestFirst, `the first pick-up day (${firstDay}) is not weeks away`);
assert.ok(![0, 6].includes(new Date(`${firstDay}T12:00:00`).getDay()), 'pick-up days are weekdays');
assert.deepEqual((await page.locator('[name=pickup_time] option').allTextContents()).slice(1),
  ['10:00 am', '11:00 am', '12:00 pm', '2:00 pm', '3:00 pm', '4:00 pm']);
assert.match(await page.locator('.summary-lines').textContent(), /By Whish before pick-up\s*\$35\.00/);
await page.check('[name=fulfilment][value=delivery]', { force: true });
assert.ok(await page.locator('.pickup-fields').isHidden());
assert.match(await page.locator('.summary-lines').textContent(), /Delivery\s*\$5\.00\s*Total to pay in cash on delivery\s*\$5\.00/,
  'delivery is its own line and is paid to the driver in cash');
step('valid voucher applied to the jewellery: 120 - 50 = 70 by Whish (made to order), $5 delivery paid to the courier');

assert.match(await page.locator('.checkout-mode').textContent(), /Continue as a guest/, 'guest checkout is shown clearly');
assert.equal(await page.locator('form.checkout-layout [name=marketing_email]').count(), 0, 'checkout does not subscribe anyone');
assert.match(await page.locator('.terms-summary').textContent(), /change of mind/, 'checkout shows the delivery and returns terms');
await page.check('[name=accept_terms]');
await page.click('button[type=submit]');
await page.waitForFunction(() => /tick the confirmation/.test(document.querySelector('.checkout-error').textContent));
step('guest must confirm 18+');

await page.check('[name=age_confirmed]');
await page.check('[name=is_gift]');
assert.ok(await page.locator('.gift-fields').isVisible(), 'ticking "This is a gift" asks for the recipient');
await page.click('button[type=submit]');
assert.ok(await page.locator('.order-done').count() === 0, 'a gift needs the recipient name');
await page.fill('[name=gift_recipient_name]', 'Maya Aoun');
await page.fill('[name=gift_recipient_phone]', '+961 71 222 333');
await page.fill('[name=gift_message]', 'Happy birthday!');
await shot('checkout');
await page.click('button[type=submit]');
await page.waitForSelector('.order-done');
const doneText = await page.locator('.order-done').textContent();
const ref = doneText.match(/S\d{3,}/)[0];
assert.match(doneText, /\$70\.00/);
assert.match(doneText, /You pay only the \$5\.00 delivery fee in cash to the driver/);
assert.match(doneText, /Tracking is available when your order is dispatched/, 'the customer is told what happens next');
await shot('order-confirmation');
const [guestOrder] = await q('select * from orders where reference = $1', [ref]);
assert.ok(guestOrder.terms_accepted_at, 'the order records that the delivery and returns terms were accepted');
assert.match(ref, /^S\d{3}$/, 'order numbers look like the workbook invoice numbers');
assert.equal(guestOrder.user_id, null);
assert.equal(Number(guestOrder.total), 70);
assert.equal(Number(guestOrder.delivery_fee), 5);
assert.equal(guestOrder.fulfilment, 'delivery');
assert.equal(guestOrder.payment_method, 'cash');
assert.equal(guestOrder.preferred_contact, 'Text message', 'the order keeps how the customer wants to be contacted');
assert.equal(guestOrder.status, 'received');
assert.deepEqual([guestOrder.is_gift, guestOrder.gift_recipient_name, guestOrder.gift_recipient_phone, guestOrder.gift_message],
  [true, 'Maya Aoun', '+961 71 222 333', 'Happy birthday!'], 'the gift details are saved with the order');
assert.equal((await q('select made_to_order from order_items where order_id = $1', [guestOrder.id]))[0].made_to_order, true,
  'the rose gold piece is recorded as made to order');
assert.equal(Number((await q("select balance from gift_vouchers where code = 'SIARAM-GOOD-0001'"))[0].balance), 0);
let { emails } = await setState({});
assert.deepEqual(emails.map((e) => e.to[0]).sort(), ['customerservice@siaramjewelry.com', 'lea@example.com']);
assert.equal(await page.locator('.nav-store .cart-count').isHidden(), true);
assert.equal(await page.evaluate(() => localStorage.getItem('siaram-cart')), null);
step(`guest order ${ref} saved, voucher used, emails to shop + customer, cart emptied`);

// ------------------------------------------------ 10% off a first order
// The code from Maya's welcome email: refused with the phone of someone who has ordered before, accepted for her.
await page.evaluate(() => localStorage.setItem('siaram-cart', JSON.stringify([{ slug: 'v-bird-necklace', quantity: 1, metal: 'rose', size: '', stone: '' }])));
await page.goto(`${ORIGIN}/checkout.html`);
await page.waitForSelector('[name=welcome_code]');
await page.fill('[name=customer_name]', 'Maya Aoun');
await page.fill('[name=email]', 'maya@example.com');
await page.fill('[name=phone]', '+961 3 123 456');
await page.fill('[name=welcome_code]', welcomeCode);
await page.click('.welcome-apply');
await page.waitForFunction(() => /ordered from us before/.test(document.querySelector('.welcome-msg').textContent));
assert.doesNotMatch(await page.locator('.summary-lines').textContent(), /10% off/);
await page.fill('[name=phone]', '+961 71 444 555');
await page.click('.welcome-apply');
await page.waitForFunction(() => /Code applied/.test(document.querySelector('.welcome-msg').textContent));
assert.match(await page.locator('.summary-lines').textContent(), /First order 10% off\s*−\$12\.00/);
assert.match(await page.locator('.summary-lines').textContent(), /50% deposit by Whish before production\s*\$54\.00/, '10% off the made-to-order piece too');
await page.check('[name=preferred_contact][value=WhatsApp]');
await page.selectOption('[name=governorate]', 'Beirut');
await page.fill('[name=city]', 'Achrafieh');
await page.fill('[name=street]', 'Rue Monnot');
await page.check('[name=age_confirmed]');
await page.check('[name=accept_terms]');
await page.click('button[type=submit]');
await page.waitForSelector('.order-done');
assert.match(await page.locator('.order-done').textContent(), /50% deposit \(\$54\.00\)/);
const [firstOrder] = await q("select * from orders where email = 'maya@example.com'");
assert.deepEqual([Number(firstOrder.subtotal), Number(firstOrder.discount_amount), Number(firstOrder.total), firstOrder.welcome_code],
  [120, 12, 108, welcomeCode]);
({ emails } = await setState({}));
await setState({ emails: [] });
assert.match(emails.find((e) => e.to[0] === 'maya@example.com').html, /First order 10% off[\s\S]*\$12\.00/);
step('a first-order code from the welcome email: refused for a past customer, 10% off for a new one');

// ------------------------------------------------ accounts
await page.goto(`${ORIGIN}/account.html`);
await page.waitForSelector('[data-form=signup]');
// Birthdays are chosen as day, month and year; '' leaves all three empty.
const pickBirthday = async (form, iso) => {
  const [y, m, d] = iso ? iso.split('-') : ['', '', ''];
  await page.selectOption(`${form} [name=bday_day]`, d);
  await page.selectOption(`${form} [name=bday_month]`, m);
  await page.selectOption(`${form} [name=bday_year]`, y);
};
const signup = async (dob, { accept = true, whatsapp = false } = {}) => {
  await page.fill('[data-form=signup] [name=first_name]', 'Rana');
  await page.fill('[data-form=signup] [name=last_name]', 'Haddad');
  await page.fill('[data-form=signup] [name=email]', 'rana@example.com');
  await page.fill('[data-form=signup] [name=phone]', '+961 70 000 000');
  await pickBirthday('[data-form=signup]', dob);
  await page.fill('[data-form=signup] [name=password]', 'correct-horse');
  await page.setChecked('[data-form=signup] [name=accept]', accept);
  await page.setChecked('[data-form=signup] [name=marketing_whatsapp]', whatsapp);
  await page.click('[data-form=signup] button');
};
await signup('', { accept: false });
await page.waitForFunction(() => /confirm you are 18 or older/.test(document.querySelector('[data-form=signup] .form-msg').textContent));
step('sign-up needs the "I am 18 or older" box');

const teen = new Date(Date.UTC(new Date().getFullYear() - 18, 11, 31)); // turns 18 on 31 December
await signup(teen.toISOString().slice(0, 10));
await page.waitForFunction(() => /18 or older/.test(document.querySelector('[data-form=signup] .form-msg').textContent));
assert.equal((await q("select count(*)::int as n from auth.users where email = 'rana@example.com'"))[0].n, 0);
await shot('account-signed-out');
step('under-18 birthday refused at sign-up');

await signup('', { whatsapp: true });
await page.waitForSelector('.account-tabs');
assert.match(await page.locator('.account-head h2').textContent(), /Hello, Rana/);
const [newProfile] = await q("select * from profiles where first_name = 'Rana'");
assert.equal(newProfile.date_of_birth, null);
assert.equal(newProfile.age_confirmed, true);
assert.equal(newProfile.marketing_email, false);
assert.equal(newProfile.marketing_whatsapp, true);
step('sign-up without a birthday works; WhatsApp opt-in saved, email left off');

await page.click('.account-tabs >> text=Addresses');
await page.waitForSelector('.address-form');
assert.ok(!(await page.locator('.address-form [name=governorate] option').allTextContents()).includes('South'));
await page.fill('.address-form [name=label]', 'Home');
await page.fill('.address-form [name=recipient_name]', 'Rana Haddad');
await page.fill('.address-form [name=phone]', '+961 70 000 000');
await page.selectOption('.address-form [name=governorate]', 'Mount Lebanon');
await page.fill('.address-form [name=city]', 'Jounieh');
await page.fill('.address-form [name=street]', 'Main Road');
await page.click('.address-form button');
await page.waitForSelector('.address-card');
assert.match(await page.locator('.address-card').textContent(), /Preferred/);
step('saved a preferred address');

await page.goto(`${ORIGIN}/product-crescent-moon-ring.html`);
await page.waitForSelector('.wishlist-btn');
await page.click('.wishlist-btn');
await page.waitForSelector('.wishlist-btn.saved');
await page.click('.add-to-cart');
assert.match(await page.locator('.store-toast').textContent(), /Please choose a ring size first\./, 'a ring needs a size');
await page.click('.size-guide-open');
assert.equal(await page.locator('#size-guide-ring').isVisible(), true, 'the ring size guide opens as a pop-up');
await page.click('#size-guide-ring .size-guide-close');
await page.selectOption('.size-select', 'EU 54');
await page.click('.add-to-cart');
await page.goto(`${ORIGIN}/account.html#wishlist`);
await page.waitForSelector('.wish-card');
assert.match(await page.locator('.wish-card').textContent(), /Lune Ring/);
await shot('account-wishlist');
step('wishlist saves a piece and lists it in the account');

await page.goto(`${ORIGIN}/checkout.html`);
await page.waitForSelector('form.checkout-layout');
assert.equal(await page.inputValue('[name=customer_name]'), 'Rana Haddad');
assert.equal(await page.inputValue('[name=email]'), 'rana@example.com');
assert.equal(await page.inputValue('[name=governorate]'), 'Mount Lebanon');
assert.equal(await page.locator('[name=age_confirmed]').count(), 0);
await page.check('[name=preferred_contact][value=WhatsApp]');
assert.equal(await page.locator('.address-fields').isVisible(), true, 'the address is always asked for');
assert.match(await page.locator('.summary-total').textContent(), /Total to pay in cash on delivery\s*\$90\.00/, 'the $85 piece plus $5 delivery');
// Paying online: the in-stock piece goes on a Whish payment link and the driver collects only the delivery fee.
await page.check('[name=payment_method][value=whish]', { force: true });
assert.match(await page.locator('.summary-lines').textContent(), /Total to pay in cash on delivery\s*\$5\.00\s*To pay by Whish payment link\s*\$85\.00/,
  '"Pay online by Whish payment link" moves the piece to a Whish payment link');
assert.match(await page.locator('.pay-details').textContent(), /Whish payment link, before dispatch: \$85\.00/);
await page.check('[name=payment_method][value=cash]', { force: true });
assert.match(await page.locator('.summary-total').textContent(), /Total to pay in cash on delivery\s*\$90\.00/, 'and back to cash on delivery');
// Pick-up: free, no address, cash paid at pick-up; switching back to delivery keeps the address.
await page.check('[name=fulfilment][value=collection]', { force: true });
assert.equal(await page.locator('.address-fields').isVisible(), false, 'no address for a pick-up');
assert.match(await page.locator('.summary-lines').textContent(), /Pick-up\s*Free\s*Total to pay in cash at pick-up\s*\$85\.00/);
assert.match(await page.locator('.pay-choice').textContent(), /Cash at pick-up/);
assert.match(await page.locator('.pay-details').textContent(), /Cash at pick-up: \$85\.00/);
const nextDay = await page.locator('[name=pickup_date] option').nth(1).getAttribute('value');
const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);
assert.ok(new Date(`${nextDay}T12:00:00`) >= tomorrow && new Date(`${nextDay}T12:00:00`) < new Date(tomorrow.getTime() + 4 * 864e5),
  'in stock: pick up from the next weekday');
await page.selectOption('[name=pickup_date]', nextDay);
await page.selectOption('[name=pickup_time]', '11:00');
await shot('checkout-pickup');
await page.check('[name=payment_method][value=whish]', { force: true });
assert.match(await page.locator('.pay-details').textContent(), /Whish payment link, before pick-up: \$85\.00/);
assert.doesNotMatch(await page.locator('.summary-lines').textContent(), /cash/i, 'nothing to pay in cash');
await page.check('[name=payment_method][value=cash]', { force: true });
await page.check('[name=fulfilment][value=delivery]', { force: true });
assert.equal(await page.inputValue('[name=governorate]'), 'Mount Lebanon', 'the address is kept');
assert.match(await page.locator('.summary-total').textContent(), /Total to pay in cash on delivery\s*\$90\.00/);
await page.check('[name=accept_terms]');
await page.click('button[type=submit]');
await page.waitForSelector('.order-done');
assert.match(await page.locator('.order-done').textContent(), /pay \$90\.00\s+in cash to the driver when your order arrives, including \$5\.00 delivery/);
assert.equal((await q("select quantity from stock where product_slug = 'crescent-moon-ring' and size = 'EU 54'"))[0].quantity, 0,
  'the order takes the ring off stock');
const ref2 = (await page.locator('.order-done').textContent()).match(/S\d{3,}/)[0];
const [memberOrder] = await q('select o.*, p.first_name from orders o join profiles p on p.id = o.user_id where reference = $1', [ref2]);
assert.equal(memberOrder.first_name, 'Rana');
assert.equal(Number(memberOrder.total), 85);
assert.equal(memberOrder.fulfilment, 'delivery');
assert.equal(memberOrder.governorate, 'Mount Lebanon');
assert.equal(memberOrder.payment_method, 'cash');
step(`signed-in checkout prefilled from profile + preferred address; order ${ref2} delivered, paid in cash, linked to account`);

await page.goto(`${ORIGIN}/account.html#orders`);
await page.waitForSelector('.order-card');
assert.match(await page.locator('.order-card').textContent(), new RegExp(`${ref2}.*Ready for pickup by the courier`, 's'),
  'an order with everything in stock goes to the courier automatically');
assert.equal(await page.locator('.order-card').count(), 1, 'guest order by someone else is not shown');
await shot('account-orders');
step('order history shows the order and its status');

assert.equal(await page.locator('.account-tabs a[href="#workbook"]').count(), 0, 'customers do not see the Workbook tab');
await setState({ ownerEmails: 'rana@example.com' });
await page.goto(`${ORIGIN}/account.html#workbook`);
await page.reload();
await page.waitForSelector('.workbook-form');
const [download] = await Promise.all([page.waitForEvent('download'), page.click('.workbook-form [data-kind=workbook]')]);
assert.match(download.suggestedFilename(), /^Siaram-workbook\.xlsx$/);
const workbookFile = fs.readFileSync(await download.path());
assert.equal(workbookFile.subarray(0, 2).toString(), 'PK', 'an Excel file');
const workbookText = workbookFile.toString('utf8');
assert.match(workbookText, /<sheet name="Sales"[^>]*\/><sheet name="Customers"/, 'with a Sales tab and a Customers tab');
assert.ok(workbookText.includes(`<t xml:space="preserve">${ref2}</t>`), 'listing the website order');
await shot('account-workbook');
step('the owner gets a Workbook tab and downloads one Excel file with Sales and Customers tabs');

assert.deepEqual(await page.locator('.account-tabs a').allTextContents(), ['Record a Sale', 'Custom Orders', 'Gift Vouchers', 'Workbook', 'Zoho'],
  'the owner gets an admin page, not the customer tabs');
// Gift Vouchers tab: the request made earlier waits for payment; Mark as paid creates the voucher.
await page.click('.account-tabs a[href="#vouchers"]');
await page.waitForSelector('.voucher-admin');
const waiting = page.locator('.voucher-row').filter({ hasText: 'Waiting for payment' }).first();
const waitingRef = await waiting.getAttribute('data-ref');
await waiting.locator('[data-status=paid]').click();
await page.waitForFunction((ref) => document.querySelector(`.voucher-row[data-ref="${ref}"]`)?.textContent.includes('Code'), waitingRef);
const [paidRow] = await q(`select status, voucher_code from voucher_requests where reference = '${waitingRef}'`);
assert.ok(['paid', 'issued'].includes(paidRow.status) && paidRow.voucher_code, 'Mark as paid creates the voucher');
step('the owner marks a gift voucher request paid on the Gift Vouchers tab');
await page.click('.account-tabs a[href="#sale"]');
await page.waitForSelector('.sale-form');
await page.selectOption('.sale-form [name=channel]', 'Instagram');
await page.fill('.sale-form [name=customer_name]', 'Maya Khoury');
await page.fill('.sale-form [name=email]', 'maya.k@example.com');
await page.fill('.sale-form [name=address]', 'Mar Mikhael, Beirut');
const salePhone = page.locator('.sale-form [name=phone]');
const saleCode = page.locator('.sale-form .phone-cc-shown');
await salePhone.click();
assert.equal(await salePhone.inputValue(), '', 'the box holds only the local number');
assert.match(await saleCode.textContent(), /\+961$/, 'Lebanon is chosen to start with');
await salePhone.pressSequentially('3506235');
await salePhone.blur();
assert.equal(await salePhone.inputValue(), '3506235', 'a local number is left as typed; no code is added in the box');
assert.equal(await salePhone.evaluate((i) => i.value), '+961 3506235', 'the form reads the number with its code');
await salePhone.fill('+961 3 506 235');
await salePhone.blur();
assert.equal(await salePhone.inputValue(), '3 506 235', 'a pasted code moves to the picker');
await salePhone.fill('');
await page.selectOption('.sale-form .phone-cc select', 'FR');
await salePhone.fill('06 12 34 56 78');
await salePhone.blur();
assert.equal(await salePhone.inputValue(), '6 12 34 56 78', 'the leading 0 is dropped');
assert.match(await saleCode.textContent(), /\+33$/);
await salePhone.fill('0044 7700 900123');
assert.match(await saleCode.textContent(), /\+44$/, 'typing another code switches the flag');
await salePhone.fill('+33 6 12 34 56 78');
await setState({ emails: [] });
await page.selectOption('.sale-line [name=slug]', 'horseshoe-necklace');
assert.ok(Number(await page.inputValue('.sale-line [name=unit_price]')) > 0, 'choosing a piece fills in its price');
await page.fill('.sale-line [name=unit_price]', '400');
await page.uncheck('.sale-line [name=from_stock]');
await page.click('.sale-add');
await page.selectOption('.sale-line:nth-child(2) [name=slug]', 'horseshoe-ring');
assert.ok(await page.locator('.sale-line:nth-child(2) [name=size]').isVisible(), 'rings show a size choice');
assert.ok(await page.locator('.sale-line:nth-child(2) [name=size]').isEnabled());
assert.ok(!(await page.locator('.sale-line:nth-child(1) [name=size]').isVisible()), 'necklaces have no size box');
await page.uncheck('.sale-line:nth-child(2) [name=from_stock]');
await page.fill('.sale-line:nth-child(2) [name=unit_price]', '300');
await page.selectOption('.sale-form [name=payment_method]', 'card');
await page.fill('.sale-form [name=discount]', '10%');
assert.match(await page.locator('.sale-total').textContent(), /\$700\.00.*10% off: -\$70\.00.*Total: \$630\.00/, 'the total shows the discount');
await shot('account-record-sale');
await page.click('.sale-form button[type=submit]');
await page.waitForFunction(() => document.querySelector('.order-done') || document.querySelector('.sale-form .form-msg')?.textContent);
assert.equal(await page.locator('.sale-form .form-msg').count() ? await page.locator('.sale-form .form-msg').textContent() : '', '', 'no error');
assert.match(await page.locator('.order-done').textContent(), /Total \$630\.00 after a 10% discount \(-\$70\.00\)/);
const saleRef = (await page.locator('.order-done h2').textContent()).trim();
assert.match(saleRef, /^S\d{3}$/);
const [saleRow] = await q(`select channel, payment_method, status, (select count(*)::int from order_items i where i.order_id = o.id) as lines
                            from orders o where reference = '${saleRef}'`);
assert.deepEqual([saleRow.channel, saleRow.payment_method, saleRow.status, saleRow.lines], ['Instagram', 'card', 'preparing', 2]);
const [saleContact] = await q(`select phone, street from orders where reference = '${saleRef}'`);
assert.deepEqual([saleContact.phone, saleContact.street], ['+33 6 12 34 56 78', 'Mar Mikhael, Beirut']);
const [saleDiscount] = await q(`select subtotal, discount_percent, discount_amount, total from orders where reference = '${saleRef}'`);
assert.deepEqual([saleDiscount.subtotal, saleDiscount.discount_percent, saleDiscount.discount_amount, saleDiscount.total].map(Number), [700, 10, 70, 630]);
const receiptMail = (await setState({})).emails.find((e) => e.to[0] === 'maya.k@example.com');
assert.equal(receiptMail?.subject, `Your Siaram receipt ${saleRef}`);
assert.equal(receiptMail.attachments.length, 2, 'receipt and care and warranty card');
assert.match(await page.locator('.sale-receipt-note').textContent(), /emailed to maya\.k@example\.com/);
const [receiptDownload] = await Promise.all([page.waitForEvent('download'), page.click('.sale-receipt')]);
assert.equal(receiptDownload.suggestedFilename(), `Siaram-receipt-${saleRef}.pdf`);
assert.equal(fs.readFileSync(await receiptDownload.path()).subarray(0, 4).toString(), '%PDF');
await page.click('.account-tabs a[href="#zoho"]');
await page.waitForSelector('.zoho-card');
assert.match(await page.locator('.zoho-card').textContent(), /ZOHO_CLIENT_ID/, 'the Zoho tab says which secrets to add first');
assert.ok(await page.locator('.zoho-connect').isDisabled());
await shot('account-zoho');
// An earlier sale's receipt, sent again from the Record a Sale tab.
await setState({ emails: [] });
await page.click('.account-tabs a[href="#sale"]');
await page.waitForSelector('.past-receipt');
await page.fill('.past-receipt [name=past_reference]', 'drop');
await page.click('.past-receipt .past-continue');
assert.match(await page.locator('.past-receipt .past-msg').textContent(), /sale number like S018/);
await page.fill('.past-receipt [name=past_reference]', saleRef.toLowerCase());
await page.click('.past-receipt .past-continue');
await page.fill('.past-receipt .email-receipt-form [name=email]', 'maya.later@example.com');
await page.click('.past-receipt .email-receipt-form [type=submit]');
await page.waitForFunction(() => /emailed to maya\.later@example\.com/.test(document.querySelector('.past-receipt .email-receipt-form .form-msg')?.textContent || ''));
assert.equal((await setState({})).emails.find((e) => e.to[0] === 'maya.later@example.com')?.subject, `Your Siaram receipt ${saleRef}`);
step('the owner can email the receipt of an earlier sale or custom order again, to any address');
await setState({ emails: [] });
await page.click('.account-tabs a[href="#custom"]');
await page.waitForSelector('.custom-form');
await page.fill('.custom-form [name=customer_name]', 'Hala Custom');
await page.fill('.custom-form [name=email]', 'hala.c@example.com');
await page.selectOption('.custom-form [name=piece_type]', 'Necklace');
await page.fill('.custom-form [name=description]', 'Heart pendant with the initial H');
await page.fill('.custom-form [name=agreed_price]', '900');
await page.fill('.custom-form [name=deposit]', '300');
await page.fill('.custom-form [name=estimated_cost]', '350');
await page.click('.custom-form [type=submit]');
await page.waitForFunction(() => /recorded for/.test(document.querySelector('.custom-admin > .form-msg')?.textContent || ''));
const [co] = await q("select reference, status, deposit, agreed_price from custom_orders where customer_name = 'Hala Custom'");
assert.match(co.reference, /^CO\d{3}$/);
assert.deepEqual([co.status, Number(co.deposit), Number(co.agreed_price)], ['In Production', 300, 900]);
const depositMail = (await setState({})).emails.find((e) => e.to[0] === 'hala.c@example.com');
assert.equal(depositMail?.subject, `Your Siaram custom order ${co.reference}`);
assert.match(depositMail.html, /600/, 'the deposit receipt shows what is still to pay');
await setState({ emails: [] });
const coRow = `.custom-row[data-ref="${co.reference}"]`;
await page.selectOption(`${coRow} [name=status]`, 'Ready');
await page.waitForFunction(() => /is now marked Ready/.test(document.querySelector('.custom-admin > .form-msg')?.textContent || ''));
assert.equal((await q(`select status from custom_orders where reference = '${co.reference}'`))[0].status, 'Ready');
await page.click(`${coRow} .custom-deliver`);
assert.equal(await page.inputValue(`${coRow} .deliver-form [name=final_payment]`), '600');
await page.fill(`${coRow} .deliver-form [name=final_payment]`, '500');
await page.click(`${coRow} .deliver-form [type=submit]`);
await page.waitForFunction(() => /rest to pay/i.test(document.querySelector('.deliver-form .form-msg')?.textContent || ''));
await page.fill(`${coRow} .deliver-form [name=final_payment]`, '600');
await page.fill(`${coRow} .deliver-form [name=supplier]`, 'Raffos');
await page.fill(`${coRow} .deliver-form [name=supplier_cost]`, '340');
await page.click(`${coRow} .deliver-form [type=submit]`);
await page.waitForFunction(() => /is delivered: sale/.test(document.querySelector('.custom-admin > .form-msg')?.textContent || ''));
const [delivered] = await q(`select c.status, c.supplier_cost, o.reference, o.total, o.status as order_status from custom_orders c join orders o on o.id = c.order_id where c.reference = '${co.reference}'`);
assert.deepEqual([delivered.status, Number(delivered.supplier_cost), Number(delivered.total), delivered.order_status], ['Delivered', 340, 900, 'delivered']);
assert.match(await page.locator('.custom-admin > .form-msg').textContent(), new RegExp(delivered.reference));
const finalMail = (await setState({})).emails.find((e) => e.to[0] === 'hala.c@example.com');
assert.equal(finalMail?.subject, `Your Siaram receipt ${delivered.reference}`);
assert.equal(finalMail.attachments.length, 2, 'receipt and care and warranty card');
const [coDownload] = await Promise.all([page.waitForEvent('download'), page.click(`${coRow} .custom-receipt`)]);
assert.equal(coDownload.suggestedFilename(), `Siaram-receipt-${delivered.reference}.pdf`);
// The receipt emailed again later, to another address.
await setState({ emails: [] });
await page.click(`${coRow} .custom-email-receipt`);
assert.equal(await page.inputValue(`${coRow} .email-receipt-form [name=email]`), 'hala.c@example.com', 'the saved email is filled in');
await page.fill(`${coRow} .email-receipt-form [name=email]`, 'hala.work@example.com');
await page.click(`${coRow} .email-receipt-form [type=submit]`);
await page.waitForFunction(() => /emailed to hala\.work@example\.com/.test(document.querySelector('.email-receipt-form .form-msg')?.textContent || ''));
const againMail = (await setState({})).emails.find((e) => e.to[0] === 'hala.work@example.com');
assert.equal(againMail?.subject, `Your Siaram receipt ${delivered.reference}`);
assert.equal(againMail.attachments.length, 2);
await setState({ emails: [] });
await shot('account-custom-orders');
step('the owner records a custom order with a deposit (deposit receipt emailed), marks it ready, then delivered: it becomes a sale with its receipt');

// Sent with the courier: a custom order from Instagram, then a sale from WhatsApp.
await page.fill('.custom-form [name=customer_name]', 'Maya Courier');
await page.fill('.custom-form [name=phone]', '70 123 456');
assert.ok(await page.locator('.custom-form .courier-fields').isHidden(), 'given in person by default');
assert.ok(await page.$eval('.custom-form [name=handover] option[value=courier]', (o) => o.disabled), 'an in-person order is handed over');
await page.selectOption('.custom-form [name=channel]', 'Instagram');
await page.selectOption('.custom-form [name=handover]', 'courier');
assert.ok(await page.locator('.custom-form [name=address]').isHidden(), 'the address goes in the courier boxes');
await page.selectOption('.custom-form [name=governorate]', 'Mount Lebanon');
await page.fill('.custom-form [name=city]', 'Jounieh');
await page.fill('.custom-form [name=street]', 'Main road, Building 2');
await page.fill('.custom-form [name=description]', 'Name bracelet');
await page.selectOption('.custom-form [name=piece_type]', 'Bracelet');
await page.fill('.custom-form [name=agreed_price]', '600');
await page.fill('.custom-form [name=deposit]', '300');
await page.click('.custom-form [type=submit]');
await page.waitForFunction(() => /Maya Courier/.test(document.querySelector('.custom-admin > .form-msg')?.textContent || ''));
const [co2] = await q("select reference from custom_orders where customer_name = 'Maya Courier'");
const co2Row = `.custom-row[data-ref="${co2.reference}"]`;
assert.match(await page.locator(co2Row).textContent(), /to send with the courier/);
await page.click(`${co2Row} .custom-deliver`);
assert.equal(await page.inputValue(`${co2Row} .deliver-form [name=city]`), 'Jounieh', 'the address is filled in from the order');
assert.equal(await page.inputValue(`${co2Row} .deliver-form [name=governorate]`), 'Mount Lebanon');
assert.ok(await page.locator(`${co2Row} .deliver-form [name=delivered_on]`).isHidden(), 'no delivery date until Wakilni delivers it');
assert.ok(await page.locator(`${co2Row} .deliver-form [name=final_payment_method]`).isHidden(), 'the driver collects it in cash');
assert.equal(await page.locator(`${co2Row} .deliver-form [type=submit]`).textContent(), 'Book the Courier');
await page.click(`${co2Row} .deliver-form [type=submit]`);
await page.waitForFunction(() => /is with the courier as sale/.test(document.querySelector('.custom-admin > .form-msg')?.textContent || ''));
assert.match(await page.locator('.custom-admin > .form-msg').textContent(), /driver collects \$305\.00\s+in cash, including the \$5\.00 delivery fee/);
const [co2Sale] = await q(`select o.status, o.fulfilment, o.city, o.courier_collect, c.status as custom_status from custom_orders c
  join orders o on o.id = c.order_id where c.reference = '${co2.reference}'`);
assert.deepEqual([co2Sale.status, co2Sale.fulfilment, co2Sale.city, Number(co2Sale.courier_collect), co2Sale.custom_status],
  ['ready', 'delivery', 'Jounieh', 300, 'Ready']);
assert.match(await page.locator(co2Row).textContent(), /With the courier as sale S\d+/);
await q(`update orders set status = 'delivered' where id = (select order_id from custom_orders where reference = '${co2.reference}')`);
assert.equal((await q(`select status from custom_orders where reference = '${co2.reference}'`))[0].status, 'Delivered',
  'delivered by Wakilni, the custom order is delivered');
await page.click('.account-tabs a[href="#sale"]');
await page.waitForSelector('.sale-form');
assert.ok(await page.$eval('.sale-form [name=handover] option[value=courier]', (o) => o.disabled), 'an in-person sale is handed over');
await page.selectOption('.sale-form [name=channel]', 'WhatsApp');
await page.selectOption('.sale-form [name=handover]', 'courier');
await page.fill('.sale-form [name=customer_name]', 'Nour Courier');
await page.fill('.sale-form [name=phone]', '3 444 555');
await page.selectOption('.sale-form [name=governorate]', 'Beirut');
await page.fill('.sale-form [name=city]', 'Achrafieh');
await page.fill('.sale-form [name=street]', 'Sursock St');
await page.selectOption('.sale-line [name=slug]', 'horseshoe-necklace');
await page.uncheck('.sale-line [name=from_stock]');
await page.click('.sale-form [type=submit]');
await page.waitForSelector('.sale-courier-note');
assert.match(await page.locator('.sale-courier-note').textContent(), /booked with Wakilni once the piece is made/);
const [courierSale] = await q("select status, fulfilment, governorate, courier_collect from orders where customer_name = 'Nour Courier'");
assert.deepEqual([courierSale.status, courierSale.fulfilment, courierSale.governorate, Number(courierSale.courier_collect) > 0],
  ['preparing', 'delivery', 'Beirut', true]);
step('custom orders and sales from Instagram or WhatsApp can be sent with the courier: the address is kept and Wakilni books it');
await setState({ ownerEmails: 'owner@siaram.test' });
step('the owner records an Instagram sale with two pieces; it gets the next order number, the customer gets the receipt, and the owner can download it');

await page.goto(`${ORIGIN}/account.html#details`);
await page.waitForSelector('.details-form');
assert.equal(await page.isChecked('.details-form [name=marketing_whatsapp]'), true);
await pickBirthday('.details-form', teen.toISOString().slice(0, 10));
await page.click('.details-form button');
await page.waitForFunction(() => /18 or older/.test(document.querySelector('.details-form .form-msg').textContent));
await page.fill('.details-form [name=phone]', '+961 70 999 999');
await pickBirthday('.details-form', '1995-04-02');
await page.uncheck('.details-form [name=marketing_whatsapp]');
await page.check('.details-form [name=marketing_email]');
await page.click('.details-form button');
await page.waitForFunction(() => document.querySelector('.details-form .form-msg').textContent === 'Saved.');
const [edited] = await q("select phone, to_char(date_of_birth, 'YYYY-MM-DD') as dob, marketing_email, marketing_whatsapp, marketing_updated_at from profiles where first_name = 'Rana'");
assert.deepEqual([edited.phone, edited.dob, edited.marketing_email, edited.marketing_whatsapp], ['+961 70 999 999', '1995-04-02', true, false]);
assert.ok(edited.marketing_updated_at);
step('customer can update details, add a birthday and change marketing choices');

await page.click('.sign-out');
await page.waitForSelector('[data-form=signin]');
await page.fill('[data-form=signin] [name=email]', 'rana@example.com');
await page.fill('[data-form=signin] [name=password]', 'wrong');
await page.click('[data-form=signin] button');
await page.waitForFunction(() => /Incorrect/.test(document.querySelector('[data-form=signin] .form-msg').textContent));
await page.fill('[data-form=signin] [name=password]', 'correct-horse');
await page.click('[data-form=signin] button');
await page.waitForSelector('.account-tabs');
step('sign out and sign back in');
const storage = await page.evaluate(() => ({ keys: Object.keys(localStorage).sort(), session: Object.keys(sessionStorage), cookie: document.cookie }));
const cookies = await ctx.cookies();
console.log('   browser storage:', JSON.stringify(storage), 'cookies:', cookies.length);
assert.equal(cookies.length, 0);
assert.equal(storage.cookie, '');
assert.deepEqual(storage.session, []);
assert.ok(storage.keys.every((k) => ['siaram-cart', 'siaram-last-active', 'siaram-offer-popup'].includes(k) || /^sb-[\w.-]+-auth-token$/.test(k)), storage.keys.join());
step('browser storage matches the Privacy Policy register (no cookies)');

await page.goto(`${ORIGIN}/account.html#details`);
await page.waitForSelector('.delete-account');
await page.click('.delete-account');
await page.waitForFunction(() => /has been deleted/.test(document.querySelector('#store-root').textContent));
assert.equal((await q("select count(*)::int as n from auth.users where email = 'rana@example.com'"))[0].n, 0);
assert.equal((await q('select user_id from orders where reference = $1', [ref2]))[0].user_id, null);
step('account deletion removes the account and keeps the order record');

// ------------------------------------------------ mobile
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${ORIGIN}/product-v-bird-necklace.html`);
await page.waitForSelector('.add-to-cart');
await page.click('.add-to-cart');
await shot('mobile-product');
await page.goto(`${ORIGIN}/checkout.html`);
await page.waitForSelector('form.checkout-layout');
await shot('mobile-checkout');
const sw = await page.evaluate(() => document.documentElement.scrollWidth);
assert.equal(sw, 390, 'no horizontal scroll on phone');
step('mobile layout has no horizontal scroll');

console.log('   failed requests:', failed);
const expected = ['400 /sb/functions/v1/check-voucher', '400 /sb/functions/v1/check-voucher', '400 /sb/functions/v1/record-sale', '400 /sb/auth/v1/token?grant_type=password'];
assert.deepEqual(failed, expected, 'only the deliberate failures (expired voucher, first-order code for a past customer, wrong custom-order payment, wrong password)');
assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
step('no JavaScript errors');
await browser.close();
await db.end();
console.log('ALL END-TO-END STORE TESTS PASSED');
