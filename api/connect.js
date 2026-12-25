// The person pressed Allow on /authorize.html → continue to TikTok's own sign-in for this app.
import crypto from 'crypto';
import { setCookie, json } from '../lib/session.js';
import { checkRedirect, sealRequest } from '../lib/connect.js';
import { readJson } from '../lib/post.js';
import { authorizeUrl } from '../lib/tiktok.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  // Only our own page may start this, so no other site can skip the Allow screen.
  let from = '';
  try { from = new URL(req.headers.origin).host; } catch {}
  if (from !== req.headers.host) return json(res, 403, { error: 'wrong_origin' });
  const b = await readJson(req), redirect = checkRedirect(b.redirect_uri), app = String(b.app || '').trim().slice(0, 60);
  if (!redirect || !app || !/^[A-Za-z0-9_-]{43}$/.test(b.code_challenge || '')) return json(res, 400, { error: 'invalid_request' });
  const state = crypto.randomBytes(16).toString('hex');
  setCookie(res, 'cp_state', state, { maxAge: 600 });
  setCookie(res, 'cp_conn', sealRequest({ state, app, redirect: redirect.href, challenge: b.code_challenge, appState: String(b.state || '').slice(0, 200) }), { maxAge: 600 });
  return json(res, 200, { url: authorizeUrl(state) });
}
