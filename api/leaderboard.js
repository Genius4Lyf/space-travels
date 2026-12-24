import { sql } from './_lib/db.js';
import { api, Fail, player } from './_lib/http.js';
import { DAY } from '../js/save.js';

const row = me => r => ({ rank: r.rank, name: r.name, score: Number(r.score), ...(me && r.id === me.id ? { me: true } : {}) });
export default api({
  async GET({ req, query }) {
    const me = await player(req, false), out = async (from, params) => {
      const top = await sql(`select * from (${from}) t order by rank limit 50`, params); let mine = null; if (me && !top.some(r => r.id === me.id)) [mine] = await sql(`select * from (${from}) t where id = $${params.length + 1}`, [...params, me.id]);
      return { rows: top.map(row(me)), me: mine ? row(me)(mine) : null };
    };
    if (query.board === 'all') return out('select id, name, points as score, (rank() over (order by points desc))::int as rank from players where points > 0', []);
    if (!DAY.test(query.day || '')) throw new Fail(400, 'Which day?');
    return out('select p.id, p.name, d.score, (rank() over (order by d.score desc, d.at))::int as rank from daily_scores d join players p on p.id = d.player where d.day = $1', [query.day]);
  }
});
