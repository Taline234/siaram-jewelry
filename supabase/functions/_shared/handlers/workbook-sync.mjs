// POST /functions/v1/workbook-sync — called every 10 minutes by the database (see supabase/cron.sql).
// Keeps the finance workbook in Google Sheets up to date with website orders and sales recorded on the account page:
//   - each new piece sold becomes a row in the Sales tab (columns A to Z; formula columns are never touched),
//   - each new customer becomes a row in the Customers tab (matched by name, like the workbook does),
//   - Cash Received Now is filled in once a website order is delivered,
//   - the rows of a cancelled order are removed,
//   - each custom order recorded on the account page gets a row on the Custom Orders tab (with its deposit, then its
//     status and final payment), a custom SKU on the Products tab (CNK-04, CEA-02...), a Production Batches row once its
//     supplier cost is given at delivery, and on delivery its Sales row with the Custom Order # (column AA).
// Rows are matched by invoice number and SKU, so rows pasted by hand from the download are never added twice,
// and anything you type in the sheet yourself is left as it is. If a copy fails, you get one email per reason.
import { configured, emailLayout, env, escapeHtml, json, rpc, sendEmail } from '../store.mjs';
import { customerRows, salesRows } from '../workbook.mjs';
import { deleteRows, googleToken, readRange, sheetsConfigured, tab, tabIds, writeRanges } from '../google-sheets.mjs';

// Sales columns the website fills (0 = A). The others hold the workbook's formulas or your own entries.
const SALES_BLOCKS = [[0, 4], [6, 9], [11, 12], [24, 26]];
const NUMERIC = new Set([6, 7, 9, 12, 25]);
const CASH = 12; // M, Cash Received Now
const SKU = 4;   // E
const CUSTOMER_BLOCKS = [[0, 1], [3, 4], [6, 6]]; // Name, Phone · Email, Address · How They Found Us

// Column letter: 0 -> A, 25 -> Z, 26 -> AA.
const letter = (c) => (c >= 26 ? letter(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
const number = (v) => {
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
// Text that Sheets would read as a formula is kept as text.
const safeText = (v) => (/^[=+\-@]/.test(String(v ?? '')) ? `'${v}` : String(v ?? ''));

function salesCell(v, c) {
  if (NUMERIC.has(c) && v !== '' && v != null) return Number(v);
  if (c === 1) return v || '';
  return safeText(v);
}

// The row (0-based) whose first cell is the heading, or an error naming the tab.
function headingRow(rows, heading, tabName) {
  const at = rows.slice(0, 30).findIndex((r) => String(r[0] || '').trim().toLowerCase() === heading.toLowerCase());
  if (at < 0) throw new Error(`The ${tabName} tab has no "${heading}" heading in column A.`);
  return at;
}

const blocksFor = (tabName, row, values, blocks, cell = (v) => v) => blocks.map(([from, to]) => ({
  range: `${tab(tabName)}!${letter(from)}${row}:${letter(to)}${row}`,
  values: [values.slice(from, to + 1).map((v, i) => cell(v, from + i))],
}));


// All the writes at once; if Google refuses (other than for access), each range on its own, so everything that can be
// written is, and the email says exactly which cells Google refused. Every write is safe to repeat: rows already
// written are found again on the next run (Sales by invoice and SKU, Customers by name, custom orders by their rows).
async function writeEach(token, writes) {
  try {
    await writeRanges(token, writes);
    return;
  } catch (err) {
    if (/refused access|not found/i.test(String(err.message))) throw err;
    const failed = [];
    let reason = String(err.message);
    for (const w of writes) {
      try {
        await writeRanges(token, [w]);
      } catch (one) {
        failed.push(w.range.replace(/'/g, ''));
        reason = String(one.message);
      }
    }
    if (failed.length) throw new Error(`${reason} (while writing ${failed.slice(0, 6).join(', ')}${failed.length > 6 ? '…' : ''})`);
  }
}

const CUSTOM_PREFIX = { Necklace: 'CNK', Earrings: 'CEA', Ring: 'CRG', Bracelet: 'CBR', Anklet: 'CAK' };
const PAY_LABEL = { cash: 'Cash', whish: 'Whish', card: 'Card', bank: 'Bank Transfer' };
const pad = (n, w) => String(n).padStart(w, '0');
const lastUsed = (rows, head, col) => rows.reduce((last, r, i) => (i > head && String(r[col] ?? '').trim() ? i + 1 : last), head + 1);

// Custom orders: Products (the custom SKU), Custom Orders (one row per order, CO number = its row), Production Batches
// (the piece's cost, once known). Returns what was written, for the database, and the next free CO number.
export async function syncCustomOrders(token, list, writes) {
  const customTab = env('WORKBOOK_CUSTOM_TAB') || 'Custom Orders';
  const productsTab = env('WORKBOOK_PRODUCTS_TAB') || 'Products';
  const batchesTab = env('WORKBOOK_BATCHES_TAB') || 'Production Batches';
  const expensesTab = env('WORKBOOK_EXPENSES_TAB') || 'Expenses';
  let custom;
  let cHead;
  try {
    custom = await readRange(token, `${tab(customTab)}!A1:Q`);
    cHead = headingRow(custom, 'Order Date', customTab);
  } catch (err) {
    // Only reading the next CO number: a workbook without the tab still gets its sales.
    if (!list.length) return { done: [], next: null };
    throw err;
  }
  let cLast = lastUsed(custom, cHead, 1);
  const done = [];
  if (list.length) {
    const products = await readRange(token, `${tab(productsTab)}!A1:B`);
    const pHead = headingRow(products, 'SKU', productsTab);
    let pLast = lastUsed(products, pHead, 0);
    const skus = new Set(products.slice(pHead + 1).map((r) => String(r[0] || '').trim().toUpperCase()).filter(Boolean));
    const batches = await readRange(token, `${tab(batchesTab)}!A1:D`);
    const bHead = headingRow(batches, 'Batch ID (auto)', batchesTab);
    let bLast = lastUsed(batches, bHead, 3);
    // The supplier's bill for a custom piece goes on Expenses too (the workbook checks every batch has its Gold bill).
    // A workbook without the tab still gets everything else.
    let expenses = null;
    let eHead;
    let eLast;
    try {
      expenses = await readRange(token, `${tab(expensesTab)}!A1:H`);
      eHead = headingRow(expenses, 'Date', expensesTab);
      eLast = lastUsed(expenses, eHead, 0);
    } catch (err) {
      console.warn('workbook-sync: no Expenses tab', err);
      expenses = null;
    }

    for (const c of list) {
      const out = { id: c.id, updated_at: c.updated_at, sku: c.sku, workbook_ref: c.workbook_ref, batch_added: false };
      const name = `Custom ${c.piece_type} (${String(c.description).slice(0, 60)})`;
      const prefix = CUSTOM_PREFIX[c.piece_type] || 'COT';
      // Written on an earlier run that then failed part-way: the same product row is found and used again.
      if (!out.sku) {
        const again = products.slice(pHead + 1).find((r) => String(r[1] || '').trim() === name
          && new RegExp(`^${prefix}-\\d+$`).test(String(r[0] || '').trim().toUpperCase()));
        if (again) out.sku = String(again[0]).trim().toUpperCase();
      }
      if (!out.sku) {
        let n = 1;
        for (const k of skus) {
          const m = new RegExp(`^${prefix}-(\\d+)$`).exec(k);
          if (m) n = Math.max(n, Number(m[1]) + 1);
        }
        out.sku = `${prefix}-${pad(n, 2)}`;
        skus.add(out.sku);
        pLast += 1;
        // SKU, Product Name · Collection, Metal · Description, Status, Selling Price (the other columns are formulas).
        const row = [out.sku, name, '', 'Custom Orders', '18K Gold', '', `${name} in 18K Gold`, 'Custom one-off', Number(c.agreed_price)];
        writes.push(...blocksFor(productsTab, pLast, row, [[0, 1], [3, 4], [6, 8]], (v) => (typeof v === 'number' ? v : safeText(v))));
      }
      const delivered = c.status === 'Delivered';
      const paid2 = delivered && Number(c.final_payment) > 0;
      const values = [
        c.order_date, c.customer_name, `${name} - ${out.sku}`, out.sku, c.estimated_cost == null ? '' : Number(c.estimated_cost),
        '', '', '', '', Number(c.agreed_price),
        Number(c.deposit) > 0 ? Number(c.deposit) : '', Number(c.deposit) > 0 ? c.order_date : '',
        paid2 ? Number(c.final_payment) : '', paid2 ? c.delivered_on : '',
        PAY_LABEL[c.payment_method] || 'Cash', c.status, delivered ? c.delivered_on : '',
      ];
      const cell = (v) => (typeof v === 'number' ? v : safeText(v));
      if (!out.workbook_ref) {
        const at = custom.findIndex((r, i) => i > cHead && String(r[1] || '').trim().toLowerCase() === String(c.customer_name).trim().toLowerCase()
          && String(r[2] || '').trim() === `${name} - ${out.sku}`);
        if (at >= 0) out.workbook_ref = `CO${pad(at - cHead, 3)}`;
      }
      if (!out.workbook_ref) {
        cLast += 1;
        out.workbook_ref = `CO${pad(cLast - cHead - 1, 3)}`;
        writes.push(...blocksFor(customTab, cLast, values, [[0, 4], [9, 16]], cell));
      } else {
        // The order's own row (CO005 is the fifth row under the headings), checked by the customer's name.
        const row = Number(out.workbook_ref.slice(2)) + cHead + 1;
        const there = String((custom[row - 1] || [])[1] || '').trim().toLowerCase();
        if (there === String(c.customer_name).trim().toLowerCase()) {
          writes.push(...blocksFor(customTab, row, values, [[12, 16]], cell));
        } else {
          console.warn('workbook-sync: custom order row not found', out.workbook_ref);
        }
      }
      const batchThere = batches.slice(bHead + 1).some((r) => String(r[3] || '').trim().toUpperCase() === out.sku);
      if (delivered && c.supplier_cost != null && !c.batch_added) {
        if (!batchThere) {
          bLast += 1;
          // Date Received, Supplier, SKU · Qty, Gold Weight, Gold $/g, Stone Cost, Supplier Cost / Unit.
          const row = ['', c.delivered_on, c.supplier || '', out.sku, '', 1, 0, 0, 0, Number(c.supplier_cost)];
          writes.push(...blocksFor(batchesTab, bLast, row, [[1, 3], [5, 9]], cell));
        }
        // Its Gold bill, dated and paid on the delivery day (change the dates in the workbook if you paid on another
        // day). Found by its SKU in the description, so it is never added twice.
        const billThere = expenses && expenses.slice(eHead + 1).some((r) => String(r[2] || '').includes(`(${out.sku})`));
        if (expenses && !billThere) {
          eLast += 1;
          const supplier = c.supplier || '';
          const bill = [c.delivered_on, 'Gold', `${supplier ? `${supplier} ` : ''}custom ${String(c.piece_type).toLowerCase()} for ${c.customer_name}, ${out.workbook_ref} (${out.sku})`,
            Number(c.supplier_cost), supplier, 'Cash', c.delivered_on,
            `Added by the website when ${out.workbook_ref} was delivered. Change the dates or method if you paid the supplier differently.`];
          writes.push(...blocksFor(expensesTab, eLast, bill, [[0, 7]], cell));
        }
        out.batch_added = true;
      }
      done.push(out);
    }
  }
  return { done, next: cLast - cHead };
}

export async function syncWorkbook(orders, token) {
  const salesTab = env('WORKBOOK_SALES_TAB') || 'Sales';
  const customersTab = env('WORKBOOK_CUSTOMERS_TAB') || 'Customers';
  const writes = [];
  const result = { added: 0, updated: 0, removed: 0, customers: 0 };

  // ---- Custom orders first, so a delivered one's Sales row has its SKU and Custom Order #.
  const customs = await rpc('workbook_custom_orders', {});
  const { done, next } = await syncCustomOrders(token, customs, writes);
  const byId = new Map(done.map((d) => [d.id, d]));
  for (const o of orders) {
    const d = o.custom_id && byId.get(o.custom_id);
    if (!d) continue;
    o.custom_ref = o.custom_ref || d.workbook_ref;
    o.custom_sku = o.custom_sku || d.sku;
    for (const i of o.items || []) i.sku = i.sku || d.sku;
  }
  if (done.length) result.custom = done.length;

  // ---- Sales
  const sales = await readRange(token, `${tab(salesTab)}!A1:Z`);
  const head = headingRow(sales, 'Invoice #', salesTab);
  const byKey = new Map();     // "S017|NK-07" -> [{ row, cash }]
  const byInvoice = new Map(); // "S017" -> [row]
  let last = head + 1;         // 1-based number of the last row in use
  sales.forEach((r, i) => {
    const invoice = String(r[0] || '').trim();
    if (i <= head || !invoice) return;
    const row = i + 1;
    last = Math.max(last, row);
    const key = `${invoice}|${String(r[SKU] || '').trim()}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ row, cash: r[CASH] });
    if (!byInvoice.has(invoice)) byInvoice.set(invoice, []);
    byInvoice.get(invoice).push(row);
  });

  const remove = [];
  for (const order of orders) {
    if (order.status === 'cancelled') {
      remove.push(...(byInvoice.get(order.reference) || []));
      continue;
    }
    // A custom order waits for its Custom Orders row and SKU (a run that could not write them tries again).
    if (order.custom_id && !(order.custom_ref && order.custom_sku)) continue;
    const used = new Map();
    for (const line of salesRows([order]).slice(1)) {
      const key = `${line[0]}|${line[SKU]}`;
      const n = used.get(key) || 0;
      used.set(key, n + 1);
      const existing = (byKey.get(key) || [])[n];
      if (existing) {
        // Fill in the cash once it has been received, unless an amount is already there.
        if (number(line[CASH]) > 0 && number(existing.cash) === 0) {
          writes.push({ range: `${tab(salesTab)}!M${existing.row}`, values: [[Number(line[CASH])]] });
          result.updated += 1;
        }
        continue;
      }
      last += 1;
      writes.push(...blocksFor(salesTab, last, line, SALES_BLOCKS, salesCell));
      result.added += 1;
    }
  }

  // ---- Customers
  const customers = await readRange(token, `${tab(customersTab)}!A1:G`);
  const nameHead = headingRow(customers, 'Name', customersTab);
  const known = new Set();
  let lastCustomer = nameHead + 1;
  // The name, phone and email of everyone on the Customers tab: they have bought before, so the 10% first-order code
  // (welcome codes) is refused for them. Found by heading, Phone (B) and Email (D) by default.
  const heads = (customers[nameHead] || []).map((h) => String(h || '').trim().toLowerCase());
  const phoneCol = heads.indexOf('phone') >= 0 ? heads.indexOf('phone') : 1;
  const emailCol = heads.indexOf('email') >= 0 ? heads.indexOf('email') : 3;
  const contacts = [];
  customers.forEach((r, i) => {
    const name = String(r[0] || '').trim().toLowerCase();
    if (i <= nameHead) return;
    const phone = String(r[phoneCol] || '').trim();
    const email = String(r[emailCol] || '').trim();
    const fullName = String(r[0] || '').trim();
    if (fullName || phone || email) contacts.push({ name: fullName, phone, email });
    if (!name) return;
    known.add(name);
    lastCustomer = Math.max(lastCustomer, i + 1);
  });
  await rpc('set_past_customers', { p: contacts });
  for (const row of customerRows(orders.filter((o) => o.status !== 'cancelled')).slice(1)) {
    const name = String(row[0] || '').trim().toLowerCase();
    if (!name || known.has(name)) continue;
    known.add(name);
    lastCustomer += 1;
    // A phone number starting with + or 0 stays text, as typed.
    writes.push(...blocksFor(customersTab, lastCustomer, row, CUSTOMER_BLOCKS,
      (v, c) => (c === 1 && v ? `'${v}` : safeText(v))));
    result.customers += 1;
  }

  await writeEach(token, writes);
  await rpc('custom_orders_synced', { p: done, p_next_custom: next });
  if (remove.length) {
    const ids = await tabIds(token);
    await deleteRows(token, ids[salesTab], remove);
    result.removed = new Set(remove).size;
  }
  return result;
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!configured()) return json({ error: 'Not set up.' }, 503);
  const secret = req.headers.get('x-cron-secret') || '';
  if (!secret || !(await rpc('cron_secret_ok', { p_secret: secret }))) return json({ error: 'Not allowed.' }, 403);
  if (!sheetsConfigured()) return json({ skipped: 'Google Sheets secrets not set.' });
  if (!(await rpc('claim_workbook_sync', {}))) return json({ skipped: 'Already running.' });

  try {
    const result = await syncWorkbook(await rpc('workbook_orders', {}), await googleToken());
    await rpc('finish_workbook_sync', { p_error: '' });
    return json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('workbook-sync', err);
    const previous = await rpc('finish_workbook_sync', { p_error: message }).catch(() => message);
    if (previous !== message) {
      await sendEmail({
        to: env('ORDER_NOTIFY_EMAIL'),
        subject: 'The workbook could not be updated',
        html: emailLayout('The workbook could not be updated',
          `<p style="font-size:15px;line-height:1.6">The website could not copy the latest sales into your Google Sheets
           workbook. It tries again every 10 minutes, and nothing is lost in the meantime.</p>
           <p style="font-size:15px;line-height:1.6">The reason Google gave: <strong>${escapeHtml(message)}</strong></p>
           <p style="font-size:15px;line-height:1.6">See "Finance workbook in Google Sheets" in STORE-SETUP.md. You won't get
           this email again for the same reason; if the reason changes, you will.</p>`),
      });
    }
    return json({ error: message }, 500);
  }
};
