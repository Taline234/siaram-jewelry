// Account page: sign in, create account (18+), password reset, and the signed-in area
// with orders, wishlist, saved addresses and personal details. The shop owner gets an admin page instead, with a
// Record a Sale tab (in-person, Instagram, WhatsApp and event sales) and a Workbook tab (backup download for the workbook).
import { apiUrl, escapeHtml, getClient, loadProducts, money, productPage, storeEnabled } from './store.js';

const root = document.getElementById('store-root');
let client;

const STATUS = {
  received: 'Order received', awaiting_payment: 'Awaiting payment', paid: 'Paid', preparing: 'Being prepared', ready: 'Ready for pickup by the courier',
  dispatched: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled',
};
// Pick-up orders: no courier.
const PICKUP_STATUS = { ready: 'Ready to pick up', delivered: 'Picked up' };

const field = (name, label, attrs = '') => `<label class="field"><span>${label}</span><input name="${name}" ${attrs} /></label>`;
// Birthday as day, month, year (not the browser's month/day/year date box). The three choices fill a hidden
// date_of_birth field (YYYY-MM-DD), or leave it empty until all three are chosen.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];
const birthdayField = () => {
  const thisYear = new Date().getFullYear();
  const opts = (list) => list.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  return `<div class="field birthday-field"><span>Birthday (optional)</span>
      <div class="birthday-parts">
        <select name="bday_day" aria-label="Day"><option value="">Day</option>
          ${opts(Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, '0'), i + 1]))}</select>
        <select name="bday_month" aria-label="Month"><option value="">Month</option>
          ${opts(MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]))}</select>
        <select name="bday_year" aria-label="Year"><option value="">Year</option>
          ${opts(Array.from({ length: 90 }, (_, i) => [thisYear - 18 - i, thisYear - 18 - i]))}</select>
      </div>
      <input type="hidden" name="date_of_birth" />
    </div>`;
};
const syncBirthday = (form) => {
  const f = form.elements;
  const [d, m, y] = [f.bday_day.value, f.bday_month.value, f.bday_year.value];
  const date = d && m && y ? `${y}-${m}-${d}` : '';
  const valid = date && new Date(`${date}T00:00:00`).getDate() === Number(d);
  f.date_of_birth.value = valid ? date : '';
  return { partial: Boolean(d || m || y) && !date, invalid: Boolean(date) && !valid };
};
const setBirthday = (form, iso) => {
  const [y, m, d] = (iso || '').split('-');
  form.elements.bday_day.value = d || '';
  form.elements.bday_month.value = m || '';
  form.elements.bday_year.value = y || '';
  syncBirthday(form);
};
const birthdayProblem = (form) => {
  const { partial, invalid } = syncBirthday(form);
  if (partial) return 'Please choose the day, month and year of your birthday, or leave all three empty.';
  if (invalid) return 'Please check your birthday: that date does not exist.';
  return '';
};
const isAdult = (dob) => {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return false;
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 18);
  return d <= limit;
};
const formMessage = (form, text, ok = false) => {
  const el = form.querySelector('.form-msg');
  el.textContent = text;
  el.classList.toggle('form-ok', ok);
};
const nextPage = () => {
  const next = new URLSearchParams(location.search).get('next') || '';
  return /^[a-z0-9-]+\.html$/i.test(next) ? next : null;
};

// ---------------------------------------------------------------- signed out
function renderSignedOut(notice = '') {
  root.innerHTML = `${notice ? `<p class="store-notice">${notice}</p>` : ''}
  <div class="auth-grid">
    <form class="auth-card" data-form="signin" novalidate>
      <h2>Sign In</h2>
      ${field('email', 'Email', 'type="email" required autocomplete="email"')}
      ${field('password', 'Password', 'type="password" required autocomplete="current-password"')}
      <p class="form-msg form-error" role="alert"></p>
      <button class="btn btn-primary btn-block">Sign In</button>
      <button type="button" class="link-btn forgot">Forgot your password?</button>
    </form>

    <form class="auth-card" data-form="signup" id="create" novalidate>
      <h2>Create an Account</h2>
      <p class="field-note">Save your details, delivery addresses and wishlist, and see your orders. You must be 18 or older.</p>
      <div class="form-grid">
        ${field('first_name', 'First name', 'required autocomplete="given-name"')}
        ${field('last_name', 'Last name', 'required autocomplete="family-name"')}
      </div>
      ${field('email', 'Email', 'type="email" required autocomplete="email"')}
      ${field('phone', 'Phone', 'type="tel" required autocomplete="tel" placeholder="70 123 456"')}
      ${field('password', 'Password (at least 8 characters)', 'type="password" required minlength="8" autocomplete="new-password"')}
      ${birthdayField()}
      <label class="check"><input type="checkbox" name="accept" required /> <span>I am 18 or older and agree to the
        <a href="terms.html" target="_blank">Terms &amp; Conditions</a> and <a href="privacy.html" target="_blank">Privacy Policy</a>.</span></label>
      <p class="field-note marketing-note">Would you like to hear about new collections, styling and care advice and stories from Siaram? (Optional; leave unticked if not.)</p>
      <label class="check"><input type="checkbox" name="marketing_email" /> <span>Yes, by email</span></label>
      <label class="check"><input type="checkbox" name="marketing_whatsapp" /> <span>Yes, by WhatsApp</span></label>
      <p class="form-msg form-error" role="alert"></p>
      <button class="btn btn-primary btn-block">Create Account</button>
    </form>
  </div>`;

  const signin = root.querySelector('[data-form=signin]');
  signin.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!signin.checkValidity()) return formMessage(signin, 'Please enter your email and password.');
    const { error } = await client.auth.signInWithPassword({
      email: signin.elements.email.value.trim(), password: signin.elements.password.value,
    });
    if (error) {
      return formMessage(signin, /confirm/i.test(error.message)
        ? 'Please confirm your email first — check your inbox for our link.'
        : 'Incorrect email or password.');
    }
    const next = nextPage();
    if (next) location.href = next;
  });

  signin.querySelector('.forgot').addEventListener('click', async () => {
    const email = signin.elements.email.value.trim();
    if (!email) return formMessage(signin, 'Enter your email above, then click "Forgot your password?" again.');
    await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/account.html` });
    formMessage(signin, 'If an account exists for this email, we have sent a link to reset your password.', true);
  });

  const signup = root.querySelector('[data-form=signup]');
  // Checkout's "create an account" link lands here.
  if (location.hash === '#create') {
    signup.scrollIntoView({ block: 'start' });
    signup.elements.first_name.focus({ preventScroll: true });
  }
  signup.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = signup.elements;
    if (!signup.checkValidity()) {
      const bad = signup.querySelector('input:invalid, select:invalid, textarea:invalid');
      return formMessage(signup, bad.name === 'password' ? 'Your password needs at least 8 characters.'
        : bad.name === 'accept' ? 'Please confirm you are 18 or older and accept our terms.'
        : 'Please fill in all fields.');
    }
    if (birthdayProblem(signup)) return formMessage(signup, birthdayProblem(signup));
    if (f.date_of_birth.value && !isAdult(f.date_of_birth.value)) {
      return formMessage(signup, 'Sorry, you must be 18 or older to create an account.');
    }
    const button = signup.querySelector('button');
    button.disabled = true;
    const { data, error } = await client.auth.signUp({
      email: f.email.value.trim(),
      password: f.password.value,
      options: {
        emailRedirectTo: `${location.origin}/account.html`,
        data: {
          first_name: f.first_name.value.trim(), last_name: f.last_name.value.trim(),
          phone: f.phone.value.trim(), date_of_birth: f.date_of_birth.value || null,
          age_confirmed: f.accept.checked,
          marketing_email: f.marketing_email.checked, marketing_whatsapp: f.marketing_whatsapp.checked,
        },
      },
    });
    button.disabled = false;
    if (error) {
      return formMessage(signup, /database error/i.test(error.message)
        ? 'Sorry, you must be 18 or older to create an account.'
        : error.message);
    }
    if (!data.session) {
      renderSignedOut(`Almost done! We've sent a confirmation link to <strong>${escapeHtml(f.email.value.trim())}</strong>. Click it to activate your account.`);
    }
  });
}

function renderPasswordReset() {
  root.innerHTML = `<form class="auth-card auth-single" novalidate>
    <h2>Choose a New Password</h2>
    ${field('password', 'New password (at least 8 characters)', 'type="password" required minlength="8" autocomplete="new-password"')}
    <p class="form-msg form-error" role="alert"></p>
    <button class="btn btn-primary btn-block">Save Password</button></form>`;
  const form = root.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) return formMessage(form, 'Your password needs at least 8 characters.');
    const { error } = await client.auth.updateUser({ password: form.elements.password.value });
    if (error) return formMessage(form, error.message);
    history.replaceState(null, '', 'account.html');
    renderAccount();
  });
}

// ---------------------------------------------------------------- signed in
async function renderAccount() {
  const { data: { session } } = await client.auth.getSession();
  if (!session) return renderSignedOut();
  const next = nextPage();
  if (next) {
    location.href = next;
    return;
  }

  const [{ data: profile }, owner] = await Promise.all([
    client.from('profiles').select('*').maybeSingle(),
    isOwner(session),
  ]);
  // The shop owner gets an admin page (sales and workbook) instead of the customer tabs.
  const tabs = owner ? ['sale', 'custom', 'vouchers', 'workbook', 'zoho'] : ['orders', 'wishlist', 'addresses', 'details'];
  const TAB_LABELS = { sale: 'Record a Sale', custom: 'Custom Orders', vouchers: 'Gift Vouchers', zoho: 'Zoho' };
  const tab = tabs.includes(location.hash.replace('#', '')) ? location.hash.replace('#', '') : tabs[0];
  root.innerHTML = `<div class="account-head">
      <h2>${owner ? 'Siaram Admin' : `Hello, ${escapeHtml(profile ? profile.first_name : '')}`}</h2>
      <button type="button" class="link-btn sign-out">Sign out</button>
    </div>
    <nav class="account-tabs" role="tablist">
      ${tabs.map((t) =>
        `<a href="#${t}" role="tab" class="${t === tab ? 'active' : ''}" aria-selected="${t === tab}">${TAB_LABELS[t] || t[0].toUpperCase() + t.slice(1)}</a>`).join('')}
    </nav>
    <div class="account-panel"></div>`;

  root.querySelector('.sign-out').addEventListener('click', async () => {
    await client.auth.signOut();
    location.hash = '';
    renderSignedOut();
  });
  const panel = root.querySelector('.account-panel');
  const views = owner ? { sale: renderSale, custom: renderCustom, vouchers: renderVouchers, workbook: renderWorkbook, zoho: renderZoho }
    : { orders: renderOrders, wishlist: renderWishlist, addresses: renderAddresses, details: renderDetails };
  await views[tab](panel, session, profile);
}

async function renderOrders(panel) {
  const { data: orders } = await client.from('orders')
    .select('reference, created_at, status, fulfilment, total, tracking_number, courier_tracking_url, order_items(name, quantity)')
    .order('created_at', { ascending: false });
  if (!orders || !orders.length) {
    panel.innerHTML = '<div class="store-empty"><p>You haven\'t placed any orders yet.</p><a href="shop.html" class="btn btn-outline">Shop the Collection</a></div>';
    return;
  }
  panel.innerHTML = orders.map((o) => `<div class="order-card">
    <div><strong>${escapeHtml(o.reference)}</strong>
      <span class="field-note">${new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
    <div>${o.order_items.map((i) => `${escapeHtml(i.name)} &times; ${i.quantity}`).join('<br />')}</div>
    <div><span class="status-pill status-${o.status}">${o.fulfilment === 'collection' ? PICKUP_STATUS[o.status] || STATUS[o.status] || o.status : STATUS[o.status] || o.status}</span>
      ${o.courier_tracking_url && /^https:\/\//.test(o.courier_tracking_url) && ['ready', 'dispatched'].includes(o.status)
        ? `<br /><a href="${escapeHtml(o.courier_tracking_url)}" target="_blank" rel="noopener">Track your parcel</a>` : ''}</div>
    <div class="order-total">${money(o.total)}</div></div>`).join('');
}

async function renderWishlist(panel) {
  const [{ data: items }, products] = await Promise.all([
    client.from('wishlist').select('product_slug').order('created_at', { ascending: false }),
    loadProducts(),
  ]);
  if (!items || !items.length) {
    panel.innerHTML = '<div class="store-empty"><p>Your wishlist is empty. Tap "Add to Wishlist" on any piece to save it here.</p><a href="shop.html" class="btn btn-outline">Browse the Collection</a></div>';
    return;
  }
  panel.innerHTML = `<div class="wish-grid">${items.map(({ product_slug: slug }) => {
    const p = products[slug] || { name: slug };
    return `<div class="wish-card" data-slug="${escapeHtml(slug)}">
      <a href="${productPage(slug)}">${p.image ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />` : ''}</a>
      <a href="${productPage(slug)}" class="cart-name">${escapeHtml(p.name)}</a>
      <span class="field-note">${p.price !== null && p.price !== undefined ? money(p.price) : 'Price on request'}</span>
      <button type="button" class="link-btn wish-remove">Remove</button></div>`;
  }).join('')}</div>`;
  panel.querySelectorAll('.wish-remove').forEach((b) => b.addEventListener('click', async () => {
    const slug = b.closest('.wish-card').dataset.slug;
    await client.from('wishlist').delete().eq('product_slug', slug);
    renderWishlist(panel);
  }));
}

async function renderAddresses(panel) {
  const [{ data: addresses }, { data: areas }] = await Promise.all([
    client.from('addresses').select('*').order('created_at'),
    client.from('delivery_areas').select('*').order('sort'),
  ]);
  const open = areas.filter((a) => a.accepts_orders);
  const list = (addresses || []).map((a) => `<div class="address-card" data-id="${a.id}">
      ${a.is_default ? '<span class="status-pill">Preferred</span>' : ''}
      <strong>${escapeHtml(a.label || a.recipient_name)}</strong>
      <p>${[a.recipient_name, a.street, a.building && `Building ${a.building}`, a.floor && `Floor ${a.floor}`, a.city, a.governorate]
        .filter(Boolean).map(escapeHtml).join(', ')}<br />${escapeHtml(a.phone)}</p>
      <div class="address-actions">
        ${a.is_default ? '' : '<button type="button" class="link-btn make-default">Make preferred</button>'}
        <button type="button" class="link-btn remove">Delete</button></div></div>`).join('');

  panel.innerHTML = `<div class="address-grid">${list || '<p class="field-note">No saved addresses yet.</p>'}</div>
    <form class="auth-card address-form" novalidate>
      <h3>Add an Address</h3>
      <p class="field-note">Saved addresses are for delivery within Lebanon${areas.some((a) => !a.accepts_orders)
        ? ` (we do not currently deliver to ${areas.filter((a) => !a.accepts_orders).map((a) => escapeHtml(a.governorate)).join(', ')})` : ''}.</p>
      <div class="form-grid">
        ${field('label', 'Label (e.g. Home, Work)')}
        ${field('recipient_name', 'Recipient name', 'required')}
        ${field('phone', 'Phone', 'type="tel" required placeholder="70 123 456"')}
        <label class="field"><span>Governorate</span><select name="governorate" required><option value="">Choose&hellip;</option>
          ${open.map((a) => `<option>${escapeHtml(a.governorate)}</option>`).join('')}</select></label>
        ${field('city', 'Town / area', 'required')}
        ${field('street', 'Street', 'required')}
        ${field('building', 'Building')}
        ${field('floor', 'Floor / apartment')}
      </div>
      <label class="field"><span>Directions or notes</span><textarea name="notes" rows="2"></textarea></label>
      <label class="check"><input type="checkbox" name="is_default" ${addresses && addresses.length ? '' : 'checked'} /> <span>Make this my preferred address</span></label>
      <p class="form-msg form-error" role="alert"></p>
      <button class="btn btn-primary">Save Address</button>
    </form>`;

  panel.querySelectorAll('.address-card').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('.make-default')?.addEventListener('click', async () => {
      await client.from('addresses').update({ is_default: true }).eq('id', id);
      renderAddresses(panel);
    });
    card.querySelector('.remove').addEventListener('click', async () => {
      if (!confirm('Delete this address?')) return;
      await client.from('addresses').delete().eq('id', id);
      renderAddresses(panel);
    });
  });

  const form = panel.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) return formMessage(form, 'Please fill in the required fields.');
    const data = Object.fromEntries(new FormData(form));
    const { error } = await client.from('addresses').insert({
      label: data.label || null, recipient_name: data.recipient_name, phone: data.phone,
      governorate: data.governorate, city: data.city, street: data.street, building: data.building || null,
      floor: data.floor || null, notes: data.notes || null, is_default: Boolean(data.is_default),
    });
    if (error) return formMessage(form, 'Sorry, the address could not be saved.');
    renderAddresses(panel);
  });
}

async function renderDetails(panel, session, profile) {
  panel.innerHTML = `<form class="auth-card details-form" novalidate>
      <h3>Your Details</h3>
      <div class="form-grid">
        ${field('first_name', 'First name', 'required')}
        ${field('last_name', 'Last name', 'required')}
        ${field('phone', 'Phone', 'type="tel" required')}
        ${field('email', 'Email', 'readonly')}
        ${birthdayField()}
      </div>
      <fieldset class="contact-pref">
        <legend>How would you like us to contact you about your orders?</legend>
        <div class="choice-pills">
          <label class="choice-pill"><input type="radio" name="preferred_contact" value="Call" /><span>Call</span></label>
          <label class="choice-pill"><input type="radio" name="preferred_contact" value="Text message" /><span>Text message</span></label>
          <label class="choice-pill"><input type="radio" name="preferred_contact" value="WhatsApp" /><span>WhatsApp</span></label>
          <label class="choice-pill"><input type="radio" name="preferred_contact" value="Email" /><span>Email</span></label>
        </div>
      </fieldset>
      <p class="field-note marketing-note">News about new collections, styling and care advice (you can change this at any time):</p>
      <label class="check"><input type="checkbox" name="marketing_email" /> <span>Yes, by email</span></label>
      <label class="check"><input type="checkbox" name="marketing_whatsapp" /> <span>Yes, by WhatsApp</span></label>
      <p class="form-msg form-error" role="alert"></p>
      <button class="btn btn-primary">Save Changes</button>
    </form>
    <form class="auth-card password-form" novalidate>
      <h3>Change Password</h3>
      ${field('password', 'New password (at least 8 characters)', 'type="password" required minlength="8" autocomplete="new-password"')}
      <p class="form-msg form-error" role="alert"></p>
      <button class="btn btn-outline">Update Password</button>
    </form>
    <div class="auth-card danger-zone">
      <h3>Delete Account</h3>
      <p class="field-note">This permanently deletes your account, saved addresses and wishlist. Records of past orders are kept as explained in our <a href="privacy.html">Privacy Policy</a>.</p>
      <p class="form-msg form-error" role="alert"></p>
      <button type="button" class="btn btn-outline delete-account">Delete My Account</button>
    </div>`;

  const details = panel.querySelector('.details-form');
  details.elements.first_name.value = profile?.first_name || '';
  details.elements.last_name.value = profile?.last_name || '';
  details.elements.phone.value = profile?.phone || '';
  details.elements.email.value = session.user.email;
  setBirthday(details, profile?.date_of_birth || '');
  details.elements.marketing_email.checked = Boolean(profile?.marketing_email);
  details.elements.marketing_whatsapp.checked = Boolean(profile?.marketing_whatsapp);
  if (profile?.preferred_contact) details.elements.preferred_contact.value = profile.preferred_contact;
  details.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = details.elements;
    if (!details.checkValidity()) return formMessage(details, 'Please fill in your name and phone.');
    if (birthdayProblem(details)) return formMessage(details, birthdayProblem(details));
    if (f.date_of_birth.value && !isAdult(f.date_of_birth.value)) {
      return formMessage(details, 'Account holders must be 18 or older. Please check your birthday.');
    }
    const { error } = await client.from('profiles').update({
      first_name: f.first_name.value.trim(),
      last_name: f.last_name.value.trim(),
      phone: f.phone.value.trim(),
      date_of_birth: f.date_of_birth.value || null,
      marketing_email: f.marketing_email.checked,
      marketing_whatsapp: f.marketing_whatsapp.checked,
      preferred_contact: f.preferred_contact.value || null,
    }).eq('id', session.user.id);
    formMessage(details, error ? (/18 or older/.test(error.message) ? error.message : 'Sorry, your details could not be saved.') : 'Saved.', !error);
  });

  const pwd = panel.querySelector('.password-form');
  pwd.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pwd.checkValidity()) return formMessage(pwd, 'Your password needs at least 8 characters.');
    const { error } = await client.auth.updateUser({ password: pwd.elements.password.value });
    formMessage(pwd, error ? error.message : 'Password updated.', !error);
    if (!error) pwd.reset();
  });

  const danger = panel.querySelector('.danger-zone');
  danger.querySelector('.delete-account').addEventListener('click', async () => {
    if (!confirm('Delete your Siaram account permanently? This cannot be undone.')) return;
    const res = await fetch(apiUrl('delete-account'), {
      method: 'POST', headers: { authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) return formMessage(danger, (await res.json().catch(() => ({}))).error || 'Could not delete your account.');
    await client.auth.signOut();
    renderSignedOut('Your account has been deleted.');
  });
}

async function init() {
  client = await getClient();
  let recovering = /type=recovery/.test(location.hash);
  client.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      renderPasswordReset();
    } else if (event === 'SIGNED_IN' && !recovering) {
      renderAccount();
    }
  });
  // Clicking a tab changes the address (#sale, #orders...); redraw the page for it.
  window.addEventListener('hashchange', () => {
    if (['#orders', '#wishlist', '#addresses', '#details', '#sale', '#custom', '#vouchers', '#workbook', '#zoho'].includes(location.hash)) renderAccount();
  });
  if (recovering) renderPasswordReset();
  else await renderAccount();
}

if (storeEnabled) {
  init().catch((err) => {
    console.error(err);
    root.innerHTML = '<p class="form-error">Sorry, your account could not be loaded. Please refresh the page.</p>';
  });
}

// ---------------------------------------------------------------- owner: gift vouchers
// Gift voucher requests. Once the buyer has paid, Mark as paid creates the voucher and sends it to the recipient
// (on the chosen date, if there is one). Nothing is sent before that.
const VOUCHER_STATUS = { new: 'Waiting for payment', paid: 'Paid, sending', issued: 'Sent', cancelled: 'Cancelled' };

async function renderVouchers(panel, session) {
  const call = async (method, body) => {
    const { data: { session: current } } = await client.auth.getSession();
    const res = await fetch(apiUrl('voucher-admin'), {
      method,
      headers: { authorization: `Bearer ${(current || session).access_token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  };
  panel.innerHTML = '<p class="field-note">Loading gift voucher requests…</p>';
  let requests;
  try {
    ({ requests } = await call('GET'));
  } catch (err) {
    panel.innerHTML = `<p class="form-msg form-error" role="alert">${escapeHtml(err.message)}</p>`;
    return;
  }
  const sendTo = (r) => (r.recipient_email ? `by email to ${r.recipient_email}` : `to you, to forward on WhatsApp to ${r.recipient_phone}`);
  panel.innerHTML = `<div class="auth-card voucher-admin">
      <h3>Gift Voucher Requests</h3>
      <p class="field-note">When a buyer has paid, press <strong>Mark as paid</strong>: the voucher is created and sent to the
        recipient, straight away or on the date the buyer chose. Nothing is sent before you do this.</p>
      <p class="form-msg form-error" role="alert"></p>
      ${requests.length ? requests.map((r) => `<div class="order-card voucher-row" data-ref="${escapeHtml(r.reference)}">
        <div><strong>${escapeHtml(r.reference)}</strong> &middot; ${money(r.amount)}
          <span class="field-note">${new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span><br>
          From ${escapeHtml(r.name)} (${escapeHtml(r.phone)}, ${escapeHtml(r.email)}${r.preferred_contact ? `, prefers ${escapeHtml(r.preferred_contact)}` : ''})<br>
          For ${escapeHtml(r.recipient_name)}, sent ${escapeHtml(sendTo(r))}${r.send_on ? ` on ${escapeHtml(r.send_on)}` : ''}</div>
        <div class="voucher-actions"><span class="order-status">${escapeHtml(VOUCHER_STATUS[r.status] || r.status)}</span>
          ${r.voucher_code ? `<span class="field-note">Code ${escapeHtml(r.voucher_code)}</span>` : ''}
          ${r.status === 'new' ? `<button type="button" class="btn btn-primary" data-status="paid">Mark as paid</button>
          <button type="button" class="link-btn" data-status="cancelled">Cancel request</button>` : ''}</div>
      </div>`).join('') : '<p class="field-note">No gift voucher requests yet.</p>'}
    </div>`;
  const msg = panel.querySelector('.form-msg');
  panel.querySelectorAll('[data-status]').forEach((btn) => btn.addEventListener('click', async () => {
    const row = btn.closest('.voucher-row');
    const r = requests.find((x) => x.reference === row.dataset.ref);
    const question = btn.dataset.status === 'paid'
      ? `Has the payment for ${r.reference} (${money(r.amount)}) arrived? The voucher will be created and sent ${sendTo(r)}${r.send_on ? ` on ${r.send_on}` : ''}.`
      : `Cancel ${r.reference}? No voucher will be sent.`;
    if (!window.confirm(question)) return;
    msg.textContent = '';
    row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await call('POST', { reference: r.reference, status: btn.dataset.status });
      await renderVouchers(panel, session);
    } catch (err) {
      msg.textContent = err.message;
      row.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  }));
}

// ---------------------------------------------------------------- owner: custom orders
// A custom piece sold in person, on Instagram or WhatsApp: recorded with its deposit (CO number), then marked delivered
// with the rest of the payment, which makes it a sale (S number) with its receipt. Each step goes into the workbook
// (Custom Orders, Products, Production Batches and Sales tabs) within 10 minutes.
const CUSTOM_TYPES = ['Necklace', 'Earrings', 'Ring', 'Bracelet', 'Anklet'];
const CUSTOM_PAY = [['cash', 'Cash'], ['whish', 'Whish'], ['card', 'Card'], ['bank', 'Bank transfer']];

// How the customer gets a sale or custom piece: handed over in person (or collected by them or their driver), or sent
// with the courier, which books Wakilni to pick it up from you. Sales made in person are always handed over.
const deliveryAreas = async () => {
  const { data } = await client.from('delivery_areas').select('governorate, accepts_orders, delivery_fee').order('sort');
  return (data || []).filter((a) => a.accepts_orders);
};
function handoverFields(areas, { handover = 'in_person', governorate = '', city = '', street = '', phone = null, collect = null } = {}) {
  const opt = (v, l, chosen) => `<option value="${escapeHtml(v)}"${v === chosen ? ' selected' : ''}>${escapeHtml(l)}</option>`;
  const fees = [...new Set(areas.map((a) => (a.delivery_fee == null ? null : Number(a.delivery_fee))))];
  const fee = fees.length === 1 && fees[0] != null ? `the ${money(fees[0])} delivery fee` : 'the delivery fee';
  return `<div class="handover">
      <label class="field"><span>How does the customer get it?</span><select name="handover">
        ${opt('in_person', 'Given in person or collected', handover)}${opt('courier', 'Sent with the courier (Wakilni)', handover)}</select></label>
      <div class="courier-fields"${handover === 'courier' ? '' : ' hidden'}>
        <div class="form-grid">
          <label class="field"><span>Governorate</span><select name="governorate"><option value="">Choose</option>
            ${areas.map((a) => opt(a.governorate, a.governorate, governorate)).join('')}</select></label>
          ${field('city', 'Town or area', `maxlength="100" autocomplete="off" value="${escapeHtml(city)}"`)}
          ${field('street', 'Street and building', `maxlength="300" autocomplete="off" value="${escapeHtml(street)}"`)}
          ${field('floor', 'Floor (optional)', 'maxlength="20" autocomplete="off"')}
          ${phone == null ? '' : field('phone', "Customer's phone (for the driver)", `type="tel" maxlength="40" value="${escapeHtml(phone)}"`)}
        </div>
        ${collect ? `<label class="check"><input type="checkbox" name="courier_collects" checked /> <span>The driver collects ${collect} in cash
          (untick it if they already paid)</span></label>` : ''}
        <p class="field-note">Wakilni picks it up from you and delivers it; the customer pays ${fee} to the driver, as on the website.
          The customer's phone number is needed for the driver.</p>
      </div>
    </div>`;
}
// Shows the address only for the courier, and keeps sales made in person as handed over.
function wireHandover(form, channel) {
  const select = form.querySelector('[name=handover]');
  const sync = () => {
    const inPerson = channel && channel.value === 'In person';
    select.querySelector('[value=courier]').disabled = inPerson;
    if (inPerson) select.value = 'in_person';
    form.querySelector('.courier-fields').hidden = select.value !== 'courier';
    form.dispatchEvent(new Event('handover'));
  };
  select.addEventListener('change', sync);
  channel?.addEventListener?.('change', sync);
  sync();
}
const courierBody = (f) => (f.handover.value === 'courier' ? {
  handover: 'courier', governorate: f.governorate.value, city: f.city.value, street: f.street.value, floor: f.floor.value,
  courier_collects: Boolean(f.courier_collects?.checked),
} : { handover: 'in_person' });
const CUSTOM_STATUS = ['Deposit Paid', 'In Production', 'Ready'];
const day = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

async function ownerCall(session, method, body, query = '') {
  const { data: { session: current } } = await client.auth.getSession();
  const res = await fetch(`${apiUrl('record-sale')}${query}`, {
    method,
    headers: { authorization: `Bearer ${(current || session).access_token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Something went wrong. Please try again.');
  return res;
}

async function downloadReceipt(session, reference) {
  const r = await ownerCall(session, 'GET', null, `?receipt=${encodeURIComponent(reference)}`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await r.blob());
  link.download = `Siaram-receipt-${reference}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
}

// A small form under a sale or custom order: emails its receipt and care and warranty card to the customer.
function emailReceiptForm(holder, session, reference, email = '') {
  if (holder.querySelector('.email-receipt-form')) return;
  holder.insertAdjacentHTML('beforeend', `<form class="email-receipt-form" novalidate>
      <div class="form-grid">
        ${field('email', `Email the receipt for ${escapeHtml(reference)} to`, `type="email" maxlength="200" required value="${escapeHtml(email)}"`)}
      </div>
      <button type="submit" class="btn btn-primary">Email Receipt</button>
      <p class="form-msg" role="status"></p>
    </form>`);
  const form = holder.querySelector('.email-receipt-form');
  form.email.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('.form-msg');
    const button = form.querySelector('button');
    msg.className = 'form-msg';
    msg.textContent = '';
    button.disabled = true;
    try {
      const r = await ownerCall(session, 'POST', { action: 'email_receipt', reference, email: form.email.value.trim() });
      const body = await r.json();
      msg.textContent = `The receipt and the care and warranty card were emailed to ${body.receipt_emailed}.`;
    } catch (err) {
      msg.className = 'form-msg form-error';
      msg.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });
}

async function renderCustom(panel, session, _profile, notice = '') {
  const opts = (list, chosen) => list.map((x) => {
    const [v, l] = Array.isArray(x) ? x : [x, x];
    return `<option value="${escapeHtml(v)}"${v === chosen ? ' selected' : ''}>${escapeHtml(l)}</option>`;
  }).join('');
  panel.innerHTML = '<p class="field-note">Loading custom orders…</p>';
  let list;
  let areas;
  try {
    [list, areas] = await Promise.all([ownerCall(session, 'GET', null, '?custom=list').then((r) => r.json()), deliveryAreas()]);
  } catch (err) {
    panel.innerHTML = `<p class="form-msg form-error" role="alert">${escapeHtml(err.message)}</p>`;
    return;
  }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Beirut' });
  const open = list.filter((c) => !['Delivered', 'Cancelled'].includes(c.status));
  const withCourier = (c) => Boolean(c.order_reference) && c.status !== 'Delivered';
  const courierLine = (c) => {
    const track = c.courier_tracking_url && /^https:\/\//.test(c.courier_tracking_url)
      ? ` &middot; <a href="${escapeHtml(c.courier_tracking_url)}" target="_blank" rel="noopener">track it</a>` : '';
    return `<br><strong>With the courier</strong> as sale <strong>${escapeHtml(c.order_reference)}</strong>${c.tracking_number
      ? ` &middot; tracking ${escapeHtml(c.tracking_number)}${track}` : ' &middot; being booked with Wakilni'}.
      It is marked delivered by itself once Wakilni delivers it.${c.courier_error
      ? `<br><span class="form-error">Wakilni did not accept the booking: ${escapeHtml(c.courier_error)}</span>` : ''}`;
  };
  const closed = list.filter((c) => ['Delivered', 'Cancelled'].includes(c.status));
  const card = (c) => `<div class="order-card custom-row" data-ref="${escapeHtml(c.reference)}">
      <div><strong>${escapeHtml(c.reference)}</strong> &middot; ${escapeHtml(c.customer_name)}
        <span class="field-note">${escapeHtml(day(c.order_date))}</span><br>
        Custom ${escapeHtml(c.piece_type.toLowerCase())}: ${escapeHtml(c.description)}<br>
        Agreed ${money(c.agreed_price)} &middot; deposit ${money(c.deposit)}
        ${c.status === 'Delivered' ? `&middot; delivered ${escapeHtml(day(c.delivered_on))} as sale <strong>${escapeHtml(c.order_reference || '')}</strong>`
          : c.status === 'Cancelled' ? '' : withCourier(c) ? courierLine(c) : `&middot; <strong>still to pay ${money(c.still_to_pay)}</strong>
            &middot; ${c.handover === 'Courier' ? 'to send with the courier' : 'to give in person'}`}</div>
      <div class="voucher-actions">
        ${withCourier(c) ? '<button type="button" class="link-btn custom-receipt">Download receipt</button>'
          : open.includes(c) ? `<label class="field custom-status"><span class="sr-only">Status</span>
            <select name="status">${opts(CUSTOM_STATUS, c.status)}</select></label>
          <button type="button" class="btn btn-primary custom-deliver">${c.handover === 'Courier' ? 'Send with the courier' : 'Mark delivered'}</button>
          <button type="button" class="link-btn custom-cancel">Cancel order</button>`
          : `<span class="order-status">${escapeHtml(c.status)}</span>
             ${c.order_reference ? `<button type="button" class="link-btn custom-receipt">Download receipt</button>
               <button type="button" class="link-btn custom-email-receipt">Email receipt</button>` : ''}`}
      </div>
    </div>`;

  panel.innerHTML = `<div class="auth-card custom-admin">
      <h3>Custom Orders</h3>
      <p class="field-note">Record a custom piece when the customer pays the deposit. When you hand it over, press
        <strong>Mark delivered</strong> with the rest of the payment: it becomes a sale with its receipt. If you enter the
        customer's email, they get a deposit receipt now, and their receipt and care and warranty card on delivery. Everything
        goes into your workbook within 10 minutes: the Custom Orders tab, a custom code on Products (like CNK-04), the
        batch with its supplier cost, and the Sales row.</p>
      <p class="form-msg form-error${notice ? ' form-ok' : ''}" role="${notice ? 'status' : 'alert'}">${notice}</p>
      <h4 class="sale-sub">In progress</h4>
      ${open.length ? open.map(card).join('') : '<p class="field-note">No custom orders in progress.</p>'}
      ${closed.length ? `<h4 class="sale-sub">Delivered or cancelled (last 60 days)</h4>${closed.map(card).join('')}` : ''}
    </div>
    <form class="auth-card custom-form" novalidate>
      <h3>New Custom Order</h3>
      <div class="form-grid">
        ${field('order_date', 'Date of the order (deposit)', `type="date" value="${today}" max="${today}"`)}
        <label class="field"><span>Where was it ordered?</span><select name="channel">
          ${opts([['In person', 'In person'], ['Instagram', 'Instagram'], ['WhatsApp', 'WhatsApp'], ['Event', 'Event or pop-up'], ['Other', 'Other']], 'In person')}</select></label>
        ${field('customer_name', "Customer's name", 'required maxlength="200"')}
        ${field('phone', 'Phone or WhatsApp (optional)', 'type="tel" maxlength="40"')}
        ${field('email', 'Email (optional, for the receipts)', 'type="email" maxlength="200"')}
        ${field('address', 'Address (optional)', 'maxlength="300" autocomplete="off"')}
        <label class="field"><span>Type of piece</span><select name="piece_type">${opts(CUSTOM_TYPES, 'Necklace')}</select></label>
        <label class="field"><span>Gold</span><select name="metal">${opts(METALS, 'yellow')}</select></label>
      </div>
      ${handoverFields(areas)}
      <label class="field"><span>The piece (shown on the receipts)</span><input name="description" maxlength="300" required
        placeholder="e.g. Heart pendant with the initial H, emerald" /></label>
      <div class="form-grid">
        ${field('agreed_price', 'Agreed price ($)', 'type="number" min="0" step="0.01" required')}
        ${field('deposit', 'Deposit paid now ($)', 'type="number" min="0" step="0.01" value="0"')}
        <label class="field"><span>How was the deposit paid?</span><select name="payment_method">${opts(CUSTOM_PAY, 'cash')}</select></label>
        ${field('estimated_cost', 'Estimated supplier cost ($, optional, for your workbook only)', 'type="number" min="0" step="0.01"')}
      </div>
      <label class="field"><span>Notes (optional, for you)</span><textarea name="notes" rows="2" maxlength="1000"></textarea></label>
      <p class="form-msg form-error" role="alert"></p>
      <button type="submit" class="btn btn-primary">Record Custom Order</button>
    </form>`;

  const topMsg = panel.querySelector('.custom-admin > .form-msg');
  const fail = (err, buttons) => {
    topMsg.className = 'form-msg form-error';
    topMsg.textContent = err.message;
    buttons.forEach((b) => { b.disabled = false; });
  };

  panel.querySelectorAll('.custom-row').forEach((row) => {
    const c = list.find((x) => x.reference === row.dataset.ref);
    const buttons = [...row.querySelectorAll('button, select')];
    row.querySelector('[name=status]')?.addEventListener('change', async (e) => {
      buttons.forEach((b) => { b.disabled = true; });
      try {
        await ownerCall(session, 'POST', { action: 'custom_status', reference: c.reference, status: e.target.value });
        await renderCustom(panel, session, null, `${c.reference} is now marked ${escapeHtml(e.target.value)}.`);
      } catch (err) { fail(err, buttons); }
    });
    row.querySelector('.custom-cancel')?.addEventListener('click', async () => {
      if (!window.confirm(`Cancel ${c.reference} for ${c.customer_name}? Any refund of the deposit (${money(c.deposit)}) is up to you: record it on the Payments tab of your workbook.`)) return;
      buttons.forEach((b) => { b.disabled = true; });
      try {
        await ownerCall(session, 'POST', { action: 'custom_status', reference: c.reference, status: 'Cancelled' });
        await renderCustom(panel, session, null, `${c.reference} is cancelled.`);
      } catch (err) { fail(err, buttons); }
    });
    row.querySelector('.custom-receipt')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await downloadReceipt(session, c.order_reference); e.target.disabled = false; } catch (err) { fail(err, [e.target]); }
    });
    row.querySelector('.custom-email-receipt')?.addEventListener('click', () => {
      emailReceiptForm(row, session, c.order_reference, c.email || '');
    });
    row.querySelector('.custom-deliver')?.addEventListener('click', () => {
      if (row.querySelector('.deliver-form')) return;
      const still = Number(c.still_to_pay);
      row.insertAdjacentHTML('beforeend', `<form class="deliver-form" novalidate>
          ${c.channel === 'In person' ? '<input type="hidden" name="handover" value="in_person" />' : handoverFields(areas, {
            handover: c.handover === 'Courier' ? 'courier' : 'in_person', governorate: c.governorate || '', city: c.city || '',
            street: c.address || '', phone: c.phone || '', collect: still > 0 ? `the ${money(still)} still to pay` : null })}
          <div class="form-grid">
            ${field('delivered_on', 'Date delivered', `type="date" value="${today}" min="${c.order_date}" max="${today}"`)}
            ${field('final_payment', `Rest paid now ($, ${money(c.still_to_pay)} to pay)`, `type="number" min="0" step="0.01" value="${Number(c.still_to_pay)}"`)}
            <label class="field"><span>How was it paid?</span><select name="final_payment_method">${opts(CUSTOM_PAY, c.payment_method)}</select></label>
            ${field('supplier', 'Supplier (optional)', 'maxlength="80" placeholder="e.g. Raffos"')}
            ${field('supplier_cost', 'Supplier cost of the piece ($, optional: adds its batch and Gold bill to your workbook)', 'type="number" min="0" step="0.01"')}
          </div>
          <p class="form-msg form-error" role="alert"></p>
          <button type="submit" class="btn btn-primary">Confirm Delivery</button>
          <button type="button" class="link-btn deliver-close">Not now</button>
        </form>`);
      const form = row.querySelector('.deliver-form');
      form.querySelector('.deliver-close').addEventListener('click', () => form.remove());
      // With the courier there is no delivery date yet, and when the driver collects the rest it is paid in cash.
      const layout = () => {
        const courier = form.elements.handover.value === 'courier';
        const collects = courier && Boolean(form.elements.courier_collects?.checked);
        form.elements.delivered_on.closest('.field').hidden = courier;
        form.elements.final_payment_method.closest('.field').hidden = collects;
        form.elements.final_payment.closest('.field').querySelector('span').textContent = courier
          ? `Rest to pay ($, ${money(still)})` : `Rest paid now ($, ${money(still)} to pay)`;
        form.querySelector('[type=submit]').textContent = courier ? 'Book the Courier' : 'Confirm Delivery';
      };
      if (form.querySelector('.handover')) {
        form.addEventListener('handover', layout);
        form.elements.courier_collects?.addEventListener('change', layout);
        wireHandover(form, { value: c.channel });
      }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = form.elements;
        const send = form.querySelector('[type=submit]');
        send.disabled = true;
        formMessage(form, '');
        try {
          const courier = courierBody(f);
          const res = await ownerCall(session, 'POST', { action: 'deliver', reference: c.reference, delivered_on: f.delivered_on.value,
            final_payment: f.final_payment.value, final_payment_method: f.final_payment_method.value,
            supplier: f.supplier.value, supplier_cost: f.supplier_cost.value, phone: f.phone?.value || '', ...courier });
          const body = await res.json();
          const mailed = body.receipt_emailed ? `The receipt and the care and warranty card were emailed to ${escapeHtml(body.receipt_emailed)}.`
            : 'No email was sent: use Download receipt below to send it on WhatsApp.';
          const driver = Number(body.courier_collect || 0) + Number(body.delivery_fee || 0);
          await renderCustom(panel, session, null, courier.handover === 'courier'
            ? `${c.reference} is with the courier as sale <strong>${escapeHtml(body.reference)}</strong>: it is being booked with Wakilni,
              and you will get an email with the tracking number and the label to stick on the box. The driver collects ${money(driver)}
              in cash${Number(body.delivery_fee) > 0 ? `, including the ${money(body.delivery_fee)} delivery fee` : ''}. ${mailed}`
            : `${c.reference} is delivered: sale <strong>${escapeHtml(body.reference)}</strong>, ${money(body.total)}. ${mailed}`);
        } catch (err) {
          formMessage(form, err.message);
          send.disabled = false;
        }
      });
    });
  });

  const form = panel.querySelector('.custom-form');
  form.addEventListener('handover', () => {
    form.elements.address.closest('.field').hidden = form.elements.handover.value === 'courier';
  });
  wireHandover(form, form.elements.channel);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formMessage(form, '');
    const f = form.elements;
    if (!f.customer_name.value.trim()) return formMessage(form, "Please enter the customer's name.");
    if (!f.description.value.trim()) return formMessage(form, 'Please describe the piece.');
    if (!(Number(f.agreed_price.value) > 0)) return formMessage(form, 'Please enter the agreed price.');
    const send = form.querySelector('[type=submit]');
    send.disabled = true;
    try {
      const res = await ownerCall(session, 'POST', {
        action: 'custom', order_date: f.order_date.value, channel: f.channel.value, customer_name: f.customer_name.value,
        phone: f.phone.value, email: f.email.value, address: f.address.value, piece_type: f.piece_type.value,
        metal: f.metal.value, description: f.description.value, agreed_price: f.agreed_price.value, deposit: f.deposit.value,
        payment_method: f.payment_method.value, estimated_cost: f.estimated_cost.value, notes: f.notes.value,
        ...(f.handover.value === 'courier' ? { handover: 'Courier', governorate: f.governorate.value, city: f.city.value,
          address: f.street.value || f.address.value } : { handover: 'In person' }),
      });
      const c = await res.json();
      await renderCustom(panel, session, null, `Custom order <strong>${escapeHtml(c.reference)}</strong> recorded for
        ${escapeHtml(c.customer_name)}: ${money(c.still_to_pay)} still to pay on delivery.
        ${c.receipt_emailed ? `A deposit receipt was emailed to ${escapeHtml(c.receipt_emailed)}.` : 'No email was sent.'}`);
      panel.querySelector('.custom-admin').scrollIntoView({ block: 'start' });
    } catch (err) {
      formMessage(form, err.message);
      send.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- owner: Zoho
// Connect Zoho once; after that the website copies sales, payments and stock into Zoho every 10 minutes.
const ZOHO_RESULT = {
  connected: 'Zoho is connected. Your pieces, sales and stock will appear in Zoho within 10 minutes.',
  cancelled: 'Zoho was not connected (you did not click Accept). You can try again.',
  expired: 'That took too long. Please click Connect Zoho again.',
  'no-organization': 'Zoho found no organisation on this account. Finish setting up Zoho Inventory first.',
  failed: 'Zoho could not be connected. Check the two Zoho secrets in Supabase and try again.',
};

async function renderZoho(panel, session) {
  const call = async (action) => {
    const { data: { session: current } } = await client.auth.getSession();
    const res = await fetch(apiUrl('zoho-connect'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${(current || session).access_token}` },
      body: JSON.stringify({ action }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Something went wrong.');
    return body;
  };
  const result = new URLSearchParams(location.search).get('zoho');
  if (result) history.replaceState(null, '', `${location.pathname}#zoho`);
  panel.innerHTML = '<div class="auth-card"><p class="field-note">Checking Zoho…</p></div>';
  let status;
  try {
    status = await call('status');
  } catch (err) {
    panel.innerHTML = `<div class="auth-card"><p class="form-msg form-error">${escapeHtml(err.message)}</p></div>`;
    return;
  }
  const when = (t) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  panel.innerHTML = `<div class="auth-card zoho-card">
      <h3>Zoho Inventory &amp; Books</h3>
      ${result && ZOHO_RESULT[result] ? `<p class="zoho-result">${ZOHO_RESULT[result]}</p>` : ''}
      ${status.connected
        ? `<p class="field-note">Connected to <strong>${escapeHtml(status.organization || 'Zoho')}</strong>${status.organization_id ? ` (no. ${escapeHtml(status.organization_id)})` : ''}. Every 10 minutes the
            website sends Zoho its new sales (as invoices numbered like your orders), payments, cancellations and stock.
            Keep recording sales here; Zoho follows.</p>
           <p class="field-note">${status.last_sync_at ? `Last copy: ${when(status.last_sync_at)}.` : 'The first copy runs within 10 minutes.'}
            ${status.sync_from ? `Sales from ${escapeHtml(status.sync_from)} on are sent.` : ''}</p>
           ${status.last_error ? `<p class="form-msg form-error">Last problem: ${escapeHtml(status.last_error)}</p>` : ''}`
        : `<p class="field-note">${status.keys_added
            ? 'Click the button, sign in to Zoho if asked, and click <strong>Accept</strong>. You come back here once it is connected.'
            : 'First add the <strong>ZOHO_CLIENT_ID</strong> and <strong>ZOHO_CLIENT_SECRET</strong> secrets in Supabase (see STORE-SETUP.md).'}</p>`}
      ${status.connected && status.organizations && status.organizations.length > 1 ? `<div class="zoho-org">
        <h4>Which Zoho organisation?</h4>
        <p class="field-note">Your Zoho login has ${status.organizations.length} organisations. Choose the one you use in
          Zoho Books (its number is in the Zoho address, e.g. books.zoho.com/app/<strong>920531339</strong>).</p>
        <div class="zoho-org-row"><select class="zoho-org-select" aria-label="Zoho organisation">
          ${status.organizations.map((o) => `<option value="${escapeHtml(o.id)}"${o.id === status.organization_id ? ' selected' : ''}>${escapeHtml(o.name)} (no. ${escapeHtml(o.id)})</option>`).join('')}
        </select><button type="button" class="btn btn-outline zoho-org-btn">Use This One</button></div>
      </div>` : ''}
      ${status.connected ? `<div class="zoho-import">
        <h4>Your workbook in Zoho</h4>
        ${status.import_finished_at
          ? `<p class="field-note">Imported on ${when(status.import_finished_at)}. ${escapeHtml(status.import_summary || '')}</p>`
          : status.import_requested_at
            ? '<p class="field-note">Importing&hellip; it is done in portions every 10 minutes (Zoho limits how fast it can be filled). You will get an email when it is finished.</p>'
            : `<p class="field-note">Copies your workbook's customers, suppliers, past sales (S001&hellip; with their payments), expenses
                and your starting capital into Zoho, once. Nothing is added twice. Click <strong>Connect Again</strong> first if you
                connected before 26 November, so the website may also use Zoho Books.</p>
               <button type="button" class="btn btn-primary zoho-import-btn">Import My Workbook</button>`}
      </div>` : ''}
      <p class="form-msg form-error" role="alert"></p>
      <button type="button" class="btn ${status.connected ? 'btn-outline' : 'btn-primary'} zoho-connect"${status.keys_added ? '' : ' disabled'}>
        ${status.connected ? 'Connect Again' : 'Connect Zoho'}</button>
    </div>`;
  const orgBtn = panel.querySelector('.zoho-org-btn');
  if (orgBtn) orgBtn.addEventListener('click', async () => {
    const id = panel.querySelector('.zoho-org-select').value;
    if (id === status.organization_id) return;
    if (!confirm('Use this Zoho organisation from now on? The website will fill it from the start.')) return;
    orgBtn.disabled = true;
    try {
      const { data: { session: current } } = await client.auth.getSession();
      const res = await fetch(apiUrl('zoho-connect'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${(current || session).access_token}` },
        body: JSON.stringify({ action: 'organization', organization_id: id }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not change it.');
      await renderZoho(panel, session);
    } catch (err) {
      panel.querySelector('.form-msg').textContent = err.message;
      orgBtn.disabled = false;
    }
  });
  const importBtn = panel.querySelector('.zoho-import-btn');
  if (importBtn) importBtn.addEventListener('click', async () => {
    importBtn.disabled = true;
    try {
      await call('import');
      await renderZoho(panel, session);
    } catch (err) {
      panel.querySelector('.form-msg').textContent = err.message;
      importBtn.disabled = false;
    }
  });
  const btn = panel.querySelector('.zoho-connect');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      location.href = (await call('start')).url;
    } catch (err) {
      panel.querySelector('.form-msg').textContent = err.message;
      btn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- owner: workbook backup
async function isOwner(session) {
  try {
    const res = await fetch(`${apiUrl('export-sales')}?check=1`, { headers: { authorization: `Bearer ${session.access_token}` } });
    return res.ok && (await res.json()).owner === true;
  } catch {
    return false;
  }
}

function renderWorkbook(panel, session) {
  panel.innerHTML = `<form class="auth-card workbook-form" novalidate>
      <h3>Download for Your Workbook</h3>
      <p class="field-note">One Excel file with two tabs laid out like your workbook: <strong>Sales</strong> (website orders
        and the sales you record here, one row per piece) and <strong>Customers</strong>. Cancelled orders are left out.
        Leave the dates empty to get everything.</p>
      <div class="form-grid">
        ${field('from', 'From (order date)', 'type="date"')}
        ${field('to', 'To (order date)', 'type="date"')}
      </div>
      <p class="form-msg form-error" role="alert"></p>
      <div class="hero-actions">
        <button type="button" class="btn btn-primary" data-kind="workbook">Download for Workbook</button>
      </div>
      <ol class="field-note workbook-steps">
        <li>Open the file. On its <strong>Sales</strong> tab, copy the rows under the heading row.</li>
        <li>In your workbook, on the Sales tab, click column A of the first empty row.</li>
        <li>Choose Paste Special, then Values, and tick <strong>Skip blanks</strong> so your formulas stay as they are.</li>
        <li>On the file's <strong>Customers</strong> tab, copy only the people who are not on your Customers tab yet, and paste them the same way.</li>
      </ol>
      <p class="field-note">For website orders, Cash Received Now is filled in once the order is marked delivered; before that it shows 0.</p>
    </form>`;
  const form = panel.querySelector('form');
  form.querySelectorAll('[data-kind]').forEach((btn) => btn.addEventListener('click', async () => {
    formMessage(form, '');
    const params = new URLSearchParams(btn.dataset.kind === 'workbook' ? {} : { kind: btn.dataset.kind });
    if (form.elements.from.value) params.set('from', form.elements.from.value);
    if (form.elements.to.value) params.set('to', form.elements.to.value);
    btn.disabled = true;
    try {
      const { data: { session: current } } = await client.auth.getSession();
      const res = await fetch(`${apiUrl('export-sales')}?${params}`, {
        headers: { authorization: `Bearer ${(current || session).access_token}` },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not prepare the download.');
      const name = (res.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'Siaram-workbook.xlsx';
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await res.blob());
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (err) {
      formMessage(form, err.message);
    } finally {
      btn.disabled = false;
    }
  }));
}

// ---------------------------------------------------------------- owner: record a sale
// In-person, Instagram, WhatsApp and event sales. Each becomes an order with the next S number; pieces taken
// from stock come off it, and the sale appears in the workbook download with its channel.
const METALS = [['yellow', 'Yellow gold'], ['rose', 'Rose gold'], ['white', 'White gold']];

async function renderSale(panel, session) {
  const [{ data: products }, { data: stock }, areas] = await Promise.all([
    client.from('products').select('slug, name, price, sizes, sku').order('name'),
    client.rpc('available_stock'),
    deliveryAreas(),
  ]);
  const bySlug = Object.fromEntries((products || []).map((p) => [p.slug, p]));
  const inStock = new Set((stock || []).map((r) => `${r.product_slug}|${r.metal}|${r.size}`));
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Beirut' });
  const options = (list, chosen) => list.map(([v, l]) => `<option value="${escapeHtml(v)}"${v === chosen ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('');

  const line = () => `<div class="sale-line">
      <label class="field"><span>Piece</span><select name="slug"><option value="">Choose a piece</option>
        ${options((products || []).map((p) => [p.slug, p.sku ? `${p.name} (${p.sku})` : p.name]))}</select></label>
      <label class="field"><span>Gold</span><select name="metal">${options(METALS, 'yellow')}</select></label>
      <label class="field sale-size" hidden><span>Size</span><select name="size" disabled><option value="">—</option></select></label>
      <label class="field"><span>Qty</span><input name="quantity" type="number" min="1" max="10" value="1" /></label>
      <label class="field"><span>Price each ($)</span><input name="unit_price" type="number" min="0" step="0.01" /></label>
      <label class="check sale-stock"><input type="checkbox" name="from_stock" checked /> <span>Taken from stock</span></label>
      <button type="button" class="link-btn sale-remove" aria-label="Remove this piece">Remove</button>
    </div>`;

  panel.innerHTML = `<form class="auth-card sale-form" novalidate>
      <h3>Record a Sale</h3>
      <p class="field-note">For sales made in person, on Instagram, on WhatsApp or at an event. The sale gets the next order
        number, pieces taken from stock come off your stock, and it goes into your workbook. If you enter the customer's
        email, they are emailed the receipt and the care and warranty card straight away; you can also download the receipt to send on WhatsApp.</p>
      <p class="field-note">Taking a deposit for a custom piece? Use the <a href="#custom">Custom Orders</a> tab.</p>
      <div class="form-grid">
        ${field('sale_date', 'Date of the sale', `type="date" value="${today}" max="${today}"`)}
        <label class="field"><span>Where was it sold?</span><select name="channel">
          ${options([['In person', 'In person'], ['Instagram', 'Instagram'], ['WhatsApp', 'WhatsApp'], ['Event', 'Event or pop-up'], ['Other', 'Other']], 'In person')}</select></label>
        ${field('customer_name', "Customer's name", 'required maxlength="200"')}
        ${field('phone', 'Phone or WhatsApp (optional)', 'type="tel" maxlength="40"')}
        ${field('email', 'Email (optional, to send the receipt)', 'type="email" maxlength="200"')}
        ${field('address', 'Address (optional)', 'maxlength="300" autocomplete="off"')}
      </div>
      ${handoverFields(areas, { collect: 'the total' })}
      <h4 class="sale-sub">Pieces</h4>
      <div class="sale-lines">${line()}</div>
      <button type="button" class="link-btn sale-add">+ Add another piece</button>
      <div class="form-grid">
        <label class="field"><span>How was it paid?</span><select name="payment_method">
          ${options([['cash', 'Cash'], ['whish', 'Whish'], ['card', 'Card'], ['bank', 'Bank transfer'], ['voucher', 'Gift voucher']], 'cash')}</select></label>
        ${field('voucher_code', 'Gift voucher code (if one was used)', 'maxlength="40" autocomplete="off"')}
        ${field('discount', 'Discount given (optional, e.g. 10%)', 'maxlength="10" inputmode="decimal" autocomplete="off" placeholder="e.g. 10%"')}
      </div>
      <label class="field"><span>Notes (optional)</span><textarea name="notes" rows="2" maxlength="1000"></textarea></label>
      <p class="sale-total"><span class="sale-before" hidden>Full price <s></s> &middot; <span class="sale-off"></span> &middot; </span>Total: <strong>$0.00</strong></p>
      <p class="form-msg form-error" role="alert"></p>
      <button type="submit" class="btn btn-primary">Record Sale</button>
    </form>
    <div class="auth-card past-receipt">
      <h3>Send an Earlier Receipt</h3>
      <p class="field-note">For a sale already recorded: emails the customer its receipt and care and warranty card.</p>
      <div class="form-grid">
        ${field('past_reference', 'Sale number', 'maxlength="10" placeholder="e.g. S018" autocomplete="off"')}
      </div>
      <button type="button" class="btn btn-primary past-continue">Continue</button>
      <p class="form-msg form-error past-msg" role="alert"></p>
    </div>`;

  const past = panel.querySelector('.past-receipt');
  past.querySelector('.past-continue').addEventListener('click', () => {
    const reference = past.querySelector('[name=past_reference]').value.trim().toUpperCase();
    const msg = past.querySelector('.past-msg');
    msg.textContent = /^S\d{3,}$/.test(reference) ? '' : 'Please give a sale number like S018.';
    past.querySelector('.email-receipt-form')?.remove();
    if (!msg.textContent) emailReceiptForm(past, session, reference);
  });

  const form = panel.querySelector('form');
  const lines = form.querySelector('.sale-lines');
  // Sent with the courier: the address goes in the courier's boxes instead.
  form.addEventListener('handover', () => {
    form.elements.address.closest('.field').hidden = form.elements.handover.value === 'courier';
  });
  wireHandover(form, form.elements.channel);
  // "10%", "10" or "12.5 %" -> 10, 10, 12.5; anything else -> null (shown as a problem).
  const percent = () => {
    const s = form.elements.discount.value.replace(/\s+/g, '');
    if (!s) return 0;
    const m = /^(\d+(?:[.,]\d{1,2})?)%?$/.exec(s);
    const n = m ? Number(m[1].replace(',', '.')) : NaN;
    return n >= 0 && n <= 100 ? n : null;
  };
  const total = () => {
    let sum = 0;
    let off = 0;
    const pct = percent() || 0;
    lines.querySelectorAll('.sale-line').forEach((l) => {
      const line = (Number(l.querySelector('[name=unit_price]').value) || 0) * (Number(l.querySelector('[name=quantity]').value) || 0);
      sum += line;
      off += Math.round(line * pct) / 100;
    });
    const before = form.querySelector('.sale-before');
    before.hidden = !(off > 0);
    before.querySelector('s').textContent = money(sum);
    form.querySelector('.sale-off').textContent = `${pct}% off: -${money(off)}`;
    form.querySelector('.sale-total strong').textContent = money(sum - off);
  };
  form.elements.discount.addEventListener('input', total);
  // Choosing a piece fills in its price and sizes, and ticks "Taken from stock" when that version is in stock.
  const refresh = (l, priceToo) => {
    const p = bySlug[l.querySelector('[name=slug]').value];
    const sizeSelect = l.querySelector('[name=size]');
    if (priceToo) {
      l.querySelector('[name=unit_price]').value = p && p.price != null ? Number(p.price) : '';
      sizeSelect.innerHTML = p && p.sizes ? options(p.sizes.map((z) => [z, z])) : '<option value=""></option>';
    }
    // Only rings and bracelets come in sizes; necklaces and earrings are sold in their standard size, so no box.
    sizeSelect.disabled = !(p && p.sizes);
    l.querySelector('.sale-size').hidden = !(p && p.sizes);
    if (p) {
      const key = `${p.slug}|${l.querySelector('[name=metal]').value}|${p.sizes ? sizeSelect.value : ''}`;
      l.querySelector('[name=from_stock]').checked = inStock.has(key);
    }
    total();
  };
  lines.addEventListener('change', (e) => {
    const l = e.target.closest('.sale-line');
    if (['slug', 'metal', 'size'].includes(e.target.name)) refresh(l, e.target.name === 'slug');
    else total();
  });
  lines.addEventListener('input', total);
  lines.addEventListener('click', (e) => {
    if (!e.target.classList.contains('sale-remove')) return;
    if (lines.children.length > 1) e.target.closest('.sale-line').remove();
    total();
  });
  form.querySelector('.sale-add').addEventListener('click', () => {
    lines.insertAdjacentHTML('beforeend', line());
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formMessage(form, '');
    const f = form.elements;
    if (!f.customer_name.value.trim()) return formMessage(form, "Please enter the customer's name.");
    const items = [...lines.querySelectorAll('.sale-line')].map((l) => ({
      slug: l.querySelector('[name=slug]').value, metal: l.querySelector('[name=metal]').value,
      size: l.querySelector('[name=size]').value, quantity: Number(l.querySelector('[name=quantity]').value),
      unit_price: l.querySelector('[name=unit_price]').value, from_stock: l.querySelector('[name=from_stock]').checked,
    }));
    if (items.some((i) => !i.slug)) return formMessage(form, 'Please choose the piece for every line.');
    if (percent() === null) return formMessage(form, 'Please enter the discount as a percentage, like 10%.');
    const courier = courierBody(f);
    if (courier.courier_collects && f.payment_method.value !== 'cash') {
      return formMessage(form, 'When the driver collects the payment, choose Cash under "How was it paid?".');
    }
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      const { data: { session: current } } = await client.auth.getSession();
      const res = await fetch(apiUrl('record-sale'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${(current || session).access_token}` },
        body: JSON.stringify({
          sale_date: f.sale_date.value, channel: f.channel.value, customer_name: f.customer_name.value, phone: f.phone.value,
          email: f.email.value, payment_method: f.payment_method.value, voucher_code: f.voucher_code.value, notes: f.notes.value, items,
          discount: f.discount.value,
          address: f.address.value,
          ...courier,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not record the sale.');
      panel.innerHTML = `<div class="order-done">
          <span class="eyebrow">Sale recorded</span>
          <h2>${escapeHtml(body.reference)}</h2>
          <p>Total ${money(body.total)}${body.discount_amount > 0 ? ` after a ${body.discount_percent}% discount (-${money(body.discount_amount)})` : ''}. ${body.status === 'preparing' ? 'Pieces not taken from stock are marked as being made.' : 'Stock has been updated.'}
            It will be in your workbook within 10 minutes.</p>
          ${body.fulfilment === 'delivery' ? `<p class="sale-courier-note">${body.status === 'ready'
            ? `It is being booked with Wakilni: you will get an email with the tracking number and the label to stick on the box.
               The driver collects ${money(Number(body.courier_collect || 0) + Number(body.delivery_fee || 0))} in cash${Number(body.delivery_fee) > 0 ? `, including the ${money(body.delivery_fee)} delivery fee` : ''}.`
            : 'It will be booked with Wakilni once the piece is made: set the order to <strong>ready</strong> in Supabase then.'}</p>` : ''}
          <p class="sale-receipt-note">${body.receipt_emailed
            ? `The receipt and the care and warranty card were emailed to ${escapeHtml(body.receipt_emailed)}.`
            : 'No email was sent. Download the receipt to send it on WhatsApp.'}</p>
          <p class="form-msg form-error" role="alert"></p>
          <div class="sale-done-actions">
            <button type="button" class="btn btn-primary sale-receipt">Download Receipt (PDF)</button>
            <button type="button" class="btn btn-outline sale-again">Record Another Sale</button>
          </div>
        </div>`;
      panel.querySelector('.sale-again').addEventListener('click', () => renderSale(panel, session));
      const receiptBtn = panel.querySelector('.sale-receipt');
      receiptBtn.addEventListener('click', async () => {
        const msg = panel.querySelector('.form-msg');
        msg.textContent = '';
        receiptBtn.disabled = true;
        try {
          const { data: { session: now } } = await client.auth.getSession();
          const r = await fetch(`${apiUrl('record-sale')}?receipt=${encodeURIComponent(body.reference)}`, {
            headers: { authorization: `Bearer ${(now || session).access_token}` },
          });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not prepare the receipt.');
          const link = document.createElement('a');
          link.href = URL.createObjectURL(await r.blob());
          link.download = `Siaram-receipt-${body.reference}.pdf`;
          document.body.append(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        } catch (err) {
          msg.textContent = err.message;
        } finally {
          receiptBtn.disabled = false;
        }
      });
    } catch (err) {
      formMessage(form, err.message);
      button.disabled = false;
    }
  });
}
