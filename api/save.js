// Cloud save. Each save carries the revision it was based on, so two devices cannot silently overwrite each other.
import { sql } from './_lib/db.js';
import { api, Fail, player } from './_lib/http.js';
import { clean } from '../js/save.js';

export default api({
  async PUT({ req, body }) {
    const p = await player(req); if (JSON.stringify(body.save ?? null).length > 60000) throw new Fail(413, 'That save is too large.'); if (!body.save) throw new Fail(400, 'Nothing to save.');
    const [r] = await sql('update players set save = $3, rev = rev + 1 where id = $1 and rev = $2 returning rev', [p.id, Number.isInteger(body.rev) ? body.rev : -1, JSON.stringify(clean(body.save))]); if (r) return { rev: r.rev };
    const [now] = await sql('select save, rev from players where id = $1', [p.id]); throw Object.assign(new Fail(409, 'Another device saved first.'), { extra: { save: now.save, rev: now.rev } });
  }
});
