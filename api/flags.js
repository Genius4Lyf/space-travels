// The flags players have left on a world. Anyone can look. Only a finished flight can plant one (see run.js).
import { PREVIEW, sql } from './_lib/db.js';
import { api, Fail, player } from './_lib/http.js';
import { rude } from './_lib/names.js';

const WORLDS = ['moon', 'halcyon'], SHOW = 24, COUNTRY = /^[a-z]{2}(-[a-z]{3})?$/;
const COLS = "f.player as id, p.name, f.country, f.n, to_char(f.at at time zone 'UTC', 'YYYY-MM-DD') as at", FROM = 'from world_flags f join players p on p.id = f.player where f.world = $1 and not f.hidden';
const out = r => ({ name: r.name, country: r.country, n: r.n, at: r.at });

// Called inside the transaction that counts the flight, so a flag and its flight are stored together or not at all.
export async function plant(q, id, flag) {
  if (!flag || !WORLDS.includes(flag.world)) return null; const country = COUNTRY.test(flag.country) ? flag.country : 'zz';
  const [f] = await q('insert into world_flags (world, player, country) values ($1, $2, $3) on conflict (world, player) do update set country = excluded.country, n = world_flags.n + 1, at = now() returning n', [flag.world, id, country]);
  const [t] = await q('select count(*)::int as total from world_flags where world = $1 and not hidden', [flag.world]); return { n: f.n, total: t.total };
}
const live = api({
  async GET({ req, query }) {
    const w = query.world || 'moon'; if (!WORLDS.includes(w)) throw new Fail(400, 'Nobody can leave a flag there yet.');
    // The very first flag, the newest ones, and a different handful of older ones on every visit
    const me = await player(req, false), [first, fresh, some, count, mine] = await Promise.all([
      sql(`select ${COLS} ${FROM} order by f.first_at limit 1`, [w]), sql(`select ${COLS} ${FROM} order by f.at desc limit 14`, [w]),
      sql(`select * from (select ${COLS} ${FROM} order by f.at desc limit 2000) t order by random() limit 20`, [w]),
      sql('select count(*)::int as total from world_flags where world = $1 and not hidden', [w]), me ? sql(`select ${COLS} from world_flags f join players p on p.id = f.player where f.world = $1 and f.player = $2`, [w, me.id]) : []]);
    const seen = new Set(me ? [me.id] : []), flags = []; for (const r of [...first, ...fresh, ...some]) { if (flags.length >= SHOW || seen.has(r.id)) continue; seen.add(r.id); if (!rude(r.name)) flags.push({ ...out(r), ...(r.id === first[0].id ? { first: true } : {}) }); }
    return { total: count[0].total, flags, me: mine[0] ? { ...out(mine[0]), ...(mine[0].id === first[0]?.id ? { first: true } : {}) } : null };
  }
});
// A preview copy never touches real flags. It shows samples, and says so in the game.
const SAMPLE = ['ng', 'gh', 'br', 'jp', 'ke', 'in', 'fr', 'zz', 'us', 'za', 'gb', 'kr', 'mx', 'eg'], sample = (req, res) => { res.setHeader('Cache-Control', 'no-store'); res.status(200).json({ sample: true, total: SAMPLE.length, me: null, flags: SAMPLE.map((country, i) => ({ name: `Sample ${i + 1}`, country, n: 1, at: `2026-12-${String(24 - i).padStart(2, '0')}`, ...(i === SAMPLE.length - 1 ? { first: true } : {}) })) }); };
export default PREVIEW ? sample : live;
