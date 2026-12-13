// Shared helpers for the store's server functions (Supabase Edge Functions; the tests run them in Node).
// Talks to Supabase and Resend over plain HTTPS, so no npm packages are needed.
//
// Environment variables. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase itself;
// the rest are set in Supabase -> Edge Functions -> Secrets:
//   RESEND_API_KEY             Resend -> API Keys
//   STORE_EMAIL_FROM           e.g. Siaram Jewelry <orders@siaramjewelry.com>
//   ORDER_NOTIFY_EMAIL         where new orders are sent, e.g. customerservice@siaramjewelry.com
//   SITE_URL                   https://siaramjewelry.com
//   OWNER_EMAILS               optional: who sees the Workbook download (comma separated)
import { Buffer } from 'node:buffer';
import { CATALOGUE } from './catalogue.mjs';

export const env = (name) => (globalThis.Deno ? globalThis.Deno.env.get(name) : process.env[name]) || '';

export class CustomerError extends Error {}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export function configured() {
  return Boolean(env('SUPABASE_URL') && env('SUPABASE_SERVICE_ROLE_KEY'));
}

// Works with both the legacy service_role key (a JWT, also sent as a Bearer token)
// and the newer sb_secret_ keys (sent only as apikey).
function serviceHeaders() {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
  return headers;
}

// Calls a database function. Errors raised on purpose in the database (code P0001)
// carry a message meant for the customer; anything else is reported generically.
export async function rpc(name, args) {
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (body && body.code === 'P0001') throw new CustomerError(body.message);
    console.error(`rpc ${name} failed`, res.status, body);
    throw new Error(`Database call ${name} failed`);
  }
  return body;
}

// Returns the signed-in customer for a request, or null for guests.
export async function userFromRequest(req) {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), authorization: auth },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function deleteUser(userId) {
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
  });
  if (!res.ok) throw new Error(`Deleting user ${userId} failed: ${res.status} ${await res.text()}`);
}

export async function readJson(req, maxBytes = 20000) {
  const text = await req.text();
  if (text.length > maxBytes) throw new CustomerError('Request too large.');
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new CustomerError('Invalid request.');
  }
}

// ---------------------------------------------------------------- how the customer likes to be contacted
export const CONTACT_METHODS = ['Call', 'Text message', 'WhatsApp', 'Email'];
export const contactMethod = (value) => (CONTACT_METHODS.includes(String(value || '')) ? String(value) : '');
// "We will reply by ..." wording for each method.
export const replyBy = (method) => ({ Call: 'phone', 'Text message': 'text message', WhatsApp: 'WhatsApp', Email: 'email' })[method] || 'email';

// ---------------------------------------------------------------- email
export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const money = (value) => `$${Number(value || 0).toFixed(2)}`;

export function emailLayout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#f3ede2;font-family:Georgia,serif;color:#2a2a24">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf9;border:1px solid #e3dccd">
<tr><td style="background:#0a3b2e;color:#f3ede2;padding:22px 28px;font-size:20px;letter-spacing:1px">Siaram Jewelry</td></tr>
<tr><td style="padding:28px">
<h1 style="font-size:22px;font-weight:normal;color:#0a3b2e;margin:0 0 18px">${escapeHtml(title)}</h1>
${bodyHtml}
<p style="margin:28px 0 0;font-size:13px;color:#6b6b5f">Questions? Reply to this email or WhatsApp us on +961 76 052 068.</p>
</td></tr></table></td></tr></table></body></html>`;
}

// attachments: [{ filename, content }] with content as bytes.
export async function sendEmail({ to, subject, html, replyTo, attachments, headers, from }) {
  if (!env('RESEND_API_KEY') || !to) {
    console.warn('Email not sent (RESEND_API_KEY or recipient missing):', subject);
    return false;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env('RESEND_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: from || env('STORE_EMAIL_FROM') || 'Siaram Jewelry <orders@siaramjewelry.com>',
      to: [to],
      subject,
      html,
      reply_to: replyTo || env('ORDER_NOTIFY_EMAIL') || undefined,
      attachments: attachments?.length
        ? attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString('base64') }))
        : undefined,
      headers: headers || undefined,
    }),
  });
  if (!res.ok) {
    console.error('Email failed', subject, res.status, await res.text());
    return false;
  }
  return true;
}

// Made-to-order pieces are paid by Whish before production; the rest in cash on delivery.
// Voucher credit goes to the in-stock pieces first.
// How a website order is paid: made-to-order pieces by Whish (50% deposit, then 50% before delivery or pick-up); in-stock pieces in cash on delivery, or by
// Whish payment link before dispatch when the customer chose to pay online (payment_method 'whish').
export function paymentSplit(order) {
  // After any percentage discount (a first-order code, or one given on a recorded sale), worked out per line.
  const pct = Number(order.discount_percent) || 0;
  const madePrice = (order.items || []).filter((i) => i.made_to_order)
    .reduce((sum, i) => sum + Number(i.unit_price) * i.quantity - Math.round(Number(i.unit_price) * i.quantity * pct) / 100, 0);
  const total = Number(order.total);
  const inStock = Math.max(total - madePrice, 0);
  const online = order.payment_method === 'whish' && (order.channel || 'Website') === 'Website';
  const made = total - inStock;
  // Made-to-order pieces: a 50% deposit before production, and the rest before delivery or pick-up.
  const deposit = Math.round(made * 50) / 100;
  return { cash: online ? 0 : inStock, whish: total - (online ? 0 : inStock), made, online: online ? inStock : 0, deposit, rest: made - deposit };
}

// Metal, size and any different stone or pearl under each piece.
const METALS = { yellow: '18k yellow gold', rose: '18k rose gold', white: '18k white gold' };
function itemOptions(i) {
  const parts = [METALS[i.metal] || METALS.yellow];
  if (i.size) parts.push(i.size);
  if (i.stone) parts.push(`Made with ${i.stone} (we confirm the stone, availability and price with you before production)`);
  parts.push(i.made_to_order ? 'Made to order (usually 7–10 days, up to 2–3 weeks in busy seasons; paid by Whish)' : 'In stock');
  // Earrings are final sale for hygiene reasons.
  if (CATALOGUE[i.sku]?.category === 'Earrings') parts.push('Final sale: earrings cannot be returned or exchanged (hygiene)');
  return `<br><span style="font-size:13px;color:#6b665a">${parts.map(escapeHtml).join(' &middot; ')}</span>`;
}

// For the shop's email: one row per piece, in the order of the blue columns on the finance
// workbook's Sales tab, so each order can be typed (or pasted cell by cell) straight in.
// Made-to-order pieces are paid by Whish; in-stock ones as the customer chose (cash, or Whish). Cash Received Now stays 0 until the money arrives.
export function financeRowsHtml(order, today = new Date()) {
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Beirut', day: '2-digit', month: '2-digit', year: 'numeric' }).format(today);
  const head = ['Invoice #', 'Sale Date', 'Customer', 'Sales Channel', 'SKU', 'Qty', 'Agreed Unit Price', 'Discount Type', 'Discount Value', 'Payment Method',
    'Cash Received Now', 'Gift Voucher Code', 'Paid by Voucher ($)'];
  const cell = 'padding:4px 8px;border:1px solid #d9d2c3;font-size:12px;white-space:nowrap';
  const rows = (order.items || []).map((i, n) => [
    order.reference, date, order.customer_name, 'Website', i.sku || '', i.quantity, Number(i.unit_price).toFixed(2),
    'Percentage', Number(order.discount_percent) ? String(Number(order.discount_percent) / 100) : '0',
    i.made_to_order || order.payment_method === 'whish' ? 'Whish' : 'Cash', '0',
    n === 0 && Number(order.voucher_amount) > 0 ? order.voucher_code : '',
    n === 0 && Number(order.voucher_amount) > 0 ? Number(order.voucher_amount).toFixed(2) : '',
  ]);
  const tr = (cells, tag) => `<tr>${cells.map((c) => `<${tag} style="${cell}">${escapeHtml(String(c))}</${tag}>`).join('')}</tr>`;
  return `<h3 style="font-size:15px;margin:24px 0 6px">For your finance workbook (Sales tab)</h3>
    <p style="font-size:13px;line-height:1.5;margin:0 0 8px">One row per piece, same invoice # on each. Add the customer on the Customers tab first if they are new.
    When the money arrives, type it in Cash Received Now.</p>
    <table style="border-collapse:collapse">${tr(head, 'th')}${rows.map((r) => tr(r, 'td')).join('')}</table>`;
}

const feeKnown = (order) => order.delivery_fee !== null && order.delivery_fee !== undefined;
// Picked up by appointment (free), not delivered.
export const isPickup = (order) => order.fulfilment === 'collection';
// Delivery outside Lebanon: shipping quoted on WhatsApp and paid by Whish with the jewellery; customs paid by the customer.
export const isAbroad = (order) => order.fulfilment === 'international';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];
// The pick-up day and time the customer chose, e.g. 'Tuesday 8 December 2026 at 11:00 am'.
export function pickupWhen(order) {
  if (!order.pickup_date) return '';
  // Written out by hand: locales differ on the comma after the weekday.
  const d = new Date(`${String(order.pickup_date).slice(0, 10)}T12:00:00Z`);
  const day = `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const h = Number(String(order.pickup_time || '').slice(0, 2));
  return order.pickup_time ? `${day} at ${h > 12 ? h - 12 : h}:00 ${h < 12 ? 'am' : 'pm'}` : day;
}

// What the customer hands the driver: the in-stock jewellery still to pay plus the delivery fee.
export function cashOnDelivery(order) {
  const fee = feeKnown(order) ? Number(order.delivery_fee) : 0;
  // A sale or custom order you sent with the courier says itself what the driver collects for the jewellery.
  if (order.courier_collect != null) return Number(order.courier_collect) + fee;
  return paymentSplit(order).cash + fee;
}

// Delivery as its own line, then one total for the driver (and the Whish part, if any).
function payRows(order) {
  const { whish, made, deposit, rest, online } = paymentSplit(order);
  const row = (label, amount) => `<tr><td style="padding:8px 0;font-weight:bold">${label}</td><td align="right" style="padding:8px 0;font-weight:bold">${money(amount)}</td></tr>`;
  const pickup = isPickup(order);
  if (isAbroad(order)) {
    return `<tr><td style="padding:6px 0">Shipping outside Lebanon</td><td align="right" style="padding:6px 0">Quoted on WhatsApp</td></tr>${made
      ? row('50% deposit by Whish before production', deposit) + row('By Whish before shipping, plus shipping', rest + online)
      : whish ? row('To pay by Whish payment link, plus shipping', whish) : ''}`;
  }
  const delivery = pickup ? '<tr><td style="padding:6px 0">Pick-up</td><td align="right" style="padding:6px 0">Free</td></tr>'
    : `<tr><td style="padding:6px 0">Delivery</td><td align="right" style="padding:6px 0">${feeKnown(order)
    ? money(order.delivery_fee) : 'Confirmed before dispatch'}</td></tr>`;
  const cashLabel = pickup ? 'Total to pay in cash at pick-up' : `Total to pay in cash on delivery${feeKnown(order) ? '' : ' (plus delivery)'}`;
  return `${delivery}${!pickup || cashOnDelivery(order) || !whish ? row(cashLabel, cashOnDelivery(order)) : ''}${made ? row('50% deposit by Whish before production', deposit) + row(`By Whish before ${pickup ? 'pick-up' : 'delivery'}`, rest + online)
    : whish ? row('To pay by Whish payment link', whish) : ''}`;
}

// The shop's copy also shows each piece's SKU, to match the finance workbook.
export function orderSummaryHtml(order, { sku = false } = {}) {
  const rows = (order.items || [])
    .map((i) => `<tr><td style="padding:6px 0">${sku && i.sku ? `${escapeHtml(i.sku)} &middot; ` : ''}${escapeHtml(i.name)} &times; ${i.quantity}${itemOptions(i)}</td>
      <td align="right" style="padding:6px 0">${money(i.unit_price * i.quantity)}</td></tr>`)
    .join('');
  const off = Number(order.discount_amount) > 0
    ? `<tr><td style="padding:6px 0">${(order.channel || 'Website') === 'Website' ? 'First order' : 'Discount'} ${Number(order.discount_percent)}% off</td>
       <td align="right" style="padding:6px 0">&minus;${money(order.discount_amount)}</td></tr>` : '';
  const voucher = Number(order.voucher_amount) > 0
    ? `<tr><td style="padding:6px 0">Gift voucher ${escapeHtml(order.voucher_code)}</td>
       <td align="right" style="padding:6px 0">&minus;${money(order.voucher_amount)}</td></tr>` : '';
  const address = [order.street, order.building && `Building ${order.building}`, order.floor && `Floor ${order.floor}`,
    order.city, order.governorate, order.postal_code, order.country].filter(Boolean).map(escapeHtml).join(', ');
  return `<table role="presentation" width="100%" style="font-size:15px;border-top:1px solid #e3dccd;border-bottom:1px solid #e3dccd;margin:8px 0 18px">
${rows}
<tr><td style="padding:6px 0;border-top:1px solid #e3dccd">Subtotal</td><td align="right" style="padding:6px 0;border-top:1px solid #e3dccd">${money(order.subtotal)}</td></tr>
${off}
${voucher}
${payRows(order)}
</table>
${isPickup(order)
    ? `<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Pick-up:</strong> free${pickupWhen(order) ? `, ${escapeHtml(pickupWhen(order))}` : ', by appointment'}${order.is_gift && order.gift_recipient_name ? ` (a gift for ${escapeHtml(order.gift_recipient_name)})` : ''}</p>`
    : `<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Deliver to:</strong> ${escapeHtml(order.is_gift && order.gift_recipient_name ? order.gift_recipient_name : order.customer_name)}, ${address}${order.is_gift && order.gift_recipient_phone ? ` (${escapeHtml(order.gift_recipient_phone)})` : ''}</p>`}
${order.is_gift ? `<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Gift:</strong> no prices in the ${isPickup(order) ? 'package' : 'parcel'}${order.gift_message ? `; message card: &ldquo;${escapeHtml(order.gift_message)}&rdquo;` : ''}</p>` : ''}
<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Phone:</strong> ${escapeHtml(order.phone)} &nbsp; <strong>Email:</strong> ${escapeHtml(order.email)}</p>
${order.preferred_contact ? `<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Preferred contact:</strong> ${escapeHtml(order.preferred_contact)}</p>` : ''}
${order.notes ? `<p style="font-size:15px;line-height:1.6;margin:0"><strong>Notes:</strong> ${escapeHtml(order.notes)}</p>` : ''}`;
}

export function paymentInstructionsHtml(order) {
  const { cash, whish, made, online, deposit, rest } = paymentSplit(order);
  const madeLine = (when) => p(`Your made-to-order pieces (<strong>${money(made)}</strong>) are paid by Whish in two parts: we will
send you a payment link on WhatsApp for the 50% deposit (<strong>${money(deposit)}</strong>), and production starts once it is
paid. The remaining <strong>${money(rest)}</strong> is paid by Whish payment link before ${when}. They are usually ready in 7–10 days (up to 2–3 weeks in busy seasons) and are final sale.`);
  const p = (html) => `<p style="font-size:15px;line-height:1.6">${html}</p>`;
  if (isPickup(order)) {
    return (cash ? p(`You will pay <strong>${money(cash)}</strong> in cash when you pick up your order.`) : '')
      + (!whish && !cash ? p('Your gift voucher covers this order.') : '')
      + (online ? p(`You chose to pay online: we will send you a Whish payment link on WhatsApp for <strong>${money(online)}</strong>
for your in-stock pieces. Your order is ready to pick up once it is paid.`) : '')
      + (made ? madeLine('you pick up your order') + p('You pick up the whole order together when it is ready.') : '')
      + p(`Pick-up is free${pickupWhen(order) ? `, on <strong>${escapeHtml(pickupWhen(order))}</strong>` : ''}. We will message you on WhatsApp to confirm your time and send you the pick-up address.`);
  }
  if (isAbroad(order)) {
    return (!whish ? p('Your gift voucher covers your jewellery.') : '')
      + (online ? p(`We will send you a Whish payment link on WhatsApp for <strong>${money(online)}</strong> for your in-stock
pieces, plus the shipping. We ship your order once it is paid.`) : '')
      + (made ? madeLine('we ship your order') + p('Everything is shipped together when the whole order is ready.') : '')
      + p(`Shipping outside Lebanon: we will confirm the shipping cost and delivery time with you on WhatsApp before you pay, and
add it to your Whish payment link. Customs clearance, import duties and taxes in your country are paid by you. Tracking is
available when your order is shipped.`);
  }
  const fee = feeKnown(order) ? Number(order.delivery_fee) : null;
  const toDriver = cashOnDelivery(order);
  const breakdown = cash && fee ? ` (${money(cash)} for your jewellery and ${money(fee)} for delivery)`
    : !cash && fee ? ' for delivery' : '';
  const cashLine = toDriver > 0
    ? p(`${Number(order.total) <= 0 ? 'Your gift voucher covers your jewellery. ' : ''}You will pay <strong>${money(toDriver)}</strong>
in cash to the driver when your order arrives${breakdown}${fee === null ? ', plus the delivery fee, which we confirm before dispatch' : ''}.
Tracking is available when your order is dispatched.`)
    : p('Your gift voucher covers this order. Tracking is available when your order is dispatched.');
  return (toDriver > 0 || !whish ? cashLine : '')
    + (online ? p(`You chose to pay online: we will send you a Whish payment link on WhatsApp for <strong>${money(online)}</strong> for
your in-stock pieces. We send your order once it is paid.`) : '')
    + (made ? madeLine('we deliver your order') + p('Everything is delivered together when the whole order is ready.') : '');
}

// The shop owner's accounts (signed in and confirmed), who get the Workbook and Record a Sale tabs.
const DEFAULT_OWNERS = 'siaramjewelry@hotmail.com,finance@siaramjewelry.com,customerservice@siaramjewelry.com';

export function isOwner(user) {
  const owners = (env('OWNER_EMAILS') || DEFAULT_OWNERS).split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(user && user.email_confirmed_at && owners.includes(String(user.email).toLowerCase()));
}
