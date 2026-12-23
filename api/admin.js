import { db } from 'hatchable';
export const access = 'public';
export const methods = ['POST'];
const enc = new TextEncoder();
const hex = a => [...new Uint8Array(a)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async t => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
async function hash(pw, salt = rand(16)) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const s = new Uint8Array(salt.match(/../g).map(h => parseInt(h, 16)));
  return salt + ':' + hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: s, iterations: 100000, hash: 'SHA-256' }, k, 256));
}
const strong = p => p.length >= 8 && /[a-z]/i.test(p) && /\d/.test(p) && p !== '@Kenya254';
const cookie = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const log = (id, a, d) => db.query('INSERT INTO audit_logs (administrator_id,action,description) VALUES ($1,$2,$3)', [id, a, d]);
const DAY = "(submitted_at AT TIME ZONE 'Africa/Nairobi')::date";

export default async function (req, res) {
  const b = req.body || {}, a = b.action;
  const fail = (m, c = 400) => res.status(c).json({ error: m });
  if (!String(req.headers['content-type'] || '').includes('application/json')) return fail('Bad request');
  res.setHeader('Cache-Control', 'no-store');
  if (a === 'login') {
    const u = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '').slice(0, 200);
    const key = 'login:' + u + ':' + String(req.headers['x-forwarded-for'] || '').split(',')[0];
    const [c] = await q("SELECT count(*)::int AS n FROM attempts WHERE k=$1 AND at > now() - interval '15 minutes'", [key]);
    if (c.n >= 5) return fail('Too many attempts. Wait 15 minutes.', 429);
    const [x] = await q('SELECT * FROM administrators WHERE username=$1', [u]);
    const ok = (await hash(pw, x ? x.password_hash.split(':')[0] : rand(16))) === x?.password_hash;
    if (!ok || !x.is_active) { await db.query('INSERT INTO attempts (k) VALUES ($1)', [key]); return fail('Invalid username or password.', 401); }
    const t = rand(32);
    await db.query("INSERT INTO sessions VALUES ($1,$2,now() + interval '8 hours')", [await sha(t), x.id]);
    res.cookie('sid', t, cookie);
    await log(x.id, 'login', u + ' signed in');
    return res.json({ ok: true });
  }
  const sid = req.cookies?.sid || /(?:^|;\s*)sid=([0-9a-f]+)/.exec(req.headers.cookie || '')?.[1] || '';
  const [me] = await q('SELECT a.id,a.username,a.role,a.must_change_password,a.password_hash FROM sessions s JOIN administrators a ON a.id=s.administrator_id WHERE s.token_hash=$1 AND s.expires_at>now() AND a.is_active', [await sha(sid)]);
  if (!me) return fail('Please sign in.', 401);
  if (a === 'logout') { await db.query('DELETE FROM sessions WHERE token_hash=$1', [await sha(sid)]); res.cookie('sid', '', { ...cookie, maxAge: 0 }); return res.json({ ok: true }); }
  if (a === 'me') return res.json({ username: me.username, role: me.role, must: me.must_change_password });
  if (a === 'password') {
    if ((await hash(String(b.current || ''), me.password_hash.split(':')[0])) !== me.password_hash) return fail('Current password is wrong.');
    const p = String(b.password || '');
    if (!strong(p) || p === b.current) return fail('Use a new password of 8+ characters with letters and numbers.');
    await db.query('UPDATE administrators SET password_hash=$1, must_change_password=false WHERE id=$2', [await hash(p), me.id]);
    await db.query('DELETE FROM sessions WHERE administrator_id=$1 AND token_hash<>$2', [me.id, await sha(sid)]);
    await log(me.id, 'password_change', me.username + ' changed their password');
    return res.json({ ok: true });
  }
  if (me.must_change_password) return fail('Change your password first.', 403);

  if (a === 'list' || a === 'export') {
    const p = [], w = [];
    const s = String(b.search || '').trim();
    if (s) { p.push('%' + s.replace(/[\\%_]/g, '\\$&') + '%'); w.push(`(first_name || ' ' || last_name ILIKE $${p.length} OR national_id ILIKE $${p.length} OR phone_number ILIKE $${p.length})`); }
    if (b.from) { p.push(b.from); w.push(`${DAY} >= $${p.length}::date`); }
    if (b.to) { p.push(b.to); w.push(`${DAY} <= $${p.length}::date`); }
    const where = w.length ? ' WHERE ' + w.join(' AND ') : '';
    const order = { newest: 'submitted_at DESC', oldest: 'submitted_at', az: 'first_name, last_name', za: 'first_name DESC, last_name DESC' }[b.sort] || 'submitted_at DESC';
    const cols = "id,first_name,last_name,national_id,phone_number,to_char(submitted_at AT TIME ZONE 'Africa/Nairobi','YYYY-MM-DD HH24:MI') AS submitted";
    if (a === 'export') {
      const rows = await q(`SELECT ${cols} FROM applicants${where} ORDER BY ${order}`, p);
      await log(me.id, 'export', `${me.username} exported ${rows.length} records`);
      return res.json({ rows });
    }
    const page = Math.max(1, parseInt(b.page) || 1);
    const [{ n }] = await q(`SELECT count(*)::int AS n FROM applicants${where}`, p);
    const rows = await q(`SELECT ${cols} FROM applicants${where} ORDER BY ${order} LIMIT 10 OFFSET ${(page - 1) * 10}`, p);
    const [stats] = await q(`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${DAY} = (now() AT TIME ZONE 'Africa/Nairobi')::date)::int AS today, count(*) FILTER (WHERE ${DAY} >= date_trunc('week', now() AT TIME ZONE 'Africa/Nairobi')::date)::int AS week, count(DISTINCT national_id)::int AS people FROM applicants`);
    return res.json({ rows, n, page, stats });
  }
  const id = parseInt(b.id) || 0;
  if (a === 'delete') {
    const [x] = await q('DELETE FROM applicants WHERE id=$1 RETURNING id', [id]);
    if (x) await log(me.id, 'delete_application', `${me.username} deleted application #${id}`);
    return res.json({ ok: true });
  }
  if (me.role !== 'main') return fail('Main administrator only.', 403);
  if (a === 'admins') return res.json({ admins: await q('SELECT id,username,role,is_active,must_change_password FROM administrators ORDER BY id'), logs: await q("SELECT description, to_char(created_at AT TIME ZONE 'Africa/Nairobi','YYYY-MM-DD HH24:MI') AS at FROM audit_logs ORDER BY id DESC LIMIT 50") });
  if (a === 'add') {
    const u = String(b.username || '').trim().toLowerCase(), p = String(b.password || '');
    if (!/^[a-z0-9_.-]{3,30}$/.test(u)) return fail('Username: 3-30 letters, numbers, . _ -');
    if (!strong(p)) return fail('Password: 8+ characters with letters and numbers.');
    const [x] = await q('INSERT INTO administrators (username,password_hash) VALUES ($1,$2) ON CONFLICT (username) DO NOTHING RETURNING id', [u, await hash(p)]);
    if (!x) return fail('Username already exists.', 409);
    await log(me.id, 'add_admin', `${me.username} created ${u}`);
    return res.json({ ok: true });
  }
  if (id === me.id) return fail('You cannot do that to your own account.');
  const [t] = await q('SELECT username FROM administrators WHERE id=$1', [id]);
  if (!t) return fail('Not found', 404);
  if (a === 'toggle') await db.query('UPDATE administrators SET is_active = NOT is_active WHERE id=$1', [id]);
  else if (a === 'reset') {
    if (!strong(String(b.password || ''))) return fail('Password: 8+ characters with letters and numbers.');
    await db.query('UPDATE administrators SET password_hash=$1, must_change_password=true WHERE id=$2', [await hash(b.password), id]);
  } else if (a === 'remove') await db.query('DELETE FROM administrators WHERE id=$1', [id]);
  else return fail('Unknown action');
  await db.query('DELETE FROM sessions WHERE administrator_id=$1', [id]);
  await log(me.id, a + '_admin', `${me.username}: ${a} ${t.username}`);
  res.json({ ok: true });
}
