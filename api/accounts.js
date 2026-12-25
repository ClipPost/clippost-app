// Accounts connected in this browser. GET → { accounts: [{ id, username, active }] } · POST { id } → use that account.
import { json, listSessions, saveSession } from '../lib/session.js';

export default async function handler(req, res) {
  const list = listSessions(req);
  if (req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let id = '';
    try { id = JSON.parse(Buffer.concat(chunks).toString('utf8')).id; } catch {}
    const a = list.find((x) => x.id === id);
    if (!a) return json(res, 404, { error: 'unknown_account' });
    saveSession(res, a.sess);
    return json(res, 200, { ok: true });
  }
  return json(res, 200, { accounts: list.map((a) => ({ id: a.id, username: a.sess.username || '', active: a.active })) });
}
