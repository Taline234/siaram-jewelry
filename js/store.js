// Online store: shared code for every page (cart, header icons, prices, wishlist).
// Does nothing until js/store-config.js is filled in.

const config = window.SIARAM_STORE || {};
export const storeEnabled = Boolean(config.supabaseUrl && config.supabaseAnonKey);

// The store's server functions (placing orders, vouchers, ...) run on Supabase.
export const apiUrl = (name) => `${config.supabaseUrl}/functions/v1/${name}`;

let clientPromise = null;
export function getClient() {
  if (!storeEnabled) return Promise.resolve(null);
  clientPromise ||= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm')
    .then(({ createClient }) => createClient(config.supabaseUrl, config.supabaseAnonKey));
  return clientPromise;
}

export async function getSession() {
  const client = await getClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session;
}

// ---------------------------------------------------------------- helpers
export const money = (value) => `$${Number(value || 0).toFixed(2)}`;
export const productPage = (slug) => `product-${slug}.html`;

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function storageGet(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode); the cart lasts for this page only */
  }
}

let productsPromise = null;
export async function loadProducts() {
  const client = await getClient();
  if (!client) return {};
  productsPromise ||= client.from('products').select('slug, name, category, price, available, image')
    .then(({ data, error }) => {
      if (error) throw error;
      return Object.fromEntries((data || []).map((p) => [p.slug, p]));
    });
  return productsPromise;
}

export const purchasable = (product) => Boolean(product && product.available && product.price !== null);

// How many of each piece, metal and size are ready to ship (a Map of line key to quantity). A line is in
// stock only if there are enough for its quantity; otherwise the whole line is made to order, as the
// database decides when the order is placed.
let stockPromise = null;
export async function loadStock() {
  const client = await getClient();
  if (!client) return new Map();
  stockPromise ||= client.rpc('available_stock').then(({ data, error }) => {
    if (error) throw error;
    // Before the database update that adds quantity, treat a listed piece as having enough.
    return new Map((data || []).map((s) => [`${s.product_slug}|${s.metal}|${s.size}`, s.quantity ?? Infinity]));
  });
  return stockPromise;
}

// How many of a cart line are in stock and how many are made to order (e.g. 1 in stock + 1 made to order).
// A piece with a different stone or pearl is always made to order.
export function stockSplit(stock, item) {
  const qty = item.quantity || 1;
  const ready = item.stone ? 0 : Math.min(stock.get(stockKey(item)) || 0, qty);
  return { ready, made: qty - ready };
}
export const inStock = (stock, item) => stockSplit(stock, item).made === 0;

// Valentine's Day: the last day to order so a piece arrives in time, shown only in the weeks before it.
// Made to order: 3 weeks before 14 February (Valentine's is busy, so the longest making time), shown from 2 January. In stock: 4 business days before the last
// weekday on or before 14 February, shown from the day after the made-to-order date.
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function valentineNote(madeToOrder, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const vday = new Date(today.getFullYear() + (today.getMonth() > 1 ? 1 : 0), 1, 14);
  const madeBy = new Date(vday);
  madeBy.setDate(madeBy.getDate() - 21);
  const arrive = new Date(vday);
  while (arrive.getDay() === 0 || arrive.getDay() === 6) arrive.setDate(arrive.getDate() - 1);
  const readyBy = new Date(arrive);
  for (let n = 0; n < 4;) {
    readyBy.setDate(readyBy.getDate() - 1);
    if (readyBy.getDay() !== 0 && readyBy.getDay() !== 6) n += 1;
  }
  const label = (d) => `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${d.getMonth() === 0 ? 'January' : 'February'}`;
  const from = madeToOrder ? new Date(vday.getFullYear(), 0, 2) : new Date(madeBy.getTime() + 86400000);
  const by = madeToOrder ? madeBy : readyBy;
  if (today < from || today > by) return '';
  return `<span class="availability-note valentine-note">For Valentine&rsquo;s Day, order by ${label(by)}.</span>`;
}

const READY = 'In stock &middot; delivered in 2&ndash;4 business days, or free pick-up';
const MADE = 'Made to order &middot; usually ready in 7&ndash;10 days (up to 2&ndash;3 weeks in busy seasons), 50% deposit by Whish, final sale';

// In the cart, a line that is only partly in stock also offers to order just the pieces in stock
// (cart.js handles the .order-ready button).
export function availabilityHtml(stock, item, { choice = false } = {}) {
  const { ready, made } = stockSplit(stock, item);
  if (!made) return `<span class="availability in-stock">${READY}</span>${valentineNote(false)}`;
  if (!ready) return `<span class="availability made-to-order">${MADE}</span>${valentineNote(true)}`;
  return `<span class="availability made-to-order">${ready} in stock + ${made} made to order</span>
    <span class="availability-note">The ${made === 1 ? 'piece' : `${made} pieces`} made to order ${made === 1 ? 'is' : 'are'} usually ready in 7&ndash;10 days, up to 2&ndash;3 weeks in busy seasons
      (50% deposit by Whish, final sale), and your whole order is delivered or ready to pick up together once everything is
      ready.${choice ? ` Happy to wait? Keep ${item.quantity}. Or <button type="button" class="link-btn order-ready">only order the
      ${ready} in stock</button> to receive ${ready === 1 ? 'it' : 'them'} in 2&ndash;4 business days.` : ''}</span>${valentineNote(true)}`;
}

// ---------------------------------------------------------------- cart
const CART_KEY = 'siaram-cart';
let memoryCart = null;

export function getCart() {
  memoryCart ||= storageGet(CART_KEY, []);
  return memoryCart
    .filter((i) => i && typeof i.slug === 'string' && i.quantity > 0)
    .map((i) => ({ metal: 'yellow', size: '', stone: '', ...i, quantity: Math.min(i.quantity, 3) }));
}

// One cart line per piece, metal, size and stone choice; stock is kept per piece, metal and size.
const stockKey = (i) => `${i.slug}|${i.metal || 'yellow'}|${i.size || ''}`;
export const lineKey = (i) => `${stockKey(i)}|${i.stone || ''}`;

// The different stone or pearl chosen on the product page, e.g. "black zircon, blue freshwater pearls".
export const stoneLabel = (stone) => (stone ? `Made with ${stone} (to be confirmed)` : '');

export const METALS = { yellow: '18k yellow gold', rose: '18k rose gold', white: '18k white gold' };

// "18k rose gold · EU 54", for the cart and checkout.
export function optionsLabel(i) {
  const parts = [METALS[i.metal] || METALS.yellow];
  if (i.size) parts.push(i.size);
  if (i.stone) parts.push(stoneLabel(i.stone));
  return parts.map(escapeHtml).join(' &middot; ');
}

export function setCart(items) {
  memoryCart = items.filter((i) => i.quantity > 0);
  if (memoryCart.length) {
    storageSet(CART_KEY, memoryCart);
  } else {
    try {
      localStorage.removeItem(CART_KEY);
    } catch {
      /* storage unavailable */
    }
  }
  document.dispatchEvent(new CustomEvent('cart:change'));
}

export function addToCart(slug, quantity = 1, options = {}) {
  const cart = getCart();
  const item = { slug, metal: options.metal || 'yellow', size: options.size || '', stone: options.stone || '' };
  const line = cart.find((i) => lineKey(i) === lineKey(item));
  if (line) line.quantity = Math.min(line.quantity + quantity, 3);
  else cart.push({ ...item, quantity: Math.min(quantity, 3) });
  setCart(cart);
}

export const cartCount = () => getCart().reduce((n, i) => n + i.quantity, 0);

// ---------------------------------------------------------------- UI bits
export function toast(html) {
  let el = document.querySelector('.store-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'store-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 3500);
}

const ICONS = {
  account: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
  bag: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  heart: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
};

function addHeaderLinks() {
  const cta = document.querySelector('.nav-cta');
  if (cta && !cta.querySelector('.nav-store')) {
    cta.insertAdjacentHTML('afterbegin', `<div class="nav-store">
      <a href="account.html" class="nav-icon" aria-label="My account">${ICONS.account}</a>
      <a href="cart.html" class="nav-icon" aria-label="Cart">${ICONS.bag}<span class="cart-count" hidden></span></a>
    </div>`);
  }
  const mobile = document.querySelector('.mobile-menu');
  if (mobile && !mobile.querySelector('[href="cart.html"]')) {
    mobile.insertAdjacentHTML('beforeend', '<a href="account.html">My Account</a><a href="cart.html">Cart</a>');
  }
  const update = () => {
    const n = cartCount();
    document.querySelectorAll('.cart-count').forEach((el) => {
      el.textContent = n;
      el.hidden = n === 0;
    });
  };
  update();
  document.addEventListener('cart:change', update);
}

async function fillPrices(products) {
  document.querySelectorAll('[data-price-for]').forEach((el) => {
    const product = products[el.dataset.priceFor];
    if (!product) return;
    // The database price wins over the catalogue price printed in the page.
    if (product.price !== null) el.textContent = money(product.price);
    else el.textContent = el.classList.contains('product-price') ? 'Price on request' : '';
    el.closest('.product-card')?.setAttribute('data-price', product.price ?? '');
  });
}

// Shop filter "In stock": the gold colours each card is in stock in (data-stock="yellow rose"), then the shop
// filters are applied again (js/script.js listens for "shop:data").
async function tagCardStock() {
  const cards = document.querySelectorAll('.product-card[data-category]');
  if (!cards.length) return;
  const stock = await loadStock().catch(() => new Map());
  cards.forEach((card) => {
    const slug = card.querySelector('[data-price-for]')?.dataset.priceFor;
    const metals = ['yellow', 'rose', 'white'].filter((m) =>
      [...stock].some(([key, qty]) => key.startsWith(`${slug}|${m}|`) && qty > 0));
    card.dataset.stock = metals.join(' ');
  });
}

async function wishlistButton(slug) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-outline wishlist-btn';
  const render = (saved) => {
    button.innerHTML = `${ICONS.heart}<span>${saved ? 'Saved to Wishlist' : 'Add to Wishlist'}</span>`;
    button.classList.toggle('saved', saved);
    button.setAttribute('aria-pressed', String(saved));
  };
  render(false);

  const client = await getClient();
  const session = await getSession();
  let saved = false;
  if (session) {
    const { data } = await client.from('wishlist').select('product_slug').eq('product_slug', slug);
    saved = Boolean(data && data.length);
    render(saved);
  }
  button.addEventListener('click', async () => {
    if (!session) {
      location.href = `account.html?next=${encodeURIComponent(location.pathname.split('/').pop())}`;
      return;
    }
    button.disabled = true;
    const { error } = saved
      ? await client.from('wishlist').delete().eq('product_slug', slug)
      : await client.from('wishlist').insert({ product_slug: slug });
    button.disabled = false;
    if (error) return toast('Sorry, the wishlist could not be updated.');
    saved = !saved;
    render(saved);
  });
  return button;
}

async function setupBuyBox(products) {
  const box = document.querySelector('.product-buy[data-slug]');
  if (!box) return;
  const slug = box.dataset.slug;
  const product = products[slug];

  if (purchasable(product)) {
    const options = Array.from({ length: 3 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    box.innerHTML = `<label class="qty-label">Quantity <select class="qty-select" aria-label="Quantity">${options}</select></label>
      <button type="button" class="btn btn-primary add-to-cart">Add to Cart</button>`;
    box.querySelector('.add-to-cart').addEventListener('click', () => {
      const options = document.querySelector('.product-options');
      const metal = options?.querySelector('[name=metal]:checked')?.value || 'yellow';
      const size = options?.querySelector('.size-select');
      if (size && !size.value) {
        size.classList.add('invalid');
        size.focus();
        // 'Ring size' or 'Length' (bracelets, necklaces, anklets), as labelled on the product page.
        const what = (document.querySelector('label[for=size-select]')?.textContent || 'size').trim().toLowerCase();
        toast(`Please choose a ${escapeHtml(what)} first.`);
        return;
      }
      addToCart(slug, Number(box.querySelector('.qty-select').value), { metal, size: size ? size.value : '', stone: altStone(options) });
      toast(`Added to your cart &middot; <a href="cart.html">View cart</a>`);
    });
    // Once the piece can be bought online, Add to Cart replaces the email enquiry;
    // WhatsApp stays as a secondary option for sizing questions.
    document.querySelectorAll('.product-actions a[href^="mailto:"]').forEach((a) => a.remove());
    document.querySelectorAll('.product-actions .btn-primary').forEach((b) => {
      b.classList.replace('btn-primary', 'btn-outline');
    });
  }
  box.appendChild(await wishlistButton(slug));
  box.hidden = false;
  if (purchasable(product)) await showAvailability(slug);
}

// The different stone and/or pearl chosen on a piece's page ('' when it is made as shown).
export const altStone = (options) => [...(options?.querySelectorAll('.alt-stone-select') || [])]
  .map((s) => s.value).filter(Boolean).join(', ');

// "In stock" or "Made to order" for the metal, size and stone chosen on a piece's page.
async function showAvailability(slug) {
  const options = document.querySelector('.product-options');
  if (!options) return;
  let stock;
  try {
    stock = await loadStock();
  } catch {
    return;
  }
  const status = document.createElement('p');
  status.className = 'stock-status';
  status.setAttribute('aria-live', 'polite');
  options.querySelector('.made-to-order-note')?.before(status);
  const update = () => {
    const metal = options.querySelector('[name=metal]:checked')?.value || 'yellow';
    const size = options.querySelector('.size-select');
    const quantity = Number(document.querySelector('.product-buy .qty-select')?.value) || 1;
    status.hidden = Boolean(size && !size.value);
    if (!status.hidden) status.innerHTML = availabilityHtml(stock, { slug, metal, size: size ? size.value : '', stone: altStone(options), quantity });
  };
  options.addEventListener('change', update);
  document.querySelector('.product-buy .qty-select')?.addEventListener('change', update);
  update();
}

// Product cards (shop, home, "you may also like"): Add to Cart instead of Enquire by Email.
function setupCardButtons(products) {
  document.querySelectorAll('.product-card').forEach((card) => {
    const slug = card.querySelector('[data-price-for]')?.dataset.priceFor;
    const enquire = card.querySelector('.btn-contact');
    if (!enquire || !purchasable(products[slug])) return;
    // Rings and bracelets need a size, which is chosen on the piece's own page.
    if (['rings', 'bracelets'].includes(card.dataset.category)) {
      const link = document.createElement('a');
      link.className = 'btn btn-contact card-add';
      link.href = productPage(slug);
      link.textContent = 'Choose Size';
      enquire.replaceWith(link);
      return;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-contact card-add';
    button.textContent = 'Add to Cart';
    button.addEventListener('click', () => {
      addToCart(slug, 1);
      toast(`Added to your cart &middot; <a href="cart.html">View cart</a>`);
    });
    enquire.replaceWith(button);
  });
}

// The first-order offer pop-up remembers here that the visitor signed up or closed it.
const OFFER_KEY = 'siaram-offer-popup';
const OFFER_PAUSE_DAYS = 14;

function offerState() {
  try { return localStorage.getItem(OFFER_KEY) || ''; } catch { return ''; }
}
function setOfferState(value) {
  try { localStorage.setItem(OFFER_KEY, value); } catch { /* private mode: show again next time */ }
}

// Saves a mailing-list sign-up and sends the welcome email (with the first-order code
// and an unsubscribe link). Returns the server's status, or throws a message for the visitor.
async function subscribe(email, source, website) {
  const res = await fetch(apiUrl('newsletter-subscribe'), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, source, website }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(/valid email/.test(data.error || '') ? 'Please enter a valid email address.'
      : 'Sorry, something went wrong. Please try again.');
  }
  setOfferState('subscribed');
  return data.status;
}

// Wires a sign-up form (footer, home page or pop-up). onDone runs after a successful sign-up.
function wireSignupForm(form, source, onDone) {
  const msg = form.querySelector('.newsletter-msg');
  const button = form.querySelector('button[type=submit]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.elements.website.value) return; // spam trap
    const email = form.elements.email;
    if (!email.value.trim() || !email.checkValidity()) {
      msg.textContent = 'Please enter a valid email address.';
      email.focus();
      return;
    }
    button.disabled = true;
    msg.textContent = '';
    try {
      const status = await subscribe(email.value.trim(), source(), form.elements.website.value);
      msg.textContent = status === 'already' ? "You're already on our list. Thank you!"
        : "Thank you! You're on the list. We've emailed you a welcome note with your 10% code.";
      form.reset();
      onDone?.(status);
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });
}

const pageName = () => location.pathname.split('/').pop() || 'index.html';

// Footer mailing-list form, on every page. Signing up is separate from buying or having an account.
function setupNewsletter() {
  document.querySelectorAll('.newsletter-form').forEach((form) => wireSignupForm(form, pageName));
}

// "10% off your first order" pop-up. It appears once, a little after the visitor arrives
// (or starts scrolling), and not on the cart, checkout, account or unsubscribe pages.
// After a sign-up it never comes back; after it is closed it waits OFFER_PAUSE_DAYS days.
function setupOfferPopup() {
  if (['cart.html', 'checkout.html', 'account.html', 'unsubscribe.html', '404.html'].includes(pageName())) return;
  if (typeof HTMLDialogElement === 'undefined') return;
  const state = offerState();
  if (state === 'subscribed') return;
  const closedAt = Number(state.replace(/^closed:/, ''));
  if (closedAt && Date.now() - closedAt < OFFER_PAUSE_DAYS * 86400000) return;

  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    window.removeEventListener('scroll', onScroll);
    clearTimeout(timer);
    // Wait if another window (a size guide, a stone picker) is open.
    if (document.querySelector('dialog[open]') || offerState() === 'subscribed') return;
    const dialog = document.createElement('dialog');
    dialog.className = 'offer-dialog';
    dialog.setAttribute('aria-labelledby', 'offer-title');
    dialog.innerHTML = `
      <button type="button" class="offer-close" aria-label="Close">&times;</button>
      <p class="offer-kicker">Welcome to Siaram</p>
      <h2 id="offer-title">10% off your first order</h2>
      <p class="offer-text">Join our mailing list and we'll email you a code for 10% off the jewelry in your first order, valid for 30 days. For first orders only. You'll also be the first to see new collections.</p>
      <form class="newsletter-form offer-form" novalidate>
        <label class="sr-only" for="offer-email">Email address</label>
        <input id="offer-email" type="email" name="email" required autocomplete="email" placeholder="Your email address" />
        <input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <button class="btn btn-primary" type="submit">Email me my code</button>
        <p class="newsletter-msg" role="status" aria-live="polite"></p>
        <p class="offer-consent">By subscribing, you agree to receive marketing emails from Siaram Jewelry. Unsubscribe at any time. Read our <a href="privacy.html">Privacy Policy</a>.</p>
      </form>
      <button type="button" class="link-btn offer-no">No thanks</button>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    wireSignupForm(form, () => `popup:${pageName()}`, () => {
      form.querySelector('input[type=email]').hidden = true;
      form.querySelector('button[type=submit]').hidden = true;
      dialog.querySelector('.offer-no').textContent = 'Close';
    });
    const close = () => dialog.close();
    dialog.querySelector('.offer-close').addEventListener('click', close);
    dialog.querySelector('.offer-no').addEventListener('click', close);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); }); // click outside
    dialog.addEventListener('close', () => {
      if (offerState() !== 'subscribed') setOfferState(`closed:${Date.now()}`);
      dialog.remove();
    });
    dialog.showModal();
  };
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max > 0 && scrollY / max > 0.4) show();
  };
  const timer = setTimeout(show, 12000);
  window.addEventListener('scroll', onScroll, { passive: true });
}

// Keeps the 12/24-month inactivity clock fresh while a customer uses the site.
async function recordActivity() {
  const session = await getSession();
  if (!session) return;
  const last = storageGet('siaram-last-active', 0);
  if (Date.now() - last < 12 * 60 * 60 * 1000) return;
  const client = await getClient();
  const { error } = await client.rpc('touch_activity');
  if (!error) storageSet('siaram-last-active', Date.now());
}

// If prices and stock cannot be loaded, say so (with a way to try again) instead of leaving the page half-ready.
function showLoadError() {
  document.documentElement.classList.add('store-failed');
  const where = document.querySelector('.product-buy[data-slug]');
  if (!where || document.querySelector('.store-load-error')) return;
  const note = document.createElement('p');
  note.className = 'store-load-error form-error';
  note.setAttribute('role', 'alert');
  note.innerHTML = 'Prices and ordering could not load. <button type="button" class="link-btn">Try again</button>, or enquire by email below.';
  note.querySelector('button').addEventListener('click', () => location.reload());
  where.before(note);
}

async function init() {
  const ready = () => document.documentElement.classList.remove('store-pending');
  if (!storeEnabled) { ready(); return; }
  document.documentElement.classList.add('store-on');
  addHeaderLinks();
  setupNewsletter();
  setupOfferPopup();
  try {
    const products = await loadProducts();
    await fillPrices(products);
    setupCardButtons(products);
    // The shop filters use the live prices and stock (js/script.js listens for "shop:data").
    tagCardStock().then(() => document.dispatchEvent(new Event('shop:data')));
    await setupBuyBox(products);
  } catch (err) {
    console.error('Store failed to load', err);
    showLoadError();
  }
  ready();
  recordActivity().catch(() => {});
}

init();
