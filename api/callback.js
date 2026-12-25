// TikTok redirects here with ?code&state. Verify, exchange for a token, seal into cookie.
import { getCookie, clearCookie, saveSession, accountsFull } from '../lib/session.js';
import { codeToSession } from '../lib/tiktok.js';
import { openRequest, makeCode } from '../lib/connect.js';

function back(res, q) {
  res.statusCode = 302;
  res.setHeader('Location', '/' + (q ? '?' + q : ''));
  res.end();
}

export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  const savedState = getCookie(req, 'cp_state');
  clearCookie(res, 'cp_state');
  const wanted = getCookie(req, 'cp_conn');
  const app = state && state === savedState ? openRequest(wanted, state) : null;   // set when an app is being connected
  if (wanted) clearCookie(res, 'cp_conn');
  const toApp = (q) => {
    const u = new URL(app.redirect);
    for (const [k, v] of Object.entries({ ...q, state: app.appState })) u.searchParams.set(k, v);
    res.statusCode = 302;
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Location', u.href);
    res.end();
  };

  if (app && error) return toApp({ error });

  if (error) return back(res, 'error=' + encodeURIComponent(error));
  if (!code || !state || state !== savedState) return back(res, 'error=state');

  const { sess, error: exErr } = await codeToSession(code);
  if (app) return toApp(sess ? { code: makeCode(app, sess) } : { error: exErr || 'token' });   // the website's own sign-in is not touched
  if (!sess) return back(res, 'error=' + encodeURIComponent(exErr || 'token'));

  if (accountsFull(req, sess.open_id)) return back(res, 'error=too_many_accounts');
  saveSession(res, sess);
  back(res, 'connected=1');
}
