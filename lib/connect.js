// Connected apps. A person allows an app once; the app then gets a sealed key for that TikTok account.
// The key hides the TikTok token (only this server can open it) and nothing is stored here.
import crypto from 'crypto';
import { seal, unseal, json } from './session.js';
import { refresh } from './tiktok.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('base64url');

/** Where the app may receive the answer: its own https address, or a program on the person's own computer. */
export function checkRedirect(v) {
  try {
    const u = new URL(v);
    if (u.username || u.password || u.hash) return null;
    if (u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname))) return u;
  } catch {}
  return null;
}

export const sealRequest = (r) => seal({ t: 'request', ...r, until: Date.now() + 600_000 });
export const openRequest = (v, state) => { const r = unseal(v); return r && r.t === 'request' && r.state === state && r.until > Date.now() ? r : null; };

/** Short-lived code; useless without the verifier that never left the app. */
export const makeCode = (r, sess) => seal({ t: 'code', sess, app: r.app, challenge: r.challenge, redirect: r.redirect, until: Date.now() + 120_000 });
export function openCode(code, verifier, redirect) {
  const c = unseal(code);
  return c && c.t === 'code' && c.until > Date.now() && c.redirect === redirect && sha(verifier) === c.challenge ? c : null;
}

export const makeKey = (sess, app) => 'cp_' + seal({ t: 'key', sess, app });

/** Opens the app's key. → { sess, extra }; extra carries a new key when the login was renewed: the app must keep it. */
// ?renew=1 renews early: an app that runs on several computers can let one of them do it.
export async function requireKey(req, res) {
  const m = /^Bearer cp_(.+)$/.exec(req.headers.authorization || ''), k = m && unseal(m[1]);
  if (!k || k.t !== 'key') { json(res, 401, { error: 'invalid_key', message: 'Connect the account again.' }); return null; }
  if (!/[?&]renew=1\b/.test(req.url) && Date.now() < k.sess.exp - 600_000) return { sess: k.sess, extra: {} };
  const fresh = await refresh(k.sess);
  if (!fresh) { json(res, 401, { error: 'key_expired', message: 'Connect the account again.' }); return null; }
  return { sess: fresh, extra: { key: makeKey(fresh, k.app) } };
}
