// The shape of a player's progress. The game and the server both use this file, so nothing odd can be stored or loaded.
export const FRESH = { v: 1, sp: 0, up: { hull: 0, tank: 0, thr: 0, suit: 0 }, livery: 'flight', career: [], daily: {}, streak: 0, best: 0, leave: 1, last: '', flights: 0, top: 0, xp: 0, orders: null, flag: '', name: '', moon: { n: 0, at: '' }, far: { n: 0, at: '' }, story: 0 };
// Pilot names: 3 to 16 letters, numbers, spaces, - or _. The server also checks for rude and reserved ones.
export const NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{1,14}[A-Za-z0-9]$/, tidyName = v => String(v ?? '').trim().replace(/\s+/g, ' ');
export const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LIV = ['flight', 'tide', 'savanna', 'eclipse', 'chrome'], int = (x, max = 1e9) => { x = Math.floor(Number(x)); return x > 0 ? Math.min(x, max) : 0; }, day = x => typeof x === 'string' && DAY.test(x) ? x : '';
export function clean(q) {
  if (!q || typeof q !== 'object') q = {}; const s = structuredClone(FRESH), o = q.orders; for (const k of ['sp', 'streak', 'best', 'flights', 'xp']) s[k] = int(q[k]); s.top = int(q.top, 10000); s.leave = q.leave === undefined ? 1 : int(q.leave, 2); s.last = day(q.last);
  for (const k in s.up) s.up[k] = int(q.up?.[k], 4); if (LIV.includes(q.livery)) s.livery = q.livery; if (/^[a-z]{2}(-[a-z]{3})?$/.test(q.flag)) s.flag = q.flag; if (typeof q.name === 'string' && NAME.test(q.name)) s.name = q.name; for (const k of ['moon', 'far']) s[k] = { n: int(q[k]?.n), at: day(q[k]?.at) }; s.story = int(q.story, 99); s.career = Array.from({ length: 12 }, (_, i) => int(q.career?.[i], 3));
  if (q.daily && typeof q.daily === 'object') for (const k of Object.keys(q.daily).filter(day).sort().slice(-400)) s.daily[k] = int(q.daily[k], 10000);
  if (o && day(o.k) && Array.isArray(o.id) && Array.isArray(o.v) && o.id.length === 3) s.orders = { k: o.k, id: o.id.map(x => int(x, 10)), v: [0, 1, 2].map(i => int(o.v[i], 1000)) }; return s;
}
const big = (a, b) => { const s = clean(a); b = clean(b); s.flag ||= b.flag; s.name ||= b.name; for (const k of ['moon', 'far']) { if (b[k].at > s[k].at) s[k].at = b[k].at; s[k].n = Math.max(s[k].n, b[k].n); } s.story = Math.max(s.story, b.story); s.career = s.career.map((x, i) => Math.max(x, b.career[i])); for (const k in b.daily) s.daily[k] = Math.max(s.daily[k] || 0, b.daily[k]); for (const k in s.up) s.up[k] = Math.max(s.up[k], b.up[k]); s.top = Math.max(s.top, b.top); s.best = Math.max(s.best, b.best); if (b.last > s.last || (b.last === s.last && b.streak > s.streak)) { s.last = b.last; s.streak = b.streak; s.leave = b.leave; } if (b.orders && (!s.orders || b.orders.k > s.orders.k)) s.orders = b.orders; else if (b.orders && s.orders.k === b.orders.k) s.orders.v = s.orders.v.map((x, i) => Math.max(x, b.orders.v[i])); return [s, b]; };
// Same player, two copies: keep the further one of everything, and the flag chosen on this device.
export function merge(a, b) { const [s, q] = big(a, b); s.flag = q.flag || s.flag; s.name = q.name || s.name; for (const k of ['sp', 'xp', 'flights']) s[k] = Math.max(s[k], q[k]); return s; }
// A guest signs in to an account that already has progress: add the guest's flights to it.
export function join(account, guest) { const [s, q] = big(account, guest); for (const k of ['sp', 'xp', 'flights']) s[k] = int(s[k] + q[k]); return s; }
