// Talks to the game's own server: who is signed in, cloud saves, flight tickets and leaderboards.
// Inside Claude, or if the server is unreachable, the game simply carries on as a guest.
import { FRESH, clean, join, merge } from './save.js';

const PEND = 'downrange.pending.v1', later = { get() { try { return JSON.parse(localStorage.getItem(PEND)) || []; } catch { return []; } }, set(a) { try { localStorage.setItem(PEND, JSON.stringify(a.slice(-5))); } catch {} } };
export class Cloud {
  constructor(h) { this.h = h; this.user = null; this.here = window.self === window.top && /^https?:$/.test(location.protocol); this.state = this.here ? 'wait' : 'none'; addEventListener('pagehide', () => { if (this.timer) this.send(true); }); addEventListener('online', () => { if (this.state === 'offline') this.init(); }); }
  get on() { return this.here && this.state !== 'none' && this.state !== 'off'; }
  async call(method, path, body, keepalive = false) {
    try { const r = await fetch('/api/' + path, { method, keepalive, credentials: 'same-origin', headers: body || method !== 'GET' ? { 'Content-Type': 'application/json' } : {}, body: method === 'GET' ? undefined : JSON.stringify(body || {}), signal: keepalive ? undefined : AbortSignal.timeout(15000) }); const d = await r.json().catch(() => null); return d ? { ...d, ok: r.ok, status: r.status } : { ok: false, status: r.ok ? 404 : r.status, error: 'The server gave an unexpected answer. Try again.' }; } catch { return { ok: false, status: 0, error: 'No connection. Check your internet and try again.' }; }
  }
  async init() { if (!this.here) return; const r = await this.call('GET', 'me'); if (r.ok) { this.state = 'on'; if (r.user) await this.adopt(r); } else this.state = r.status === 404 || r.status === 503 ? 'off' : 'offline'; this.h.changed(); }
  // Bring this device and the account together.
  async adopt(r) {
    const L = this.h.get(); this.user = r.user; let p, push = true;
    if (L.owner === r.user.id) { if (L.dirty || !r.save) p = r.save ? merge(r.save, L) : clean(L); else { p = clean(r.save); push = false; } } else if (!L.owner && L.flights > 0) p = r.save ? join(r.save, L) : clean(L); else { p = clean(r.save || FRESH); push = !r.save; }
    this.h.set(p, { owner: r.user.id, rev: r.rev, dirty: push }); if (push) await this.send(); for (const q of later.get()) { const d = await this.call('PUT', 'run', q); if (d.ok) this.user.points = d.points; if (d.status === 0) return; } later.set([]);
  }
  touch() { if (!this.user) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.send(), 1500); }
  async send(last = false, again = true) {
    clearTimeout(this.timer); this.timer = 0; if (!this.user) return; const L = this.h.get(), r = await this.call('PUT', 'save', { rev: L.rev, save: clean(L) }, last); if (last) return;
    if (r.ok) this.h.set(null, { rev: r.rev, dirty: this.timer ? true : false }); else if (r.status === 409 && again) { this.h.set(merge(r.save || FRESH, this.h.get()), { rev: r.rev, dirty: true }); await this.send(false, false); this.h.changed(); } else if (r.status === 401) { this.user = null; this.h.changed(); }
  }
  async enter(path, method, body) { const r = await this.call(method, path, body); if (r.ok) { this.state = 'on'; await this.adopt(r); this.h.changed(); } return r; }
  async leave() { await this.send(); const r = await this.call('POST', 'signout'); if (r.ok) this.forget(); return r; }
  forget() { clearTimeout(this.timer); this.timer = 0; this.user = null; later.set([]); this.h.set(clean(FRESH), { owner: null, rev: 0, dirty: false }); this.h.changed(); }
  // A ticket at the start of each flight, handed back with the scores at the end
  async start(run) { if (!this.on) return; const m = run.m, r = await this.call('POST', 'run', { kind: m.kind, day: m.key }); if (r.ok) run.ticket = r.id; }
  async finish(run) { if (!this.on || !run.ticket) return null; const q = { id: run.ticket, stages: run.sc.slice(), ...(run.flag ? { flag: run.flag } : {}) }; if (this.user) { const r = await this.call('PUT', 'run', q); if (r.ok) { this.user.points = r.points; return r; } if (r.status && r.status !== 401) return r; } later.set([...later.get(), q]); return this.user ? { waiting: true } : { guest: true }; }
  // Everyone's flags on a world, kept for a minute. Null when there is no server to ask.
  async flags(fresh, world = 'moon') {
    if (!this.here || this.state === 'none') return null; const old = this.fl?.[world]; if (!fresh && old && Date.now() - old.t < 6e4 && old.who === this.user?.id) return old.d;
    const r = await this.call('GET', 'flags?world=' + world); if (!r.ok || !Array.isArray(r.flags)) return null; this.preview = !!r.sample; (this.fl ||= {})[world] = { t: Date.now(), who: this.user?.id, d: r }; return r;
  }
  board(q) { return this.call('GET', 'leaderboard?' + q); }
}
