const q = new URLSearchParams(location.search), el = (id) => document.getElementById(id);
const req = { app: (q.get('app') || '').trim().slice(0, 60), redirect_uri: q.get('redirect_uri') || '', state: q.get('state') || '', code_challenge: q.get('code_challenge') || '' };
let to = null;
try { to = new URL(req.redirect_uri); } catch {}
const local = to && to.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(to.hostname);
if (!to || !(local || to.protocol === 'https:') || !req.app || !req.code_challenge) {
  el('t').textContent = 'This link is not complete';
  el('r').textContent = 'Go back to the app and try connecting again.';
} else {
  el('app').textContent = req.app;
  el('host').textContent = local ? 'The app runs on this computer.' : 'The app is at ' + to.host + '. Allow it only if you know this address.';
  el('ask').hidden = false;
}
el('yes').onclick = async () => {
  el('yes').disabled = true;
  const j = await fetch('/api/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) }).then((r) => r.json()).catch(() => ({}));
  if (j.url) { location.href = j.url; return; }
  el('yes').disabled = false;
  el('r').textContent = 'Something went wrong. Go back to the app and try again.';
};
