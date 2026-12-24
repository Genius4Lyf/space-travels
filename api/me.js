// Who is signed in. DELETE removes the account and everything stored with it.
import { sql } from './_lib/db.js';
import { api, checkPass, endSession, Fail, limit, player, pub } from './_lib/http.js';

export default api({
  async GET({ req }) { const p = await player(req, false); return p ? { user: pub(p), save: p.save, rev: p.rev } : { user: null }; },
  async DELETE({ req, res, body }) { const p = await player(req); await limit(req, 'delete', p.id, 8, 15); if (!await checkPass(body.password ?? '', p.pass)) throw new Fail(401, 'That password is not right.'); await endSession(req, res); await sql('delete from players where id = $1', [p.id]); }
});
