// Mobile nav toggle
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.querySelector('.mobile-menu');
  if (toggle && menu) {
    // aria-expanded tells screen readers whether the phone menu is open.
    const setOpen = (open) => { menu.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  }

  // Reveal on scroll
  const revealEls = document.querySelectorAll('.reveal, .product-card');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );
  revealEls.forEach((el) => observer.observe(el));

  // Shop filter: by type and by collection; #<collection> in the URL preselects one
  const filterBtns = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.product-card[data-category]');
  const intro = document.querySelector('.collection-intro');
  const introData = document.getElementById('collection-intros');
  const intros = introData ? JSON.parse(introData.textContent) : {};
  const active = { category: 'all', collection: 'all' };
  // Price, stone, gold colour, in stock and sorting (shop page). Prices and stock come from the store (store.js).
  const refine = {};
  document.querySelectorAll('[data-refine]').forEach((el) => { refine[el.dataset.refine] = el; });
  const grid = document.querySelector('.shop-products .product-grid');
  const featured = [...cards];
  const applyFilter = () => {
    filterBtns.forEach((b) => b.classList.toggle('active', active[b.dataset.group || 'category'] === b.dataset.filter));
    // "400-500", "600-" (and over) or "" (all prices).
    const [lo = '', hi = ''] = (refine.price?.value || '').split('-');
    const min = lo === '' ? null : Number(lo);
    const max = hi === '' ? null : Number(hi);
    const stone = refine.stone?.value || '';
    const metal = refine.metal?.value || 'yellow';
    const inStockOnly = refine.stock?.value === 'in';
    let shown = 0;
    cards.forEach((card) => {
      const price = card.dataset.price === '' ? null : Number(card.dataset.price);
      const show = (active.category === 'all' || card.dataset.category === active.category)
        && (active.collection === 'all' || card.dataset.collection === active.collection)
        && (min === null || (price !== null && price >= min))
        && (max === null || (price !== null && price < max))
        && (!stone || (card.dataset.stones || '').split(' ').includes(stone))
        && (!inStockOnly || (card.dataset.stock || '').split(' ').includes(metal));
      card.style.display = show ? '' : 'none';
      if (show) shown += 1;
      // The piece's page opens with the chosen gold colour.
      card.querySelectorAll('a[href^="product-"]').forEach((a) => {
        const url = new URL(a.getAttribute('href'), location.href);
        if (metal === 'yellow') url.searchParams.delete('metal'); else url.searchParams.set('metal', metal);
        a.setAttribute('href', url.pathname.split('/').pop() + url.search);
      });
    });
    if (grid && refine.sort) {
      const order = refine.sort.value;
      const priceOf = (c) => (c.dataset.price === '' ? Infinity : Number(c.dataset.price));
      const sorted = order ? [...featured].sort((a, b) => (order === 'asc' ? priceOf(a) - priceOf(b) : priceOf(b) - priceOf(a))) : featured;
      sorted.forEach((c) => grid.appendChild(c));
    }
    const note = document.querySelector('.refine-note');
    if (note) note.hidden = metal === 'yellow';
    const empty = document.querySelector('.refine-empty');
    if (empty) empty.hidden = shown > 0;
    if (intro) intro.textContent = intros[active.collection] || '';
  };
  Object.values(refine).forEach((el) => el.addEventListener('change', applyFilter));
  document.querySelector('.refine-clear')?.addEventListener('click', () => {
    Object.values(refine).forEach((el) => { el.selectedIndex = 0; });
    active.category = 'all';
    active.collection = 'all';
    applyFilter();
  });
  document.addEventListener('shop:data', applyFilter);
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      active[btn.dataset.group || 'category'] = btn.dataset.filter;
      applyFilter();
    });
  });
  // The Shop menu links here with #all, a type (#rings) or a collection (#equestrian).
  const categories = [...filterBtns].filter((b) => (b.dataset.group || 'category') === 'category').map((b) => b.dataset.filter);
  const filterFromHash = () => {
    const key = location.hash.slice(1);
    if (!filterBtns.length) return;
    if (key === 'all') {
      active.category = 'all';
      active.collection = 'all';
    } else if (categories.includes(key)) {
      active.category = key;
      active.collection = 'all';
    } else if (intros[key]) {
      active.category = 'all';
      active.collection = key;
    } else {
      return;
    }
    applyFilter();
  };
  filterFromHash();
  window.addEventListener('hashchange', filterFromHash);

  // A product page opened from the shop with a gold colour chosen (?metal=rose) starts with that colour.
  const wantMetal = new URLSearchParams(location.search).get('metal');
  const metalChoice = ['rose', 'white'].includes(wantMetal) && document.querySelector(`.product-options [name=metal][value=${wantMetal}]`);
  if (metalChoice) {
    metalChoice.checked = true;
    metalChoice.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Product photo gallery
  document.querySelectorAll('.product-gallery').forEach((gallery) => {
    const main = gallery.querySelector('.gallery-main');
    const thumbs = gallery.querySelectorAll('.gallery-thumb');
    thumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => {
        main.src = thumb.dataset.src;
        main.alt = thumb.dataset.alt;
        thumbs.forEach((t) => t.setAttribute('aria-current', String(t === thumb)));
      });
    });
  });

  // Card photo browser: arrows (and swipe) to flick through a piece's photos
  document.querySelectorAll('.product-media[data-photos]').forEach((link) => {
    const photos = link.dataset.photos.split(',');
    if (photos.length < 2) return;
    const img = link.querySelector('img');
    const wrap = document.createElement('div');
    wrap.className = 'card-gallery';
    link.before(wrap);
    wrap.append(link);
    let index = 0;
    const dots = document.createElement('div');
    dots.className = 'card-dots';
    dots.setAttribute('aria-hidden', 'true');
    photos.forEach(() => dots.append(document.createElement('span')));
    const show = (i) => {
      index = (i + photos.length) % photos.length;
      img.src = photos[index];
      dots.querySelectorAll('span').forEach((d, j) => d.classList.toggle('on', j === index));
    };
    const button = (dir, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `card-nav card-${dir}`;
      b.setAttribute('aria-label', label);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dir === 'prev' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
      b.addEventListener('click', () => show(index + (dir === 'prev' ? -1 : 1)));
      return b;
    };
    wrap.append(button('prev', 'Previous photo'), button('next', 'Next photo'), dots);
    show(0);
    // Fetch the other photos once someone shows interest, so flicking is instant
    wrap.addEventListener('pointerenter', () => photos.slice(1).forEach((src) => { new Image().src = src; }), { once: true });
    let startX = null;
    link.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    link.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) { e.preventDefault(); show(index + (dx < 0 ? 1 : -1)); }
    });
  });

  // Clear the "choose a size" warning once a size is picked
  document.querySelectorAll('.size-select').forEach((size) => {
    size.addEventListener('change', () => { if (size.value) size.classList.remove('invalid'); });
  });

  // Size guide pop-ups
  document.querySelectorAll('.size-guide-open').forEach((btn) => {
    const dialog = document.getElementById(`size-guide-${btn.dataset.guide}`);
    if (!dialog) return;
    btn.addEventListener('click', (e) => {
      e.preventDefault(); // guide links on the Custom page fall back to the guide pages without JavaScript
      dialog.showModal();
    });
    dialog.querySelector('.size-guide-close').addEventListener('click', () => dialog.close());
    // A click on the dimmed backdrop closes it too
    dialog.addEventListener('click', (e) => {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  });

  // FAQ accordion
  const setOpen = (item, open) => {
    item.classList.toggle('open', open);
    item.querySelector('.faq-question')?.setAttribute('aria-expanded', String(open));
  };
  document.querySelectorAll('.faq-question').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      setOpen(item, !item.classList.contains('open'));
    });
  });
  // A link to one question (faq.html#ring-resizing) opens it.
  const openFromHash = () => {
    const item = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (item?.classList.contains('faq-item')) setOpen(item, true);
  };
  openFromHash();
  window.addEventListener('hashchange', openFromHash);

  // FAQ search: shows only the questions whose question or answer contains every word typed.
  const faqSearch = document.querySelector('.faq-search input');
  if (faqSearch) {
    const items = [...document.querySelectorAll('.faq-item')];
    const categories = [...document.querySelectorAll('.faq-category')];
    const count = document.querySelector('.faq-count');
    const empty = document.querySelector('.faq-empty');
    const textOf = new Map(items.map((i) => [i, i.textContent.toLowerCase().replace(/\s+/g, ' ')]));
    faqSearch.addEventListener('input', () => {
      const words = faqSearch.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      let shown = 0;
      items.forEach((item) => {
        const match = words.every((w) => textOf.get(item).includes(w));
        item.hidden = !match;
        if (match) shown += 1;
      });
      categories.forEach((c) => {
        c.hidden = !c.querySelector('.faq-item:not([hidden])');
        c.classList.add('visible');
      });
      empty.hidden = shown > 0;
      count.textContent = words.length ? `${shown} ${shown === 1 ? 'answer' : 'answers'} found` : '';
    });
  }

  // Set active nav link
  // Addresses can be short (/shop) or long (/shop.html); only the top-level menu items are underlined.
  let path = window.location.pathname.split('/').pop() || 'index.html';
  if (!path.endsWith('.html')) path += '.html';
  if (path.startsWith('product-')) path = 'shop.html';
  document.querySelectorAll('.nav-links > li > a, .mobile-menu > a').forEach((a) => {
    if (a.getAttribute('href') === path) a.classList.add('active');
  });
});

// Header "Enquire": a small menu with WhatsApp and Email. Opens on hover (desktop) or tap, closes on a tap elsewhere.
document.querySelectorAll('.enquire-menu').forEach((menu) => {
  const toggle = menu.querySelector('.enquire-toggle');
  const set = (open) => { menu.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open); };
  toggle.addEventListener('click', (e) => { e.stopPropagation(); set(!menu.classList.contains('open')); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
});

// Product pages: the made-to-order note follows the metal chosen (yellow gold: only if out of stock; rose and white: always).
document.addEventListener('change', (e) => {
  if (e.target.name !== 'metal') return;
  const yellow = e.target.value === 'yellow';
  document.querySelectorAll('[data-metal-note]').forEach((n) => { n.hidden = (n.dataset.metalNote === 'yellow') !== yellow; });
});

// Product pages: choosing a different stone or pearl makes the piece made to order. A pop-up says so at once and
// asks the customer to confirm; Cancel (or closing it) puts the choice back to "As shown".
(() => {
  const dialog = document.getElementById('alt-stone-dialog');
  if (!dialog) return;
  let select = null;
  let confirmed = false;
  document.addEventListener('change', (e) => {
    if (!e.target.classList?.contains('alt-stone-select') || !e.target.value) return;
    select = e.target;
    confirmed = false;
    dialog.querySelector('.alt-stone-choice').textContent = select.selectedOptions[0].textContent.toLowerCase();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  });
  // Keeps the choice only when confirmed; runs once, whichever way the pop-up is closed (buttons, backdrop, Escape).
  const settle = () => {
    if (!select) return;
    const s = select;
    select = null;
    if (!confirmed) {
      s.value = '';
      s.dispatchEvent(new Event('change', { bubbles: true }));
    }
    s.focus();
  };
  const finish = (ok) => {
    confirmed = ok;
    settle();
    if (dialog.open) dialog.close();
  };
  dialog.querySelector('.mto-ok').addEventListener('click', () => finish(true));
  dialog.querySelectorAll('.size-guide-close, .mto-cancel').forEach((b) => b.addEventListener('click', () => finish(false)));
  dialog.addEventListener('click', (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) finish(false);
  });
  dialog.addEventListener('cancel', () => finish(false)); // Escape key
})();

// About page videos: silent and looping. They play only while on screen, never for people who turn off
// motion on their device (they see the still), and the button pauses or plays them.
(() => {
  const videos = document.querySelectorAll('.loop-video');
  if (!videos.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  videos.forEach((video) => {
    const button = video.parentElement.querySelector('.video-toggle');
    let paused = reduced; // the visitor's choice
    const show = () => {
      button.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
      button.classList.toggle('is-paused', paused);
    };
    const play = () => { const p = video.play(); if (p) p.catch(() => {}); };
    button.addEventListener('click', () => {
      paused = !paused;
      if (paused) video.pause(); else play();
      show();
    });
    show();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && !paused) play(); else video.pause();
      }, { threshold: 0.25 }).observe(video);
    } else if (!paused) {
      play();
    }
  });
})();
