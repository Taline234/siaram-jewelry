// Checkout page: guest, sign-in or new-account checkout, delivery within Lebanon or free pick-up by appointment, gift vouchers,
// cash (on delivery or at pick-up) or a Whish payment link.
import {
  apiUrl, availabilityHtml, escapeHtml, getCart, getClient, getSession, inStock, lineKey, loadProducts, loadStock, money,
  optionsLabel, purchasable, setCart, stockSplit, storeEnabled,
} from './store.js';

const root = document.getElementById('store-root');
const state = { voucher: null, welcome: null, areas: [], products: {}, session: null, addresses: [], stock: new Set() };

// Delivery outside Lebanon is built but switched off until the owner is ready to ship abroad: set to true to offer it.
const INTERNATIONAL = false;

// Countries for delivery outside Lebanon, from the phone country picker (js/phone.js).
const COUNTRIES = [...new Set((window.siaramCountries || []).map((c) => c[1]).filter((n) => n !== 'Lebanon'))];

const field = (name, label, attrs = '') => `<label class="field"><span>${label}</span>
  <input name="${name}" ${attrs} /></label>`;

// Pick-up (fulfilment 'collection') is free and needs no address. Delivery outside Lebanon ('international') is quoted
// on WhatsApp and paid by Whish payment link with the jewellery; customs and import duties are paid by the customer.
const collecting = () => root.querySelector('[name=fulfilment]:checked')?.value === 'collection';
const abroad = () => root.querySelector('[name=fulfilment]:checked')?.value === 'international';

// Pick-up dates: business days (Monday to Friday) from tomorrow, or from 4 weeks ahead when a piece is made to order
// (place_order checks the same), and pick-up times (10 am to 12 pm and 2 pm to 4 pm, Lebanon time).
const PICKUP_TIMES = ['10:00', '11:00', '12:00', '14:00', '15:00', '16:00'];
const timeLabel = (t) => { const h = Number(t.slice(0, 2)); return `${h > 12 ? h - 12 : h}:00 ${h < 12 ? 'am' : 'pm'}`; };
// '2026-12-08' + '11:00' -> 'Tuesday 8 December at 11:00 am'
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayLabel = (d) => `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const pickupLabel = (o) => `${dayLabel(new Date(`${o.pickup_date}T12:00:00`))}${o.pickup_time ? ` at ${timeLabel(o.pickup_time)}` : ''}`;
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function pickupDates(madeToOrder) {
  const day = new Date();
  day.setHours(12, 0, 0, 0);
  day.setDate(day.getDate() + (madeToOrder ? 10 : 1));
  const dates = [];
  while (dates.length < 30) {
    if (day.getDay() !== 0 && day.getDay() !== 6) {
      dates.push([isoDate(day), dayLabel(day)]);
    }
    day.setDate(day.getDate() + 1);
  }
  return dates;
}

function totals() {
  const cart = getCart();
  const subtotal = cart.reduce((sum, i) => sum + (state.products[i.slug]?.price || 0) * i.quantity, 0);
  const collect = collecting();
  const intl = abroad();
  const gov = root.querySelector('[name=governorate]')?.value;
  const area = collect ? { delivery_fee: 0 } : intl ? { delivery_fee: null } : state.areas.find((a) => a.governorate === gov);
  const fee = area ? area.delivery_fee : null;
  // A first-order code takes 10% off each piece (worked out per line, as the order is saved); delivery is not included.
  const tenth = (amount) => (state.welcome ? Math.round(amount * 10) / 100 : 0);
  const lines = cart.map((i) => {
    const price = state.products[i.slug]?.price || 0;
    const { ready, made } = stockSplit(state.stock, i);
    return { ready: price * ready - tenth(price * ready), made: price * made - tenth(price * made) };
  });
  const jewellery = lines.reduce((sum, l) => sum + l.ready + l.made, 0);
  const off = subtotal - jewellery;
  // Delivery is paid to the courier in cash, so neither the jewellery total nor a voucher covers it.
  const discount = state.voucher ? Math.min(state.voucher.balance, jewellery) : 0;
  const made = lines.reduce((sum, l) => sum + l.made, 0);
  // Orders abroad are always paid by Whish payment link.
  const online = intl || root.querySelector('[name=payment_method]:checked')?.value === 'whish';
  return { cart, subtotal, off, fee, discount, collect, intl, total: jewellery - discount, areaChosen: Boolean(area),
           ...split(jewellery - discount, made, online) };
}

// Made-to-order pieces are paid by Whish before production. In-stock pieces are paid in cash (on delivery or at pick-up), or,
// when the customer chooses to pay online, by Whish payment link before dispatch or pick-up. Voucher credit goes to the in-stock pieces first.
// Made-to-order pieces: a 50% deposit before production, and the rest before delivery or pick-up.
function split(total, madeToOrder, online) {
  const inStock = Math.max(total - madeToOrder, 0);
  const made = total - inStock;
  const deposit = Math.round(made * 50) / 100;
  return { inStock, cash: online ? 0 : inStock, online: online ? inStock : 0, made, deposit, rest: made - deposit,
           whish: total - (online ? 0 : inStock) };
}

// How this basket is paid: in-stock pieces in cash (on delivery or at pick-up), made-to-order pieces 50% deposit + 50% by Whish payment
// link before production, delivery always in cash to the driver, and voucher credit off the jewellery (in-stock first).
function renderPayment(t, feeKnown, toDriver) {
  const box = root.querySelector('.pay-details');
  if (!box) return;
  // The choice is only about the in-stock pieces: it goes when there are none left to pay (all made to order, or a voucher).
  const choice = root.querySelector('.pay-choice');
  if (choice) choice.hidden = !t.inStock || t.intl;
  const fee = !t.areaChosen ? 'the delivery fee' : feeKnown ? `${money(t.fee)} delivery` : 'the delivery fee (confirmed before dispatch)';
  const parts = [];
  if (t.online) {
    parts.push(`<p class="pay-option"><span><strong>Whish payment link, before ${t.collect ? 'pick-up' : 'dispatch'}: ${money(t.online)}${t.intl ? ' plus shipping' : ''}</strong><br /><span>For your
      in-stock pieces${t.intl ? ' and the shipping, which we confirm with you first' : ''}. We send you the Whish link on WhatsApp after you order.
      ${t.collect ? 'Your order is ready to pick up once it is paid.' : 'We send your order once it is paid.'}</span></span></p>`);
  }
  if (t.made) {
    parts.push(`<p class="pay-option"><span><strong>50% deposit by Whish, before production: ${money(t.deposit)}</strong><br /><span>For the
      pieces made to order (rose or white gold, or out of stock). We send you the Whish payment link on WhatsApp after you
      order and start making them once it is paid. The remaining 50% (${money(t.rest)}) is paid by Whish payment link before
      ${t.collect ? 'you pick up your order' : 'we deliver your order'}. Made-to-order pieces cannot be cancelled once the
      deposit is paid and are final sale.</span></span></p>`);
  }
  const jewelleryCash = t.cash ? `${money(t.cash)} for your in-stock jewellery and ` : '';
  if (t.intl) {
    parts.push(`<p class="pay-option"><span><strong>Shipping outside Lebanon: quoted on WhatsApp</strong><br /><span>We confirm the
      shipping cost and delivery time with you on WhatsApp before you pay, and add the shipping to your Whish payment link.
      Customs clearance, import duties and taxes in your country are paid by you.</span></span></p>`);
  } else if (t.collect) {
    if (t.cash) {
      parts.push(`<p class="pay-option"><span><strong>Cash at pick-up: ${money(t.cash)}</strong><br /><span>Paid when you pick up
        your in-stock jewellery. Pick-up is free.${t.whish ? ' Pieces paid by Whish are not paid again.' : ''}</span></span></p>`);
    }
  } else {
    parts.push(`<p class="pay-option"><span><strong>Cash to the driver: ${feeKnown ? money(toDriver) : `${money(toDriver)} plus delivery`}</strong><br /><span>Paid
      to the driver when your order arrives: ${jewelleryCash}${fee}.${t.whish
        ? ' Pieces paid by Whish are not paid again.' : ''}</span></span></p>`);
  }
  if (t.made && t.inStock) {
    parts.push(`<p class="field-note">${t.collect ? 'You pick up your whole order together' : 'Your order is delivered together'}, once the made-to-order pieces are ready.</p>`);
  }
  if (t.discount) parts.push(`<p class="field-note">Your gift voucher takes ${money(t.discount)} off your jewellery (in-stock pieces first). It does not cover delivery.</p>`);
  box.innerHTML = parts.join('');
}

function renderSummary() {
  const t = totals();
  const lines = t.cart.map((i) => {
    const p = state.products[i.slug];
    return `<div class="summary-row"><span>${escapeHtml(p.name)} &times; ${i.quantity}
      <small class="summary-options">${optionsLabel(i)}</small>${availabilityHtml(state.stock, i)}</span><span>${money(p.price * i.quantity)}</span></div>`;
  }).join('');
  const feeKnown = t.areaChosen && t.fee !== null;
  const delivery = t.collect ? 'Free' : t.intl ? 'Quoted on WhatsApp' : !t.areaChosen ? 'Choose your area' : t.fee === null ? 'Confirmed before dispatch' : money(t.fee);
  const toDriver = t.cash + (feeKnown ? Number(t.fee) : 0);
  const cashLabel = t.collect ? 'Total to pay in cash at pick-up' : `Total to pay in cash on delivery${feeKnown ? '' : ' (plus delivery)'}`;
  const note = t.intl ? 'Plus shipping, which we confirm with you on WhatsApp before you pay.'
    : t.collect ? (t.cash ? 'You pay in cash when you pick up your order.' : '')
    : `You pay the driver in cash when your order arrives${feeKnown ? ', delivery included' : ''}.`;
  root.querySelector('.summary-lines').innerHTML = `${lines}
    <div class="summary-row summary-sub"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
    ${t.off ? `<div class="summary-row"><span>First order 10% off</span><span>&minus;${money(t.off)}</span></div>` : ''}
    ${t.discount ? `<div class="summary-row"><span>Gift voucher</span><span>&minus;${money(t.discount)}</span></div>` : ''}
    <div class="summary-row"><span>${t.collect ? 'Pick-up' : t.intl ? 'Shipping' : 'Delivery'}</span><span>${delivery}</span></div>
    ${toDriver || !t.whish ? `<div class="summary-row summary-total"><span>${cashLabel}</span><span>${money(toDriver)}</span></div>` : ''}
    ${t.made ? `<div class="summary-row summary-total"><span>50% deposit by Whish before production</span><span>${money(t.deposit)}</span></div>
      <div class="summary-row summary-total"><span>By Whish before ${t.collect ? 'pick-up' : 'delivery'}</span><span>${money(t.rest + t.online)}</span></div>`
      : t.whish ? `<div class="summary-row summary-total"><span>To pay by Whish payment link</span><span>${money(t.whish)}</span></div>` : ''}
    ${note ? `<p class="summary-note">${note}</p>` : ''}`;
  renderPayment(t, feeKnown, toDriver);
}

// Delivery or pick-up: pick-up hides (and stops requiring) the address, and changes the wording that depends on it.
function syncFulfilment() {
  const collect = collecting();
  const address = root.querySelector('.delivery-fieldset');
  address.hidden = collect;
  address.disabled = collect;
  root.querySelectorAll('.only-delivery').forEach((el) => { el.hidden = collect; });
  root.querySelectorAll('.only-collect').forEach((el) => { el.hidden = !collect; });
  // Abroad: a country and postcode instead of a governorate, and no cash.
  const intl = abroad();
  root.querySelectorAll('.only-local').forEach((el) => { el.hidden = intl; el.querySelectorAll('select, input').forEach((f) => { f.disabled = intl; }); });
  root.querySelectorAll('.only-intl').forEach((el) => { el.hidden = !intl; el.querySelectorAll('select, input').forEach((f) => { f.disabled = !intl; }); });
  root.querySelector('.pickup-fields').disabled = !collect;
  renderSummary();
}

function fillAddress(a) {
  const form = root.querySelector('form');
  for (const name of ['governorate', 'city', 'street', 'building', 'floor', 'notes']) {
    form.elements[name].value = a ? a[name] || '' : '';
  }
  if (a && !form.elements.phone.value) form.elements.phone.value = a.phone || '';
  renderSummary();
}

function renderForm(profile) {
  const signedIn = Boolean(state.session);
  const open = state.areas.filter((a) => a.accepts_orders);
  const closed = state.areas.filter((a) => !a.accepts_orders).map((a) => a.governorate);
  const preferred = state.addresses.find((a) => a.is_default) || state.addresses[0];
  const made = getCart().some((i) => !inStock(state.stock, i));

  root.innerHTML = `<form class="checkout-layout" novalidate>
    <div class="checkout-main">
      ${signedIn ? '' : `<div class="checkout-mode" role="group" aria-label="How to check out">
        <div class="checkout-mode-option is-current">
          <strong>Continue as a guest</strong>
          <span>No account needed. Fill in your details below; you get an order reference and a confirmation email.</span>
        </div>
        <div class="checkout-mode-option">
          <strong>Have an account?</strong>
          <span><a href="account.html?next=checkout.html">Sign in</a> or <a href="account.html?next=checkout.html#create">create an account</a>
            to save your addresses and see your orders. This is optional.</span>
        </div>
      </div>`}

      <fieldset><legend>Contact</legend>
        <div class="form-grid">
          ${field('customer_name', 'Full name', 'required autocomplete="name"')}
          ${field('phone', 'Phone', 'required type="tel" autocomplete="tel" placeholder="70 123 456"')}
          ${field('email', 'Email', `required type="email" autocomplete="email"${signedIn ? ' readonly' : ''}`)}
        </div>
        <fieldset class="contact-pref">
          <legend>How would you like us to contact you?</legend>
          <div class="choice-pills">
            <label class="choice-pill"><input type="radio" name="preferred_contact" value="Call" required /><span>Call</span></label>
            <label class="choice-pill"><input type="radio" name="preferred_contact" value="Text message" required /><span>Text message</span></label>
            <label class="choice-pill"><input type="radio" name="preferred_contact" value="WhatsApp" required /><span>WhatsApp</span></label>
            <label class="choice-pill"><input type="radio" name="preferred_contact" value="Email" required /><span>Email</span></label>
          </div>
        </fieldset>
      </fieldset>

      <fieldset><legend>Delivery or pick-up</legend>
        <div class="fulfilment-options fulfilment-choice" role="radiogroup" aria-label="Delivery or pick-up">
          <label class="pay-option"><input type="radio" name="fulfilment" value="delivery" checked />
            <span><strong>Delivery by courier</strong><br /><span>Within Lebanon, by Wakilni. The delivery fee is paid to the
              driver in cash.</span></span></label>
          <label class="pay-option"><input type="radio" name="fulfilment" value="collection" />
            <span><strong>Pick up (free)</strong><br /><span>Collect your order from us on the day and at the time you choose. We
              message you on WhatsApp to confirm your time and send you the pick-up address.</span></span></label>
          ${INTERNATIONAL ? `<label class="pay-option"><input type="radio" name="fulfilment" value="international" />
            <span><strong>Delivery outside Lebanon</strong><br /><span>We confirm the shipping cost with you on WhatsApp before you
              pay; paid by Whish payment link. Customs and import duties are paid by you.</span></span></label>` : ''}
        </div>
        <fieldset class="pickup-fields contact-pref only-collect" hidden disabled>
          <legend>When would you like to pick it up?</legend>
          <div class="form-grid">
            <label class="field"><span>Date</span><select name="pickup_date" required>
              <option value="">Choose&hellip;</option>
              ${pickupDates(made).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
            <label class="field"><span>Time</span><select name="pickup_time" required>
              <option value="">Choose&hellip;</option>
              ${PICKUP_TIMES.map((t) => `<option value="${t}">${timeLabel(t)}</option>`).join('')}</select></label>
          </div>
          <p class="field-note">Monday to Friday, 10 am to 12 pm and 2 pm to 4 pm.${made ? ' Pieces made to order usually take 7&ndash;10 days, so the first dates are 10 days away. In busy seasons (Christmas and before summer) they can take up to 2&ndash;3 weeks: we will message you if your date needs to move.' : ''}
            We confirm your time on WhatsApp; if it doesn't suit us, we suggest another.</p>
        </fieldset>
      </fieldset>

      <fieldset class="delivery-fieldset"><legend>Delivery address</legend>
        <p class="field-note only-intl" hidden>We ship your order abroad once it is paid. We confirm the shipping cost and delivery
          time with you on WhatsApp before you pay. Customs clearance, import duties and taxes in your country are paid by you.</p>
        <p class="field-note only-local">We deliver within Lebanon${closed.length ? `, except ${closed.map(escapeHtml).join(', ')}` : ''}, by Wakilni.
          In-stock pieces arrive in 2&ndash;3 business days in Beirut and nearby (Jnah to Dbayeh, up to Baabda) and
          3&ndash;4 business days elsewhere; pieces made to order usually in 7&ndash;10 days, up to 2&ndash;3 weeks in busy seasons.
          The delivery fee is paid to the courier in cash. Your address also appears on your receipt.</p>
        <div class="address-fields">
        ${state.addresses.length ? `<label class="field"><span>Saved addresses</span>
          <select name="saved_address">${state.addresses.map((a) =>
            `<option value="${a.id}"${a === preferred ? ' selected' : ''}>${escapeHtml(a.label || a.street)}, ${escapeHtml(a.city)}${a.is_default ? ' (preferred)' : ''}</option>`).join('')}
            <option value="">Use a new address</option></select></label>` : ''}
        <div class="form-grid">
          <label class="field only-local"><span>Governorate</span><select name="governorate" required>
            <option value="">Choose&hellip;</option>
            ${open.map((a) => `<option>${escapeHtml(a.governorate)}</option>`).join('')}</select></label>
          <label class="field only-intl" hidden><span>Country</span><select name="country" required disabled>
            <option value="">Choose&hellip;</option>
            ${COUNTRIES.map((c) => `<option>${escapeHtml(c)}</option>`).join('')}</select></label>
          ${field('city', 'Town / area', 'required autocomplete="address-level2"')}
          ${field('street', 'Street', 'required autocomplete="address-line1"')}
          ${field('building', 'Building', 'autocomplete="address-line2"')}
          ${field('floor', 'Floor / apartment')}
          <div class="only-intl" hidden>${field('postal_code', 'Postcode', 'autocomplete="postal-code" maxlength="20" disabled')}</div>
        </div>
        <label class="field"><span>Directions or notes (optional)</span><textarea name="notes" rows="2"></textarea></label>
        ${signedIn ? '<label class="check"><input type="checkbox" name="save_address" /> <span>Save this address to my account</span></label>' : ''}
        </div>
      </fieldset>

      <fieldset class="gift-fieldset"><legend>Sending a gift?</legend>
        <label class="check"><input type="checkbox" name="is_gift" value="1" /> <span><span class="only-delivery">This is a gift: deliver it to someone else and leave the prices out of the parcel</span><span class="only-collect" hidden>This is a gift: leave the prices out of the package</span></span></label>
        <div class="gift-fields" hidden>
          <p class="field-note"><span class="only-delivery">Enter their address above. </span>Your receipt is emailed to you, not put in the <span class="only-delivery">parcel</span><span class="only-collect" hidden>package</span>.</p>
          <div class="form-grid">
            ${field('gift_recipient_name', "Recipient's name", 'maxlength="200" autocomplete="off"')}
            <div class="only-delivery">${field('gift_recipient_phone', "Recipient's phone, for the courier (optional)", 'type="tel" maxlength="40" autocomplete="off"')}</div>
          </div>
          <label class="field"><span>Gift message (optional, written on a Siaram card)</span><textarea name="gift_message" rows="3" maxlength="300"></textarea></label>
        </div>
      </fieldset>

      <fieldset><legend>Gift voucher</legend>
        <div class="voucher-row">
          <input name="voucher_code" placeholder="GV0000-XXXXXX" aria-label="Gift voucher code" autocomplete="off" />
          <button type="button" class="btn btn-outline voucher-apply">Apply</button>
        </div>
        <p class="voucher-msg field-note" aria-live="polite"></p>
      </fieldset>

      <fieldset><legend>First order code</legend>
        <p class="field-note">10% off the jewelry in your first order, with the code from your welcome email. Not for delivery,
          and not if you have bought from Siaram before.</p>
        <div class="voucher-row">
          <input name="welcome_code" placeholder="WELCOME10-XXXXXX" aria-label="First order code" autocomplete="off" />
          <button type="button" class="btn btn-outline welcome-apply">Apply</button>
        </div>
        <p class="welcome-msg field-note" aria-live="polite"></p>
      </fieldset>

      <fieldset><legend>Payment</legend>
        <div class="pay-choice fulfilment-options" role="radiogroup" aria-label="How would you like to pay for your in-stock pieces?">
          <label class="pay-option"><input type="radio" name="payment_method" value="cash" checked />
            <span><strong class="only-delivery">Cash on delivery</strong><strong class="only-collect" hidden>Cash at pick-up</strong><br /><span
              class="only-delivery">Pay the driver in cash when your order arrives.</span><span class="only-collect" hidden>Pay in
              cash when you pick up your order.</span></span></label>
          <label class="pay-option"><input type="radio" name="payment_method" value="whish" />
            <span><strong>Pay online by Whish payment link</strong><br /><span>We send you a Whish payment link on WhatsApp.
              <span class="only-delivery">We send your order once it is
              paid. The delivery fee is still paid in cash to the driver.</span><span class="only-collect" hidden>Your order is
              ready to pick up once it is paid.</span></span></span></label>
        </div>
        <div class="pay-details" aria-live="polite"></div>
        <p class="field-note">Online payments are made by Whish payment link only. You get an order received email now.<span class="only-delivery"> Tracking is available when your order is dispatched.</span></p>
      </fieldset>

      <fieldset class="checkout-confirm">
        ${signedIn ? '' : '<label class="check"><input type="checkbox" name="age_confirmed" required /> <span>I confirm I am 18 or older.</span></label>'}
        <div class="terms-summary">
          <p class="terms-summary-title">Delivery and returns</p>
          <ul>
            <li>If we deliver your order, you pay the delivery fee. Pick-up is free.${INTERNATIONAL ? ' For international orders, you also pay customs clearance, import duties, taxes and any related fees.' : ''}</li>
            <li>We do not accept returns, exchanges or refunds for a change of mind, so please check sizes and details before you order.</li>
            <li>If a piece arrives damaged, defective or incorrect, tell us, preferably within 48 hours: we exchange it or refund it, as you prefer, and we pay the delivery both ways.</li>
          </ul>
          <p>Full details and how to return a piece: <a href="shipping.html" target="_blank">Shipping</a> and
            <a href="returns.html" target="_blank">Returns</a>.</p>
        </div>
        <label class="check"><input type="checkbox" name="accept_terms" required /> <span>I agree to the delivery and
          returns terms above, the <a href="terms.html" target="_blank">Terms &amp; Conditions</a> and the
          <a href="privacy.html" target="_blank">Privacy Policy</a>.</span></label>
        <input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
      </fieldset>
    </div>

    <aside class="summary-box">
      <h2>Your Order</h2>
      <div class="summary-lines"></div>
      <p class="form-error checkout-error" role="alert"></p>
      <button type="submit" class="btn btn-primary btn-block">Place Order</button>
      <a href="cart.html" class="link-btn summary-continue">Back to cart</a>
    </aside>
  </form>`;

  const form = root.querySelector('form');
  if (profile) {
    form.elements.customer_name.value = `${profile.first_name} ${profile.last_name}`.trim();
    form.elements.phone.value = profile.phone || '';
    if (profile.preferred_contact) form.elements.preferred_contact.value = profile.preferred_contact;
  }
  if (state.session) form.elements.email.value = state.session.user.email;
  if (preferred) fillAddress(preferred);

  form.elements.saved_address?.addEventListener('change', (e) =>
    fillAddress(state.addresses.find((a) => a.id === e.target.value)));
  form.elements.governorate.addEventListener('change', renderSummary);
  form.elements.country.addEventListener('change', renderSummary);
  form.querySelectorAll('[name=fulfilment]').forEach((r) => r.addEventListener('change', syncFulfilment));
  form.querySelectorAll('[name=payment_method]').forEach((r) => r.addEventListener('change', renderSummary));
  form.elements.is_gift.addEventListener('change', (e) => {
    const box = form.querySelector('.gift-fields');
    box.hidden = !e.target.checked;
    form.elements.gift_recipient_name.required = e.target.checked;
    if (e.target.checked) form.elements.gift_recipient_name.focus();
  });
  form.querySelector('.voucher-apply').addEventListener('click', applyVoucher);
  form.querySelector('.welcome-apply').addEventListener('click', applyWelcome);
  form.addEventListener('submit', submit);
  syncFulfilment();
}

async function applyVoucher() {
  const form = root.querySelector('form');
  const msg = root.querySelector('.voucher-msg');
  const code = form.elements.voucher_code.value.trim();
  state.voucher = null;
  if (!code) {
    msg.textContent = '';
    return renderSummary();
  }
  msg.textContent = 'Checking…';
  try {
    const res = await fetch(apiUrl('check-voucher'), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim() }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    state.voucher = body;
    msg.textContent = `Voucher applied: ${money(body.balance)} available, valid until ${new Date(body.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
  } catch (err) {
    msg.textContent = err.message || 'Could not check this voucher.';
  }
  renderSummary();
}

// The first-order code is checked with the name, phone and email typed so far; the order checks them again when it is placed.
async function applyWelcome() {
  const form = root.querySelector('form');
  const msg = root.querySelector('.welcome-msg');
  const code = form.elements.welcome_code.value.trim();
  state.welcome = null;
  if (!code) {
    msg.textContent = '';
    return renderSummary();
  }
  msg.textContent = 'Checking…';
  try {
    const res = await fetch(apiUrl('check-voucher'), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'welcome', code, name: form.elements.customer_name.value.trim(),
        email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim() }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    state.welcome = body;
    msg.textContent = 'Code applied: 10% off the jewelry in your first order.';
  } catch (err) {
    msg.textContent = err.message || 'Could not check this code.';
  }
  renderSummary();
}

function showConfirmation(order) {
  const pct = Number(order.discount_percent) || 0;
  const made = (order.items || []).filter((i) => i.made_to_order)
    .reduce((sum, i) => sum + Number(i.unit_price) * i.quantity - Math.round(Number(i.unit_price) * i.quantity * pct) / 100, 0);
  const pay = split(Number(order.total), made, order.payment_method === 'whish');
  const collect = order.fulfilment === 'collection';
  const intl = order.fulfilment === 'international';
  const toPay = Number(order.total) <= 0
    ? '<p>Your gift voucher covers this order, so there is nothing more to pay for your jewellery.</p>'
    : `${pay.cash && collect ? `<p>You'll pay <strong>${money(pay.cash)}</strong> in cash when you pick up your order.</p>` : ''}
       ${pay.cash && !collect ? `<p>You'll pay <strong>${money(pay.cash + (order.delivery_fee == null ? 0 : Number(order.delivery_fee)))}</strong>
         in cash to the driver when your order arrives${order.delivery_fee == null ? '' : `, including ${money(order.delivery_fee)} delivery`}.</p>` : ''}
       ${pay.online ? `<p>We'll send you a Whish payment link on WhatsApp for your in-stock pieces (<strong>${money(pay.online)}</strong>).
         ${collect ? 'Your order is ready to pick up once it is paid.' : 'We send your order once it is paid.'}</p>` : ''}
       ${pay.made ? `<p>Your made-to-order pieces (<strong>${money(pay.made)}</strong>) are paid by Whish in two parts: we'll send
         you a payment link on WhatsApp for the 50% deposit (<strong>${money(pay.deposit)}</strong>), and production starts once
         it is paid. The remaining <strong>${money(pay.rest)}</strong> is paid by Whish payment link before ${collect ? 'you pick up your order' : 'we deliver your order'}.
         They are usually ready in 7&ndash;10 days (up to 2&ndash;3 weeks in busy seasons) and are final sale.</p>` : ''}`;
  const handover = intl
    ? `<p>We'll confirm the shipping cost and delivery time with you on WhatsApp and add the shipping to your Whish payment link.
        Customs clearance, import duties and taxes in your country are paid by you.</p>`
    : collect
    ? `<p>Pick-up is free${order.pickup_date ? `, on <strong>${escapeHtml(pickupLabel(order))}</strong>` : ''}. We'll message you on WhatsApp to confirm your time and send you the pick-up address.</p>`
    : `<p>${order.delivery_fee === null || order.delivery_fee === undefined
        ? 'We\'ll confirm the delivery fee before dispatch; it is paid to the driver in cash.'
        : pay.cash ? '' : `You pay only the ${money(order.delivery_fee)} delivery fee in cash to the driver.`}</p>`;
  root.innerHTML = `<div class="order-done">
    <span class="eyebrow">Order received</span>
    <h2>Thank you, ${escapeHtml(order.customer_name.split(' ')[0])}!</h2>
    <p class="order-ref">Your order reference is <strong>${escapeHtml(order.reference)}</strong></p>
    ${toPay}
    ${handover}
    <p>We have received your order.${collect ? '' : ' Tracking is available when your order is dispatched.'}</p>
    <p>A confirmation has been sent to ${escapeHtml(order.email)}.</p>
    <a href="shop.html" class="btn btn-outline">Continue Shopping</a>
  </div>`;
  window.scrollTo({ top: 0 });
}

async function submit(e) {
  e.preventDefault();
  const form = e.target;
  const error = root.querySelector('.checkout-error');
  error.textContent = '';
  if (!form.checkValidity()) {
    const bad = form.querySelector('input:invalid, select:invalid, textarea:invalid');
    error.textContent = bad.name === 'preferred_contact' ? 'Please choose how you would like us to contact you.'
      : bad.type === 'checkbox' ? 'Please tick the confirmation boxes to continue.'
      : bad.type === 'email' && bad.value.trim() ? 'Please check your email address: it should look like name@example.com.'
      : 'Please fill in all required fields.';
    bad.focus();
    return;
  }
  if (form.elements.voucher_code.value.trim() && !state.voucher) {
    error.textContent = 'Please apply your gift voucher, or clear the code.';
    return;
  }
  if (form.elements.welcome_code.value.trim() && !state.welcome) {
    error.textContent = 'Please apply your first order code, or clear it.';
    return;
  }

  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  button.textContent = 'Placing order…';
  const data = Object.fromEntries(new FormData(form));
  // The same id is sent if this checkout is submitted again, so it can never create a second order.
  state.submissionId ||= crypto.randomUUID();
  if (data.fulfilment === 'international') data.payment_method = 'whish';
  const payload = {
    ...data,
    submission_id: state.submissionId,
    is_gift: form.elements.is_gift.checked,
    age_confirmed: Boolean(state.session) || form.elements.age_confirmed.checked,
    terms_accepted: form.elements.accept_terms.checked,
    items: getCart().map(({ slug, quantity, metal, size, stone }) => ({ slug, quantity, metal, size, stone })),
  };
  try {
    const headers = { 'content-type': 'application/json' };
    if (state.session) headers.authorization = `Bearer ${state.session.access_token}`;
    const res = await fetch(apiUrl('place-order'), { method: 'POST', headers, body: JSON.stringify(payload) });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);

    if (state.session && data.save_address && data.fulfilment === 'delivery') {
      const client = await getClient();
      await client.from('addresses').insert({
        recipient_name: data.customer_name, phone: data.phone, governorate: data.governorate, city: data.city,
        street: data.street, building: data.building || null, floor: data.floor || null, notes: data.notes || null,
        is_default: state.addresses.length === 0,
      });
    }
    setCart([]);
    showConfirmation(body.order);
  } catch (err) {
    error.textContent = err.message || 'Sorry, something went wrong. Please try again.';
    button.disabled = false;
    button.textContent = 'Place Order';
  }
}

async function init() {
  const cart = getCart();
  if (!cart.length) {
    root.innerHTML = `<div class="store-empty"><p>Your cart is empty.</p>
      <a href="shop.html" class="btn btn-primary">Shop the Collection</a></div>`;
    return;
  }
  const client = await getClient();
  const [products, areas, session, stock] = await Promise.all([
    loadProducts(),
    client.from('delivery_areas').select('*').order('sort'),
    getSession(),
    loadStock().catch(() => new Map()),
  ]);
  if (areas.error) throw areas.error;
  state.stock = stock;
  state.products = products;
  state.areas = areas.data;
  state.session = session;

  if (cart.some((i) => !purchasable(products[i.slug]))) {
    location.href = 'cart.html';
    return;
  }

  let profile = null;
  if (session) {
    const [p, a] = await Promise.all([
      client.from('profiles').select('first_name, last_name, phone, preferred_contact').maybeSingle(),
      client.from('addresses').select('*').order('created_at'),
    ]);
    profile = p.data;
    state.addresses = (a.data || []).filter((addr) => state.areas.some((ar) => ar.governorate === addr.governorate && ar.accepts_orders));
  }
  renderForm(profile);
}

if (storeEnabled) {
  init().catch((err) => {
    console.error(err);
    root.innerHTML = `<div class="store-empty" role="alert"><p>Sorry, checkout could not be loaded. Please check your connection and try again.</p>
      <div class="product-actions" style="justify-content:center">
        <button type="button" class="btn btn-primary" onclick="location.reload()">Try Again</button>
        <a class="btn btn-outline" href="https://wa.me/96176052068" target="_blank" rel="noopener">WhatsApp Us</a>
      </div></div>`;
  });
}

if (!storeEnabled && root) {
  root.innerHTML = `<div class="store-empty"><p>Online ordering is not available right now. We'd love to help you by email or WhatsApp.</p>
    <div class="product-actions" style="justify-content:center">
      <a class="btn btn-primary" href="mailto:customerservice@siaramjewelry.com?subject=Order%20enquiry">Email Us</a>
      <a class="btn btn-outline" href="https://wa.me/96176052068" target="_blank" rel="noopener">WhatsApp Us</a></div></div>`;
}
