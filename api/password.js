// Forgotten passwords, and changes made while signed in.
import { sql, tx } from './_lib/db.js';
import { api, checkPass, codeHash, Fail, hashPass, limit, okEmail, okPass, okQuestion, player, pub, sha, startSession, tidyAnswer } from './_lib/http.js';
import { QUESTIONS } from '../js/questions.js';

export default api({
  // Forgot it: ask for the question, then send the answer (or a one-time code from the game's owner) with a new password.
  async POST({ req, res, body }) {
    const email = okEmail(body.email); await limit(req, 'reset', null, 40, 60); const [p] = await sql('select *, reset_until > now() as code_ok from players where email = $1', [email]);
    // An unknown email gets a question too, so this cannot be used to find out who plays.
    if (body.ask) return { question: QUESTIONS[p ? p.question : parseInt(sha('q|' + email).slice(0, 6), 16) % QUESTIONS.length] };
    const pass = okPass(body.password, email); await limit(req, 'reset-email', email, 6, 60);
    const right = body.code ? !!p?.code_ok && p.reset_code === codeHash(body.code) : await checkPass(tidyAnswer(body.answer), p?.answer); if (!p || !right) throw new Fail(401, body.code ? 'That code is wrong or has run out.' : 'That answer does not match this account.');
    const h = await hashPass(pass); await tx(async q => { await q('update players set pass = $2, reset_code = null, reset_until = null where id = $1', [p.id, h]); await q('delete from sessions where player = $1', [p.id]); await startSession(req, res, p.id, q); }); return { user: pub(p), save: p.save, rev: p.rev };
  },
  // Signed in: change the password, the secret question, or both.
  async PUT({ req, res, body }) {
    const p = await player(req); await limit(req, 'change', p.id, 8, 15); if (!await checkPass(body.current ?? '', p.pass)) throw new Fail(401, 'Your current password is not right.');
    if (body.question !== undefined) { const a = await hashPass(okQuestion(body.question, body.answer)); await sql('update players set question = $2, answer = $3 where id = $1', [p.id, body.question, a]); }
    if (body.password !== undefined) { const h = await hashPass(okPass(body.password, p.email, p.name)); await tx(async q => { await q('update players set pass = $2, reset_code = null where id = $1', [p.id, h]); await q('delete from sessions where player = $1', [p.id]); await startSession(req, res, p.id, q); }); }
    return { user: pub(p), save: p.save, rev: p.rev };
  }
});
