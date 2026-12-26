// A flight starts with a ticket from the server and ends by handing it back with the four stage scores.
// That stops scores typed in by hand, repeats, and flights that are too quick to be real.
// A finished Moon flight also raises the player's flag there, so every flag stands for a real flight.
import { PREVIEW, sql, tx } from './_lib/db.js';
import { api, Fail, limit, player } from './_lib/http.js';
import { DAY } from '../js/save.js';
import { plant } from './flags.js';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, MIN_SECONDS = Number(process.env.MIN_RUN_SECONDS ?? 150);
// The last chapter of the story is one landing and one walk. It earns a flag in Andromeda and never leaderboard points.
export default api({
  async POST({ req, body }) {
    const kind = body.kind, day = kind === 'daily' ? String(body.day || '') : null; if (!['daily', 'career', 'challenge', 'story'].includes(kind)) throw new Fail(400, 'Unknown mission.');
    // The daily mission follows the player's own calendar, so allow the day either side of UTC.
    if (day !== null && (!DAY.test(day) || Math.abs(Date.parse(day) - Date.parse(new Date().toISOString().slice(0, 10))) > 864e5)) throw new Fail(400, 'That daily mission is closed.');
    const p = await player(req, false); await limit(req, 'run', p?.id, 200, 60); const [r] = await sql('insert into runs (player, kind, day) values ($1, $2, $3) returning id', [p?.id ?? null, kind, day]); if (Math.random() < 0.02) await sql("delete from runs where finished_at is null and started_at < now() - interval '2 days'"); return { id: r.id };
  },
  async PUT({ req, body }) {
    const p = await player(req), s = body.stages; if (!ID.test(body.id || '')) throw new Fail(400, 'This flight has no ticket.'); if (!Array.isArray(s) || s.length !== 4 && s.length !== 2 || !s.every(x => Number.isInteger(x) && x >= 100 && x <= 2500)) throw new Fail(400, 'Those scores are not possible.');
    const story = s.length === 2, total = story ? 0 : s.reduce((a, b) => a + b, 0), world = story ? 'halcyon' : 'moon';
    return tx(async q => {
      const [r] = await q("update runs set finished_at = now(), player = $2, score = $3, stages = $4 where id = $1 and finished_at is null and (player is null or player = $2) and started_at > now() - interval '1 day' and started_at < now() - $5 * interval '1 second' and (kind = 'story') = $6 returning kind, day::text as day", [body.id, p.id, total, s, MIN_SECONDS, story]);
      if (!r) throw new Fail(409, 'This flight cannot be counted. It may be already counted or too old.');
      const [u] = await q('update players set points = points + $2 where id = $1 returning points', [p.id, total]); let daily = null;
      if (r.kind === 'daily') { await q('insert into daily_scores (day, player, score) values ($1, $2, $3) on conflict (day, player) do update set score = excluded.score, at = now() where excluded.score > daily_scores.score', [r.day, p.id, total]); const [d] = await q('select m.score, (select count(*)::int + 1 from daily_scores o where o.day = m.day and (o.score, m.at) > (m.score, o.at)) as rank, (select count(*)::int from daily_scores o where o.day = m.day) as pilots from daily_scores m where m.day = $1 and m.player = $2', [r.day, p.id]); daily = d; }
      const flag = PREVIEW ? null : body.flag?.world === world ? await plant(q, p.id, body.flag) : null;
      return { points: Number(u.points), daily, ...(flag ? { flag } : {}) };
    });
  }
});
