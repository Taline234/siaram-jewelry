// Cart page.
import {
  availabilityHtml, escapeHtml, getCart, lineKey, loadProducts, loadStock, money, optionsLabel, productPage, purchasable, setCart, stockSplit,
  storeEnabled,
} from './store.js';

const root = document.getElementById('store-root');

function render(products, stock) {
  const cart = getCart();
  if (!cart.length) {
    root.innerHTML = `<div class="store-empty">
      <p>Your cart is empty.</p>
      <a href="shop.html" class="btn btn-primary">Shop the Collection</a></div>`;
    return;
  }

  let subtotal = 0;
  let blocked = false;
  const rows = cart.map((line) => {
    const p = products[line.slug];
    const ok = purchasable(p);
    if (ok) subtotal += p.price * line.quantity;
    else blocked = true;
    const options = Array.from({ length: 3 }, (_, i) =>
      `<option value="${i + 1}"${i + 1 === line.quantity ? ' selected' : ''}>${i + 1}</option>`).join('');
    return `<div class="cart-line" data-key="${escapeHtml(lineKey(line))}">
      <a href="${productPage(line.slug)}" class="cart-thumb">${p && p.image ? `<img src="${escapeHtml(p.image)}" alt="" />` : ''}</a>
      <div class="cart-info">
        <a href="${productPage(line.slug)}" class="cart-name">${escapeHtml(p ? p.name : line.slug)}</a>
        <span class="cart-options">${optionsLabel(line)}</span>
        ${ok ? availabilityHtml(stock, line, { choice: true }) : ''}
        ${ok ? `<span class="cart-unit">${money(p.price)} each</span>`
             : '<span class="form-error">No longer available online &mdash; please remove it.</span>'}
      </div>
      <label class="qty-label"><span class="sr-only">Quantity</span><select class="qty-select" aria-label="Quantity">${options}</select></label>
      <span class="cart-total">${ok ? money(p.price * line.quantity) : '&mdash;'}</span>
      <button type="button" class="link-btn cart-remove">Remove</button>
    </div>`;
  }).join('');

  root.innerHTML = `<div class="cart-layout">
    <div class="cart-lines">${rows}</div>
    <aside class="summary-box">
      <h2>Order Summary</h2>
      <div class="summary-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      <p class="summary-note">Delivery and any gift voucher are added at checkout.</p>
      ${blocked ? '<p class="form-error">Remove unavailable items to continue.</p>' : ''}
      <a href="checkout.html" class="btn btn-primary btn-block${blocked ? ' disabled' : ''}"
         ${blocked ? 'aria-disabled="true" tabindex="-1"' : ''}>Checkout</a>
      <a href="shop.html" class="link-btn summary-continue">Continue shopping</a>
    </aside></div>`;

  root.querySelectorAll('.cart-line').forEach((el) => {
    const key = el.dataset.key;
    el.querySelector('.qty-select').addEventListener('change', (e) => {
      setCart(getCart().map((i) => (lineKey(i) === key ? { ...i, quantity: Number(e.target.value) } : i)));
      render(products, stock);
    });
    // "Only order the 1 in stock": keep just the pieces in stock, delivered in 2-4 business days.
    el.querySelector('.order-ready')?.addEventListener('click', () => {
      setCart(getCart().map((i) => (lineKey(i) === key ? { ...i, quantity: stockSplit(stock, i).ready } : i)));
      render(products, stock);
    });
    el.querySelector('.cart-remove').addEventListener('click', () => {
      setCart(getCart().filter((i) => lineKey(i) !== key));
      render(products, stock);
    });
  });
}

if (storeEnabled) {
  // Stock labels are a bonus: the cart still works if they cannot be loaded.
  Promise.all([loadProducts(), loadStock().catch(() => new Map())]).then(([products, stock]) => render(products, stock)).catch(() => {
    root.innerHTML = `<div class="store-empty" role="alert"><p>Sorry, your bag could not be loaded. Please check your connection and try again.</p>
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
