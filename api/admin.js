// For the game's owner only. Turns a player's email into a one-time reset code that lasts a day,
// or takes a player's flags down when their name should not be on show.
// It works only when ADMIN_KEY is set in the Vercel project (at least 12 characters).
import { timingSafeEqual } from 'node:crypto';
import { PREVIEW, sql } from './_lib/db.js';
import { api, codeHash, Fail, limit, nameKey, newCode, okEmail, sha } from './_lib/http.js';

export default api({
  async POST({ req, body }) {
    const key = process.env.ADMIN_KEY || ''; if (key.length < 12) throw new Fail(503, 'Add an ADMIN_KEY of at least 12 characters in Vercel, then redeploy.');
    await limit(req, 'admin', null, 15, 60); if (!timingSafeEqual(Buffer.from(sha(key)), Buffer.from(sha(String(body.key ?? ''))))) throw new Fail(401, 'That owner key is not right.');
    if (body.pilot !== undefined) { if (PREVIEW) throw new Fail(503, 'Use the owner desk on the live game for this.'); const hide = body.hide !== false, r = await sql('update world_flags f set hidden = $2 from players p where p.id = f.player and p.name_key = $1 returning p.name', [nameKey(String(body.pilot)), hide]); if (!r.length) throw new Fail(404, 'No flag carries that name.'); return { name: r[0].name, hidden: hide }; }
    const code = newCode(), [p] = await sql("update players set reset_code = $2, reset_until = now() + interval '1 day' where email = $1 returning name", [okEmail(body.email), codeHash(code)]); if (!p) throw new Fail(404, 'No player uses that email.'); return { name: p.name, code };
  }
});
