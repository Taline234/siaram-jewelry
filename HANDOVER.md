# Siaram Jewelry website — handover notes

Everything needed to keep working on the site is in this repository. Start a new Claude Code session
on it and say "read HANDOVER.md first".

## What the site is
- Plain HTML/CSS/JS, hosted on Cloudflare Pages (build `bash tools/build-site.sh`, output `dist/`), all on
  free plans. Netlify is being retired; `netlify.toml` can be deleted once the domain points to Cloudflare.
- Online store: Supabase (database, customer logins and the Edge Functions in `supabase/functions/`, deployed
  by `.github/workflows/deploy-functions.yml`) and Resend (order emails). Setup steps: `STORE-SETUP.md`.
- Private-access gate: `worker/gate.js`, off unless the `SITE_PASSWORD` secret is set in Cloudflare
  (`STORE-SETUP.md`, "Closing the site while you edit").
- Tests: `python3 tests/check-site.py`, `node --test tests/store-functions-test.mjs tests/gate-test.mjs`,
  `tests/run-store-db-test.sh` (Postgres), `tests/e2e/run.sh` (Chromium + Postgres).

## Decisions made with the owner
- 36 pieces in 7 collections from the October 2026 catalogue; names and prices exactly as printed.
  All 18k yellow gold with zircon; the Seahorse Bracelet has zircon and pearls. Coloured stones (red,
  turquoise, black) are described as in the catalogue — **still to confirm whether they are zircon**.
- Categories: Necklaces, Earrings, Rings, Bracelets (the Celeste Handchain is a bracelet), Anklets.
- Delivery: Lebanon (**not South Lebanon**), (delivery outside Lebanon is built but switched off: `INTERNATIONAL` in `js/checkout.js`; checkout option 'Delivery outside Lebanon': you quote the shipping on WhatsApp and add it to the Whish link; never booked with Wakilni); or free pick-up by appointment (chosen at checkout; the address is sent on WhatsApp). The courier is Wakilni,
  but **the courier is not named anywhere on the site** (owner's choice).
- Payment: in-stock pieces are **cash** (to the courier on delivery, or at pick-up) or a Whish payment link; made-to-order,
  custom and personalised pieces are a 50% deposit (Whish link on WhatsApp) and 50% before delivery or pick-up. Pick-up:
  the customer picks a weekday and a time (10 am, 11 am, 12 pm, 2 pm, 3 pm or 4 pm) at checkout. Gift-voucher credit is applied first. The delivery fee is always paid to the courier in cash, never by voucher.
- 10% off a first order: each new mailing-list subscriber gets their own code (`WELCOME10-XXXXXX`) in the welcome email,
  for 10% off the jewellery (not delivery) in one first website order, valid 30 days (from the launch day for codes given
  before it: set `store_settings.launch_date` on launch day). Refused for anyone whose full name, phone or email is on a past order or
  on the Customers tab of the finance workbook (copied to `past_customers` by `workbook-sync`). Schema: "welcome codes".
  A "10% off your first order" pop-up (js/store.js `setupOfferPopup`) offers the same sign-up once the visitor scrolls
  or after 12 seconds; not on cart, checkout, account or unsubscribe; never again after a sign-up, and not for 14 days after
  it is closed (localStorage `siaram-offer-popup`). Its sign-ups are saved with source `popup:<page>`.
- Customers must be 18+ (tick box); birthday optional. Marketing by email/WhatsApp is opt-in.
- Gift vouchers: from $100, valid 6 months, jewellery only. Inactive accounts: reminder at 12 months,
  deletion notice at 24 months, deleted 30 days later; orders are kept.
- Policies come from the owner's document (`tools/policies-source.md`). No "last updated" lines, no
  business address, and no publication dates on Journal posts.
- Still to come from the owner: product measurements, Wakilni delivery fees per governorate.

## Regenerating pages
- Product pages, shop/home grids, sitemap entries and the product seed in `supabase/schema.sql`:
  edit the catalogue data in `tools/build_products.py`, then run `python3 tools/build_products.py`.
- FAQ page: edit `tools/faq_content.py` (questions, answers, comparison tables), then run `python3 tools/build_faq.py`.
  It rebuilds the questions, category links, search and the FAQPage structured data inside faq.html; the header,
  footer and help band are left alone. General education there follows the owner's Expert Cheat Sheet; anything
  about Siaram itself must match the policy pages.
- Policy pages: edit `tools/policies-source.md` (or the replacements in `tools/build_policies.py`),
  then run `python3 tools/build_policies.py tools/policies-source.md`.
- Rebuild order when several change: `build_products.py`, `build_guides.py`, `build_policies.py tools/policies-source.md`,
  `build_gift_guide.py` (Gift Guide, from the shop cards), then always `build_nav.py` last (menus, Skip to content,
  `<main>`, footer headings and the loading-state class); `tests/check-site.py` fails if that last step is missed.
- Product photos are in `images/products/<slug>-N.jpg` (1200×1500 where the original allowed). They
  were cropped from the July 2026 shoot; the originals are on the owner's laptop
  ("Siaram Shoot July 2026").

## Finance workbook
- The owner's workbook lives in Google Sheets and is filled in by `workbook-sync` every 10 minutes
  (`supabase/functions/_shared/handlers/workbook-sync.mjs`; set-up in `STORE-SETUP.md`, "Finance workbook in Google Sheets").
  Tests: `node --test tests/workbook-sync-test.mjs`.
- Receipts sent again: "Email receipt" on a delivered custom order, or "Send an Earlier Receipt" under Record a Sale,
  emails any sale's receipt and care card (record-sale `action=email_receipt`) to the address typed in, or else the one
  saved with the sale. The address typed is not saved.
- Custom orders (Account > Custom Orders, owner only; table `custom_orders`): recorded with the deposit, then
  "Mark delivered" with the rest of the payment turns it into an S-numbered sale (status delivered) with the receipt and
  care card. The website numbers them `CO###` from `store_settings.next_custom_order_number`, but the workbook's own
  Custom Orders row number wins: the sync writes the row, then stores its `CO###`, the next custom SKU from Products
  (CNK/CEA/CRG/CBR/CAK-##) and, when a supplier cost was entered on delivery, a Production Batches row and the
  supplier's Gold bill on Expenses (dated and paid on the delivery day, cash; the owner corrects the dates if needed). The Sales row
  gets the `CO###` in column AA so its Total Paid adds the deposit, and its cash column is left blank.
- Recorded sales and custom orders (not made in person) can be **sent with the courier**: "How does the customer get it?"
  takes the address; the order becomes `fulfilment = 'delivery'`, gets the area's fee, and `courier_collect` says what
  the driver collects for the jewellery (the price, the rest of a custom order, or 0 if already paid). It is then set to
  `ready`, which books Wakilni as for website orders. A custom order stays Ready until its sale is delivered, then
  becomes Delivered (trigger `custom_order_follow`); if the sale is cancelled it goes back to Ready with no sale.

## Zoho
- `zoho-sync` (every 10 minutes) copies items, stock, invoices, payments and voids into Zoho Inventory/Books (EU);
  `zoho-connect` is the owner's Connect Zoho button (OAuth). Set-up: `STORE-SETUP.md`, "Zoho Inventory and Books".
  Tests: `node --test tests/zoho-test.mjs`.

## Where things stand
- The store is live (website orders from S017). Moving hosting from Netlify to Cloudflare Pages and the
  order code to Supabase Edge Functions: see `STORE-SETUP.md` sections 3 and 4.
