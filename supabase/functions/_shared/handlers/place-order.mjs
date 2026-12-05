// POST /functions/v1/place-order — validates and saves an order, then emails the shop and the customer.
import {
  CustomerError, configured, emailLayout, env, escapeHtml, financeRowsHtml, isAbroad, isPickup, json, orderSummaryHtml, pickupWhen, readJson,
  paymentInstructionsHtml, paymentSplit, rpc, sendEmail, userFromRequest,
} from '../store.mjs';
import { careWarrantyPdf, receiptPdf } from '../documents.mjs';

const FIELDS = ['customer_name', 'email', 'phone', 'fulfilment', 'payment_method', 'governorate', 'city', 'street', 'building', 'floor', 'notes', 'voucher_code', 'submission_id',
  'gift_recipient_name', 'gift_recipient_phone', 'gift_message', 'preferred_contact', 'pickup_date', 'pickup_time', 'country', 'postal_code'];

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!configured()) return json({ error: 'Online ordering is not available yet.' }, 503);

  try {
    const body = await readJson(req);
    if (body.website) return json({ error: 'Invalid request.' }, 400); // spam trap field

    const order = { items: [], age_confirmed: body.age_confirmed === true, terms_accepted: body.terms_accepted === true };
    for (const field of FIELDS) order[field] = String(body[field] ?? '').slice(0, 300);
    order.is_gift = body.is_gift === true || body.is_gift === '1' || body.is_gift === 'on';
    // Delivery by courier in Lebanon, free pick-up by appointment ('collection'), or delivery outside Lebanon ('international').
    order.fulfilment = ['collection', 'international'].includes(body.fulfilment) ? body.fulfilment : 'delivery';
    // In-stock pieces: cash (on delivery or at pick-up), or a Whish payment link (pay online) chosen at checkout.
    // Orders abroad are always paid by Whish payment link.
    order.payment_method = body.payment_method === 'whish' || order.fulfilment === 'international' ? 'whish' : 'cash';
    order.items = (Array.isArray(body.items) ? body.items : []).slice(0, 20).map((i) => ({
      slug: String(i?.slug ?? '').slice(0, 80),
      quantity: Number.parseInt(i?.quantity, 10) || 0,
      metal: String(i?.metal ?? 'yellow').slice(0, 20),
      size: String(i?.size ?? '').slice(0, 30),
      // A different stone or pearl chosen on the product page (checked by place_order); always made to order.
      stone: String(i?.stone ?? '').slice(0, 80),
    }));

    // Account holders proved they are 18+ when they signed up.
    const user = await userFromRequest(req);
    if (user) order.age_confirmed = true;

    const saved = await rpc('place_order', { p: order, p_user_id: user ? user.id : null });
    // A repeated submission of the same checkout: the order and its emails already exist.
    if (saved.duplicate) return json({ order: saved });

    const notify = env('ORDER_NOTIFY_EMAIL');
    const pay = paymentSplit(saved);
    // Everything in stock and nothing to pay online first: book the courier straight away.
    const autoShip = saved.fulfilment !== 'collection' && (saved.items || []).length > 0
      && (saved.items || []).every((i) => !i.made_to_order) && !pay.online;
    const pickup = isPickup(saved);
    const abroad = isAbroad(saved);
    const howPaid = [pay.cash && `$${pay.cash.toFixed(2)} cash`, pay.whish && `$${pay.whish.toFixed(2)} Whish`].filter(Boolean).join(' + ')
      || 'gift voucher';
    const ready = abroad ? 'ship it and set the order to <strong>dispatched</strong>, with the tracking number, to email the customer'
      : pickup ? 'set the order to <strong>ready</strong>: the customer is emailed that it is ready to pick up, and you message them on WhatsApp to arrange a time'
      : 'set the order to <strong>ready</strong> to book Wakilni';
    // The receipt and the care and warranty card, from the owner's Canva template. If they cannot be
    // drawn, the emails still go out without them: the order is already saved.
    let receipt = null;
    let care = null;
    try {
      [receipt, care] = await Promise.all([receiptPdf(saved), careWarrantyPdf(saved)]);
    } catch (err) {
      console.error('Order documents failed', saved.reference, err);
    }
    const receiptFile = receipt && { filename: `Siaram-receipt-${saved.reference}.pdf`, content: receipt };
    const careFile = care && { filename: `Siaram-care-and-warranty-${saved.reference}.pdf`, content: care };
    await Promise.all([
      sendEmail({
        to: saved.email,
        subject: `Your Siaram order ${saved.reference}`,
        html: emailLayout(`Thank you, ${saved.customer_name.split(' ')[0]}!`,
          `<p style="font-size:15px;line-height:1.6">We have received your order <strong>${escapeHtml(saved.reference)}</strong>.
            ${abroad
              ? ((saved.items || []).some((i) => i.made_to_order)
                ? 'Pieces made for you take about 3&ndash;4 weeks; we ship the whole order together when it is ready.'
                : 'We will message you on WhatsApp to confirm the shipping cost and delivery time.')
              : pickup
              ? ((saved.items || []).some((i) => i.made_to_order)
                ? 'Pieces made for you take about 3&ndash;4 weeks; you pick up the whole order together when it is ready.'
                : 'We will message you on WhatsApp to confirm your pick-up time.')
              : (saved.items || []).some((i) => i.made_to_order)
                ? 'Pieces made for you arrive in about 3&ndash;4 weeks; anything in stock in 2&ndash;4 business days.'
                : 'It should reach you within 2&ndash;4 business days.'}</p>
           ${paymentInstructionsHtml(saved)}${orderSummaryHtml(saved)}
           <p style="font-size:14px;line-height:1.6">Your receipt and your care and warranty card are attached.</p>`),
        attachments: [receiptFile, careFile].filter(Boolean),
      }),
      sendEmail({
        to: notify,
        replyTo: saved.email,
        subject: `New order ${saved.reference} — ${howPaid} (${saved.customer_name})`,
        html: emailLayout(`New order ${saved.reference}`,
          `${abroad ? `<p style="font-size:15px;line-height:1.6;color:#8a2c1c"><strong>Outside Lebanon (${escapeHtml(saved.country || '')}):</strong>
            not booked with Wakilni. Quote the shipping to the customer on WhatsApp and add it to their Whish payment link; they pay
            customs and import duties.</p>` : ''}${pickup ? `<p style="font-size:15px;line-height:1.6;color:#8a2c1c"><strong>Pick-up:</strong> the customer collects
            this order from you (free, no courier)${pickupWhen(saved) ? ` on <strong>${escapeHtml(pickupWhen(saved))}</strong>` : ''}.
            Confirm the time with them on WhatsApp and send them the pick-up address.</p>` : ''}${saved.is_gift ? `<p style="font-size:15px;line-height:1.6;color:#8a2c1c"><strong>Gift order:</strong> ${pickup
            ? `for ${escapeHtml(saved.gift_recipient_name || '')}` : `deliver to
            ${escapeHtml(saved.gift_recipient_name || '')}${saved.gift_recipient_phone ? ` (${escapeHtml(saved.gift_recipient_phone)})` : ''}`},
            leave every price out of the ${pickup ? 'package' : 'parcel'}${saved.gift_message ? ' and add the message card' : ''}.</p>` : ''}${pay.online ? `<p style="font-size:15px;line-height:1.6;color:#8a2c1c"><strong>Pay online:</strong> send the customer a Whish
            payment link on WhatsApp for $${pay.online.toFixed(2)} (their in-stock pieces${abroad ? ', plus the shipping' : ''}). Once it is paid, ${ready}${pickup || abroad ? '' : '; the driver then collects only the delivery fee'}.</p>` : ''}${pay.made ? `<p style="font-size:15px;line-height:1.6;color:#8a2c1c"><strong>Made to order:</strong> send the customer a Whish
            payment link on WhatsApp for the 50% deposit, $${pay.deposit.toFixed(2)}, and order production once it is paid. When it
            is ready, send a second link for the remaining $${pay.rest.toFixed(2)}${abroad ? ' plus the shipping' : ''}, before ${pickup ? 'pick-up' : abroad ? 'shipping' : 'delivery'}.</p>` : ''}
           <p style="font-size:15px;line-height:1.6">Payment: ${howPaid}${pay.cash ? (pickup ? ' (cash at pick-up)' : ' (cash on delivery)') : ''}.
            ${autoShip ? 'Everything is in stock, so it is being booked with Wakilni now: you will get the label in a minute. Pack it for pickup.'
              : pay.made ? `Status: received. When the made-to-order pieces are finished and packed, ${ready}.`
              : pay.online ? `Status: received. Once the Whish payment arrives, ${ready}.`
              : `Status: received. When it is packed, ${ready}.`}
            ${user ? '(Placed from a customer account.)' : '(Guest order.)'}</p>
           ${orderSummaryHtml(saved, { sku: true })}${financeRowsHtml(saved)}`),
        attachments: [receiptFile].filter(Boolean),
      }),
    ]);

    // Everything in stock: book the courier now (the database then calls courier-book). Done after the emails, so
    // the customer gets the order confirmation before the "on its way" email with the tracking link.
    if (autoShip) {
      try {
        await rpc('auto_ready_order', { p_reference: saved.reference });
      } catch (err) {
        console.error('Automatic courier booking failed', saved.reference, err);
      }
    }

    return json({ order: saved });
  } catch (err) {
    if (err instanceof CustomerError) return json({ error: err.message }, 400);
    console.error(err);
    return json({ error: 'Sorry, something went wrong placing your order. Please try again or contact us.' }, 500);
  }
};
