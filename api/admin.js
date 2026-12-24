// For the game's owner only. Turns a player's email into a one-time reset code that lasts a day.
// It works only when ADMIN_KEY is set in the Vercel project (at least 12 characters).
import { timingSafeEqual } from 'node:crypto';
import { sql } from './_lib/db.js';
import { api, codeHash, Fail, limit, newCode, okEmail, sha } from './_lib/http.js';

export default api({
  async POST({ req, body }) {
    const key = process.env.ADMIN_KEY || ''; if (key.length < 12) throw new Fail(503, 'Add an ADMIN_KEY of at least 12 characters in Vercel, then redeploy.');
    await limit(req, 'admin', null, 15, 60); if (!timingSafeEqual(Buffer.from(sha(key)), Buffer.from(sha(String(body.key ?? ''))))) throw new Fail(401, 'That owner key is not right.');
    const code = newCode(), [p] = await sql("update players set reset_code = $2, reset_until = now() + interval '1 day' where email = $1 returning name", [okEmail(body.email), codeHash(code)]); if (!p) throw new Fail(404, 'No player uses that email.'); return { name: p.name, code };
  }
});
