import { db } from 'hatchable';
export const access = 'public';
export const methods = ['POST'];
export default async function (req, res) {
  const b = req.body || {};
  const s = k => String(b[k] || '').trim();
  const first = s('first_name'), last = s('last_name'), nid = s('national_id'), phone = s('phone_number').replace(/[\s-]/g, '');
  const name = /^\p{L}[\p{L}' .-]{0,49}$/u;
  const bad = m => res.status(400).json({ error: m });
  if (!name.test(first) || !name.test(last)) return bad('Enter a valid first and last name.');
  if (!/^\d{6,9}$/.test(nid)) return bad('National ID must be 6 to 9 digits.');
  if (!/^(0[17]\d{8}|\+254[17]\d{8})$/.test(phone)) return bad('Enter a valid Kenyan phone number.');
  if (b.consent !== true) return bad('Consent is required.');
  const ip = 'apply:' + String(req.headers['x-forwarded-for'] || '').split(',')[0];
  const n = await db.query("SELECT count(*)::int AS n FROM attempts WHERE k=$1 AND at > now() - interval '1 hour'", [ip]);
  if (n.rows[0].n >= 30) return res.status(429).json({ error: 'Too many submissions. Try again later.' });
  await db.query('INSERT INTO attempts (k) VALUES ($1)', [ip]);
  const r = await db.query('INSERT INTO applicants (first_name,last_name,national_id,phone_number) VALUES ($1,$2,$3,$4) ON CONFLICT (national_id) DO NOTHING RETURNING id', [first, last, nid, phone]);
  if (!r.rows.length) return res.status(409).json({ error: 'An application with this National ID already exists.' });
  res.json({ ok: true });
}
