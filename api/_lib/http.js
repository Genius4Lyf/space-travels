// Shared rules for every endpoint: JSON only, same site only, and clear errors that never leak internals.
import { createHash, randomBytes, scrypt as sc, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { configured, sql } from './db.js';
import { QUESTIONS } from '../../js/questions.js';
import { NAME, tidyName } from '../../js/save.js';
import { rude } from './names.js';

const scrypt = promisify(sc), COOKIE = 'dr_session', DAYS = 60;
export class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
export const sha = s => createHash('sha256').update(s).digest('hex');

export function api(methods) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const fn = methods[req.method]; if (!fn) { res.setHeader('Allow', Object.keys(methods).join(', ')); throw new Fail(405, 'Method not allowed.'); }
      if (!configured()) throw new Fail(503, 'Accounts are not switched on yet.');
      let body = {};
      if (req.method !== 'GET') {
        // Browsers always send Origin on these requests, so another site cannot act as a signed-in player.
        const o = req.headers.origin; let host = ''; try { host = new URL(o).host; } catch {} if (host !== req.headers.host) throw new Fail(403, 'This request came from another site.');
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Fail(415, 'Send JSON.');
        try { body = req.body; if (typeof body === 'string' || Buffer.isBuffer(body)) body = JSON.parse(String(body)); } catch { throw new Fail(400, 'That was not valid JSON.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Fail(400, 'Send a JSON object.');
      }
      res.status(200).json(await fn({ req, res, body, query: req.query || {} }) ?? { ok: true });
    } catch (e) {
      if (!(e instanceof Fail)) console.error(req.method, req.url?.split('?')[0], e); if (res.headersSent) return;
      res.status(e instanceof Fail ? e.status : 500).json({ error: e instanceof Fail ? e.message : 'Something went wrong on our side. Try again.', ...(e.extra || {}) });
    }
  };
}
// Slow down guessing. Limits are generous because many phones share one address.
export async function limit(req, what, who, max, minutes) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim(), key = sha(`${what}|${who ?? ip}`);
  const [r] = await sql("with a as (insert into hits (key) values ($1)) select count(*)::int as n from hits where key = $1 and at > now() - $2 * interval '1 minute'", [key, minutes]);
  if (r.n >= max) throw new Fail(429, 'Too many tries. Wait a few minutes, then try again.'); if (Math.random() < 0.02) await sql("delete from hits where at < now() - interval '1 day'");
}
/* ---------- passwords and sessions ---------- */
export async function hashPass(p) { const salt = randomBytes(16); return `s1$${salt.toString('base64url')}$${(await scrypt(p.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1 })).toString('base64url')}`; }
const DUMMY = 's1$AAAAAAAAAAAAAAAAAAAAAA$' + Buffer.alloc(32).toString('base64url');
export async function checkPass(p, stored) { const [, salt, h] = (stored || DUMMY).split('$'), a = Buffer.from(h, 'base64url'), b = await scrypt(String(p).slice(0, 200).normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, { N: 16384, r: 8, p: 1 }); return timingSafeEqual(a, b) && !!stored; }
// A one-time code the game's owner can send to a player who is locked out
export function newCode() { const A = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; let s = ''; while (s.length < 12) for (const x of randomBytes(24)) if (x < 240 && s.length < 12) s += A[x % 30]; return s.match(/.{4}/g).join('-'); }
export const codeHash = c => sha('reset|' + String(c).toUpperCase().replace(/[^0-9A-Z]/g, ''));
const secure = req => process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
const read = req => (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
export async function startSession(req, res, player, q = sql) { const t = randomBytes(32).toString('base64url'); await q(`insert into sessions (token, player, expires_at) values ($1, $2, now() + interval '${DAYS} days')`, [sha(t), player]); res.setHeader('Set-Cookie', `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure(req)}`); }
export async function endSession(req, res) { const t = read(req); if (t) await sql('delete from sessions where token = $1', [sha(t)]); res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req)}`); }
export async function player(req, need = true) {
  const t = read(req), [p] = t ? await sql('select p.* from sessions s join players p on p.id = s.player where s.token = $1 and s.expires_at > now()', [sha(t)]) : [];
  if (!p && need) throw new Fail(401, 'Sign in first.'); return p || null;
}
export const pub = p => ({ id: p.id, name: p.name, email: p.email, points: Number(p.points) });
/* ---------- what people may type ---------- */
export function okEmail(v) { const e = String(v || '').trim().toLowerCase(); if (e.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Fail(400, 'Enter a valid email address.'); return e; }
export function okName(v) { const n = tidyName(v); if (!NAME.test(n)) throw new Fail(400, 'Pilot names use 3 to 16 letters, numbers, spaces, - or _.'); if (/^(admin|administrator|moderator|mission control|downrange|nasa|support|system)$/i.test(n)) throw new Fail(400, 'That pilot name is reserved. Try another.'); if (/(\d[ _-]*){7}/.test(n)) throw new Fail(400, 'Everyone can see your pilot name, so leave phone numbers out of it.'); if (rude(n)) throw new Fail(400, 'Everyone can see your pilot name. Please pick a different one.'); return n; }
export const nameKey = n => n.toLowerCase().replace(/[ _-]/g, '');
export function okPass(v, ...not) { const p = String(v ?? ''); if (p.length < 8) throw new Fail(400, 'Use at least 8 characters for the password.'); if (p.length > 200) throw new Fail(400, 'That password is too long.'); if (/^(.)\1+$/.test(p) || /^(password|12345678|123456789|1234567890|qwertyui|qwerty123|iloveyou|11111111|password1)$/i.test(p) || not.some(x => x && p.toLowerCase() === x.toLowerCase())) throw new Fail(400, 'That password is too easy to guess.'); return p; }
// Answers ignore capitals, spaces and punctuation, so "St. Mary's" and "st marys" both work.
export const tidyAnswer = v => String(v ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function okQuestion(q, a) { if (!Number.isInteger(q) || !QUESTIONS[q]) throw new Fail(400, 'Choose a secret question.'); const t = tidyAnswer(a); if (t.length < 3 || t.length > 100) throw new Fail(400, 'Give an answer with at least 3 letters or numbers.'); return t; }
