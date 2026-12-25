// { code, code_verifier, redirect_uri } → { key }. Called by the app, once, right after Allow.
import { json } from '../../lib/session.js';
import { openCode, makeKey } from '../../lib/connect.js';
import { readJson } from '../../lib/post.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const b = await readJson(req), c = openCode(b.code, b.code_verifier || '', b.redirect_uri);
  if (!c) return json(res, 400, { error: 'invalid_code', message: 'The code is wrong or expired. Connect again.' });
  return json(res, 200, { key: makeKey(c.sess, c.app) });
}
