import { sql } from './_lib/db.js';
import { api, checkPass, Fail, limit, okEmail, pub, startSession } from './_lib/http.js';

export default api({
  async POST({ req, res, body }) {
    const email = okEmail(body.email); await limit(req, 'signin', null, 60, 15); await limit(req, 'signin-email', email, 12, 15);
    const [p] = await sql('select * from players where email = $1', [email]); if (!await checkPass(body.password ?? '', p?.pass)) throw new Fail(401, 'That email and password do not match.');
    await sql('delete from sessions where player = $1 and expires_at < now()', [p.id]); await startSession(req, res, p.id); return { user: pub(p), save: p.save, rev: p.rev };
  }
});
