// /functions/v1/record-sale — the Record a Sale tab on the account page. Only the shop owner may use it.
//   POST                 records an in-person, Instagram, WhatsApp or event sale as an order (same S numbers as website
//                        orders): pieces taken from stock come off it, a gift voucher used in payment is charged, and the
//                        sale goes to the workbook with its sales channel. When an email address is given, the
//                        customer is emailed the receipt and the care and warranty card, as after a website order.
//   GET ?receipt=S019    the receipt PDF of any order, for the owner to send on WhatsApp.
//   POST action=custom   records a custom order with its deposit (CO number); the customer is emailed a deposit receipt.
//   POST action=custom_status   In Production, Ready or Cancelled.
//   POST action=deliver  a custom order is delivered and paid in full: it becomes a sale (S number), and the customer is
//                        emailed the receipt and the care and warranty card.
//   POST action=email_receipt   emails the receipt and care card of an earlier sale (S number) again, to the email given
//                        or, without one, to the email saved with the sale.
//   GET ?custom=list     the custom orders still open, and those delivered or cancelled in the last 60 days.
import { CustomerError, configured, emailLayout, escapeHtml, isOwner, json, money, readJson, rpc, sendEmail, userFromRequest } from '../store.mjs';
import { careWarrantyPdf, receiptPdf } from '../documents.mjs';

const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
// A discount typed as "10%", "10 %", "10" or "12.5%": the percentage off the full price. Empty means none.
export function discountPercent(v) {
  const s = text(v, 20).replace(/\s+/g, '');
  if (!s) return 0;
  const m = /^(\d+(?:[.,]\d{1,2})?)%?$/.exec(s);
  const n = m ? Number(m[1].replace(',', '.')) : NaN;
  if (!(n >= 0 && n <= 100)) throw new CustomerError('Please enter the discount as a percentage, like 10%.');
  return n;
}
// The day of the sale, at midday in Beirut, so the receipt shows that date (and the warranty runs from it).
const saleDay = (date) => (/^\d{4}-\d{2}-\d{2}$/.test(date || '') ? new Date(`${date}T10:00:00Z`) : new Date());

async function owner(req) {
  const user = await userFromRequest(req);
  if (!user) return json({ error: 'Please sign in again.' }, 401);
  if (!isOwner(user)) return json({ error: 'Only the shop owner can record sales.' }, 403);
  return null;
}

async function receiptDownload(reference) {
  const order = await rpc('order_receipt', { p_reference: reference });
  if (!order) return json({ error: `No order ${reference}.` }, 404);
  const pdf = await receiptPdf(order, saleDay(order.sale_date));
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="Siaram-receipt-${order.reference}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}

// Emails the receipt and care card; true once sent. A failure here never undoes the recorded sale.
async function emailReceipt(order, date) {
  try {
    const when = saleDay(date);
    const [receipt, care] = await Promise.all([receiptPdf(order, when), careWarrantyPdf(order, when)]);
    return await sendEmail({
      to: order.email,
      subject: `Your Siaram receipt ${order.reference}`,
      html: emailLayout(`Thank you, ${order.customer_name.split(' ')[0]}!`,
        `<p style="font-size:15px;line-height:1.6">Thank you for choosing Siaram Jewelry. Your receipt
          <strong>${escapeHtml(order.reference)}</strong> and your care and warranty card are attached.</p>
         <p style="font-size:15px;line-height:1.6">Keep them safe: the care and warranty card explains how to look after
          your jewellery, and the receipt is needed for any repair under warranty.</p>`),
      attachments: [
        { filename: `Siaram-receipt-${order.reference}.pdf`, content: receipt },
        { filename: `Siaram-care-and-warranty-${order.reference}.pdf`, content: care },
      ],
    });
  } catch (err) {
    console.error('Receipt email failed', order.reference, err);
    return false;
  }
}

const METAL = { yellow: 'yellow gold', rose: 'rose gold', white: 'white gold' };

// The deposit receipt for a custom order. A failure here never undoes the recorded order.
export async function emailDeposit(c) {
  try {
    const rest = Number(c.agreed_price) - Number(c.deposit);
    const row = (label, value, strong) => `<tr><td style="padding:6px 0;color:#555">${label}</td>
      <td style="padding:6px 0;text-align:right">${strong ? `<strong>${value}</strong>` : value}</td></tr>`;
    return await sendEmail({
      to: c.email,
      subject: `Your Siaram custom order ${c.reference}`,
      html: emailLayout(`Thank you, ${escapeHtml(c.customer_name.split(' ')[0])}!`,
        `<p style="font-size:15px;line-height:1.6">We have started on your custom piece. Please keep this email as the
          receipt for your ${Number(c.deposit) > 0 ? 'deposit' : 'order'}.</p>
         <table style="width:100%;border-collapse:collapse;font-size:15px">
           ${row('Order', escapeHtml(c.reference))}
           ${row('Piece', `Custom ${escapeHtml(c.piece_type.toLowerCase())} in 18k ${METAL[c.metal] || 'gold'}: ${escapeHtml(c.description)}`)}
           ${row('Agreed price', money(c.agreed_price))}
           ${Number(c.deposit) > 0 ? row('Deposit paid', money(c.deposit)) : ''}
           ${row('Still to pay on delivery', money(rest), true)}
         </table>
         <p style="font-size:15px;line-height:1.6">We will let you know as soon as your piece is ready. Custom pieces are made
          for you and are final sale. On delivery you will receive your receipt and your care and warranty card.</p>`),
    });
  } catch (err) {
    console.error('Deposit email failed', c.reference, err);
    return false;
  }
}

// Where the courier takes it, for a sale or custom order sent with Wakilni.
const courierFields = (body) => ({
  handover: body.handover === 'courier' ? 'courier' : 'in_person', courier_collects: body.courier_collects === true,
  governorate: text(body.governorate, 40), city: text(body.city, 100), street: text(body.street, 300),
  building: text(body.building, 100), floor: text(body.floor, 20),
});

async function customAction(body) {
  const action = text(body.action, 20);
  if (action === 'email_receipt') {
    const reference = text(body.reference, 20).toUpperCase();
    if (!/^S\d{3,}$/.test(reference)) throw new CustomerError('Please give a sale number like S019.');
    const order = await rpc('order_receipt', { p_reference: reference });
    if (!order) throw new CustomerError(`There is no sale ${reference}.`);
    const to = text(body.email) || order.email || '';
    if (!to) throw new CustomerError('Please enter the email address to send it to.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new CustomerError('Please check the email address.');
    if (!await emailReceipt({ ...order, email: to }, order.sale_date)) {
      return json({ error: 'The email could not be sent right now. Please try again in a few minutes.' }, 502);
    }
    return json({ reference, receipt_emailed: to });
  }
  if (action === 'custom') {
    const order = {
      order_date: /^\d{4}-\d{2}-\d{2}$/.test(text(body.order_date)) ? text(body.order_date) : '',
      channel: text(body.channel, 40), customer_name: text(body.customer_name), phone: text(body.phone, 40),
      email: text(body.email), address: text(body.address, 300), notes: text(body.notes, 1000),
      piece_type: text(body.piece_type, 20), description: text(body.description, 300), metal: text(body.metal, 10),
      agreed_price: body.agreed_price === '' ? null : Number(body.agreed_price),
      deposit: body.deposit === '' || body.deposit == null ? 0 : Number(body.deposit),
      estimated_cost: body.estimated_cost === '' || body.estimated_cost == null ? null : Number(body.estimated_cost),
      payment_method: text(body.payment_method, 20),
      handover: body.handover === 'Courier' ? 'Courier' : 'In person', governorate: text(body.governorate, 40), city: text(body.city, 100),
    };
    if (order.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(order.email)) throw new CustomerError('Please check the email address.');
    if ([order.agreed_price, order.deposit, order.estimated_cost].some((n) => n != null && !Number.isFinite(n))) {
      throw new CustomerError('Please check the amounts.');
    }
    const c = await rpc('record_custom_order', { p: order });
    const emailed = Boolean(c.email) && await emailDeposit(c);
    return json({ ...c, receipt_emailed: emailed ? c.email : null });
  }
  if (action === 'custom_status') {
    return json(await rpc('set_custom_order_status', { p_reference: text(body.reference, 20), p_status: text(body.status, 20) }));
  }
  if (action === 'deliver') {
    const delivery = {
      reference: text(body.reference, 20),
      delivered_on: /^\d{4}-\d{2}-\d{2}$/.test(text(body.delivered_on)) ? text(body.delivered_on) : '',
      final_payment: body.final_payment === '' || body.final_payment == null ? 0 : Number(body.final_payment),
      final_payment_method: text(body.final_payment_method, 20),
      supplier: text(body.supplier, 80),
      supplier_cost: body.supplier_cost === '' || body.supplier_cost == null ? null : Number(body.supplier_cost),
      phone: text(body.phone, 40), ...courierFields(body),
    };
    if (!Number.isFinite(delivery.final_payment) || (delivery.supplier_cost != null && !Number.isFinite(delivery.supplier_cost))) {
      throw new CustomerError('Please check the amounts.');
    }
    const order = await rpc('deliver_custom_order', { p: delivery });
    const emailed = Boolean(order.email) && await emailReceipt(order, delivery.delivered_on);
    return json({ reference: order.reference, custom_reference: order.custom_reference, total: order.total, status: order.status,
      courier_collect: order.courier_collect, delivery_fee: order.delivery_fee, receipt_emailed: emailed ? order.email : null });
  }
  return null;
}

export default async (req) => {
  if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Method not allowed.' }, 405);
  if (!configured()) return json({ error: 'The store is not set up yet.' }, 503);
  try {
    const refused = await owner(req);
    if (refused) return refused;

    if (req.method === 'GET') {
      if (new URL(req.url).searchParams.get('custom') === 'list') return json(await rpc('owner_custom_orders', {}));
      const reference = text(new URL(req.url).searchParams.get('receipt'), 20).toUpperCase();
      if (!/^S\d{3,}$/.test(reference)) return json({ error: 'Please give an order number like S019.' }, 400);
      return await receiptDownload(reference);
    }

    const body = await readJson(req, 20000);
    if (body.action) {
      const done = await customAction(body);
      if (done) return done;
      return json({ error: 'Unknown action.' }, 400);
    }
    const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
    const sale = {
      sale_date: /^\d{4}-\d{2}-\d{2}$/.test(text(body.sale_date)) ? text(body.sale_date) : '',
      channel: text(body.channel, 40),
      customer_name: text(body.customer_name),
      phone: text(body.phone, 40),
      email: text(body.email),
      address: text(body.address, 300),
      notes: text(body.notes, 1000),
      payment_method: text(body.payment_method, 20),
      voucher_code: text(body.voucher_code, 40),
      discount_percent: discountPercent(body.discount),
      ...courierFields(body),
      items: items.map((i) => ({
        slug: text(i.slug, 80), metal: text(i.metal, 10), size: text(i.size, 20), quantity: Number(i.quantity),
        unit_price: i.unit_price === '' || i.unit_price == null ? null : Number(i.unit_price), from_stock: i.from_stock !== false,
      })),
    };
    if (sale.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sale.email)) throw new CustomerError('Please check the email address.');
    if (sale.items.some((i) => i.unit_price != null && !(i.unit_price >= 0))) throw new CustomerError('Please check the prices.');
    const order = await rpc('record_sale', { p: sale });
    const emailed = Boolean(order.email) && body.send_receipt !== false
      && await emailReceipt({ ...order, channel: sale.channel }, sale.sale_date);
    return json({ reference: order.reference, total: order.total, status: order.status, receipt_emailed: emailed ? order.email : null,
      fulfilment: order.fulfilment, courier_collect: order.courier_collect, delivery_fee: order.delivery_fee,
      discount_percent: Number(order.discount_percent) || 0, discount_amount: Number(order.discount_amount) || 0 });
  } catch (err) {
    if (err instanceof CustomerError) return json({ error: err.message }, 400);
    console.error(err);
    return json({ error: req.method === 'GET' ? 'Could not prepare the receipt right now.' : 'Could not record the sale right now.' }, 500);
  }
};
