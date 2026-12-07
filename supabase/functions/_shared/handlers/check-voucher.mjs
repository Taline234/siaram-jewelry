// POST /functions/v1/check-voucher — tells the checkout whether a gift voucher can be used, and its balance, or (kind 'welcome')
// whether a 10% first-order code can be used.
import { CustomerError, configured, json, readJson, rpc } from '../store.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!configured()) return json({ error: 'Online ordering is not available yet.' }, 503);
  try {
    const { code, email, phone, kind, name } = await readJson(req, 2000);
    // A first-order code (10% off the jewellery of someone who has not bought from Siaram before).
    if (kind === 'welcome') {
      if (!code || String(code).length > 40) throw new CustomerError('Please enter your first order code.');
      return json(await rpc('check_welcome_code', {
        p_code: String(code), p_email: String(email ?? '').slice(0, 200), p_phone: String(phone ?? '').slice(0, 40),
        p_name: String(name ?? '').slice(0, 200),
      }));
    }
    if (!code || String(code).length > 40) throw new CustomerError('Please enter a gift voucher code.');
    // Only the voucher's recipient may use it, identified by the email or phone number it was sent to.
    const voucher = await rpc('check_voucher', {
      p_code: String(code), p_email: String(email ?? '').slice(0, 200), p_phone: String(phone ?? '').slice(0, 40),
    });
    return json({ code: voucher.code, balance: voucher.balance, expires_at: voucher.expires_at });
  } catch (err) {
    if (err instanceof CustomerError) return json({ error: err.message }, 400);
    console.error(err);
    return json({ error: 'Could not check this voucher right now. Please try again.' }, 500);
  }
};
