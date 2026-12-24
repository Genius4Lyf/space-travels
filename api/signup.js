import { sql, tx } from './_lib/db.js';
import { api, Fail, hashPass, limit, nameKey, okEmail, okName, okPass, okQuestion, pub, startSession } from './_lib/http.js';

export default api({
  async POST({ req, res, body }) {
    const email = okEmail(body.email), name = okName(body.name), pass = okPass(body.password, email, name), answer = okQuestion(body.question, body.answer);
    await limit(req, 'signup', null, 40, 60); const [taken] = await sql('select email = $1 as email from players where email = $1 or name_key = $2 order by 1 desc limit 1', [email, nameKey(name)]);
    if (taken) throw new Fail(409, taken.email ? 'That email already has an account. Sign in instead.' : 'Another pilot has that name. Try a different one.');
    const h = await hashPass(pass), ah = await hashPass(answer); let p;
    try { p = await tx(async q => { const [r] = await q('insert into players (email, name, name_key, pass, question, answer) values ($1, $2, $3, $4, $5, $6) returning *', [email, name, nameKey(name), h, body.question, ah]); await startSession(req, res, r.id, q); return r; }); } catch (e) { if (e.code === '23505') throw new Fail(409, 'That email or pilot name was just taken.'); throw e; }
    return { user: pub(p), save: null, rev: 0 };
  }
});
