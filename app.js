const $ = (id) => document.getElementById(id);
const fmt = (n) => (n == null ? '–' : Number(n).toLocaleString('en-US'));

const PRIV_LABEL = {
  PUBLIC_TO_EVERYONE: 'Everyone',
  MUTUAL_FOLLOW_FRIENDS: 'Friends',
  FOLLOWER_OF_CREATOR: 'Followers',
  SELF_ONLY: 'Only me (private)',
};

let USER = null;
let ACCOUNTS = [];        // accounts connected in this browser

/* ---------- Video handed over by another app (public, see /connect.html and clippost.js) ---------- */

// The sender only fills in the form. Privacy, interactions and the publish click always stay with the person.
let HAND = null;          // { file, caption, account, app, host, origin }
const HANDOFF = new URLSearchParams(location.search).has('handoff');
if (HANDOFF) sessionStorage.setItem('cp_handoff', '1');
const IN_HANDOFF = sessionStorage.getItem('cp_handoff') === '1';
document.body.classList.toggle('handoff', IN_HANDOFF);

// The video waits in this browser while the person signs in on tiktok.com; it is deleted after use or after an hour.
const store = (mode, fn) => new Promise((ok, no) => {
  const o = indexedDB.open('clippost', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('handoff');
  o.onerror = () => no(o.error);
  o.onsuccess = () => {
    const t = o.result.transaction('handoff', mode), q = fn(t.objectStore('handoff'));
    t.oncomplete = () => { o.result.close(); ok(q.result); };
    t.onerror = t.onabort = () => { o.result.close(); no(t.error); };
  };
});
const clearHand = () => store('readwrite', (s) => s.delete('video')).catch(() => {});

if (IN_HANDOFF) addEventListener('message', async (e) => {
  const d = e.data;
  if (!window.opener || e.source !== window.opener || !d || d.type !== 'clippost:video' || BUSY) return;
  if (!(d.file instanceof Blob) || !['video/mp4', 'video/quicktime'].includes(d.file.type)) return handNote('The other app did not send an MP4 or MOV video.');
  const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  HAND = { file: d.file, caption: text(d.caption, 2200), account: text(d.account, 60).replace(/^@/, ''), app: text(d.app, 40), host: new URL(e.origin).host, origin: e.origin };
  await store('readwrite', (s) => s.put({ ...HAND, at: Date.now() }, 'video')).catch(() => {});
  applyHand();
});

function handNote(t) { $('handFrom').hidden = false; $('handFrom').textContent = t; }

function applyHand() {
  if (!HAND) return;
  handNote('Video from ' + (HAND.app ? HAND.app + ' (' + HAND.host + ')' : HAND.host));
  if (!USER) return;                                     // shown after sign-in
  const dt = new DataTransfer();
  dt.items.add(new File([HAND.file], HAND.file.name || 'video.' + (HAND.file.type === 'video/mp4' ? 'mp4' : 'mov'), { type: HAND.file.type }));
  $('video').files = dt.files; $('video').dispatchEvent(new Event('change'));
  const own = wrongAccount() && ACCOUNTS.find((a) => a.username.toLowerCase() === HAND.account.toLowerCase());
  if (own) useAccount(own.id);                           // the right account is already connected
  $('caption').value = HAND.caption; $('caption').dispatchEvent(new Event('input'));
  updateState();
}

function reportHand(status) {
  if (HAND && window.opener) window.opener.postMessage({ type: 'clippost:result', status }, HAND.origin);
}

let BUSY = false;

init();

async function init() {
  // surface any OAuth error passed back on the URL
  const params = new URLSearchParams(location.search);
  const err = params.get('error');
  if (location.search) history.replaceState({}, '', '/');
  if (HANDOFF) { await clearHand(); if (window.opener) window.opener.postMessage({ type: 'clippost:ready' }, '*'); }   // carries no data
  else if (IN_HANDOFF) {                                                                                               // back from sign-in
    const h = await store('readonly', (s) => s.get('video')).catch(() => null);
    if (h && Date.now() - h.at < 3600e3) HAND = h; else clearHand();
  }

  let me = null;
  try {
    const r = await fetch('/api/me');
    if (r.ok) me = await r.json();
  } catch {}

  if (!me || !me.user) return showConnect(err);
  USER = me.user;
  ACCOUNTS = await fetch('/api/accounts').then((r) => r.json()).then((j) => j.accounts || []).catch(() => []);
  showApp();
}

function showConnect(err) {
  $('connect').hidden = false;
  applyHand();
  if (err) {
    $('connErr').hidden = false;
    $('connErr').textContent = 'Could not connect (' + err + '). Please try again.';
  }
}

function showApp() {
  $('app').hidden = false;
  $('who').hidden = false;
  $('dname').textContent = USER.display_name || 'TikTok user';
  if (USER.avatar_url) $('avatar').src = USER.avatar_url;
  renderProfile();
  renderAccounts();

  // tabs
  document.querySelectorAll('.tab').forEach((t) =>
    t.addEventListener('click', () => switchTab(t.dataset.tab))
  );

  wirePublish();
  loadCreator();
  applyHand();
}

function renderAccounts() {
  const sel = $('acc');
  sel.hidden = ACCOUNTS.length < 2; $('dname').hidden = !sel.hidden;
  sel.innerHTML = ACCOUNTS.map((a) => `<option value="${a.id}"${a.active ? ' selected' : ''}>@${escapeHtml(a.username || 'TikTok user')}</option>`).join('');
  sel.onchange = () => useAccount(sel.value);
}

/** Switches to another connected account and shows it everywhere on the page. */
async function useAccount(id) {
  if (BUSY) return renderAccounts();
  const r = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
  const me = r.ok ? await fetch('/api/me').then((x) => x.json()).catch(() => null) : null;
  if (!me || !me.user) return renderAccounts();
  USER = me.user; CREATOR = null;
  ACCOUNTS.forEach((a) => { a.active = a.id === id; });
  $('dname').textContent = USER.display_name || 'TikTok user';
  if (USER.avatar_url) $('avatar').src = USER.avatar_url;
  renderProfile(); renderAccounts(); updateState();
  await loadCreator();
  if (!$('tab-stats').hidden) loadStats();
}

function renderProfile() {
  $('pDisplay').textContent = USER.display_name || 'TikTok user';
  if (USER.avatar_url) $('pAvatar').src = USER.avatar_url; else $('pAvatar').hidden = true;
  $('pUsername').textContent = USER.username ? '@' + USER.username : '';
  $('pVerified').hidden = !USER.is_verified;
  $('pBio').hidden = !USER.bio_description;
  $('pBio').textContent = USER.bio_description || '';
  const link = profileUrl();
  $('pLink').hidden = !link;
  if (link) $('pLink').href = link;
}

function profileUrl() {
  // username first: TikTok's own profile_web_link can redirect to a broken "@name" + "source=…" address
  if (USER && USER.username) return 'https://www.tiktok.com/@' + encodeURIComponent(USER.username);
  if (USER && USER.profile_web_link) return USER.profile_web_link;
  return '';
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  $('tab-publish').hidden = name !== 'publish';
  $('tab-stats').hidden = name !== 'stats';
  if (name === 'stats') loadStats();
  if (name === 'publish') loadCreator();   // always show the latest account info
}

/* ---------- Publish ---------- */

let CREATOR = null;   // latest creator_info (re-read every time the publish page is shown)
let VIDEO_SEC = null;

const MUSIC = '<a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a>';
const BC = '<a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a>';

function wirePublish() {
  const caption = $('caption');
  caption.addEventListener('input', () => {
    $('ccount').textContent = caption.value.length + ' / 2200';
  });

  $('video').addEventListener('change', () => {
    const f = $('video').files[0];
    const pv = $('preview');
    VIDEO_SEC = null;
    if (!f) { $('vinfo').hidden = true; pv.hidden = true; updateState(); return; }
    const mb = (f.size / 1048576).toFixed(1);
    $('vinfo').hidden = false;
    $('vinfo').textContent = f.name + ' · ' + mb + ' MB';
    pv.src = URL.createObjectURL(f); pv.hidden = false;           // preview of what will be posted
    pv.onloadedmetadata = () => { VIDEO_SEC = pv.duration; updateState(); };
    updateState();
  });

  ['privacy', 'allowComment', 'allowDuet', 'allowStitch', 'cc', 'ccYours', 'ccBranded']
    .forEach((id) => $(id).addEventListener('change', updateState));
  $('publish').addEventListener('click', () => doUpload('direct'));
  $('draft').addEventListener('click', () => doUpload('draft'));
  updateState();
}

async function loadCreator() {
  const sel = $('privacy');
  sel.innerHTML = '<option value="" selected disabled>Loading…</option>';
  try {
    const r = await fetch('/api/creator-info');
    const j = await r.json();
    if (j.error) throw new Error(j.error.message || j.error.code || 'creator_info failed');
    CREATOR = j.info || {};
  } catch (e) {
    CREATOR = null;
    $('limitNote').hidden = false;
    $('limitNote').textContent = 'Could not read your TikTok account right now. Please try again later.';
    sel.innerHTML = '<option value="" selected disabled>Unavailable</option>';
    updateState();
    return;
  }
  $('pname').textContent = CREATOR.creator_nickname || USER.display_name || 'your TikTok account';
  $('puser').textContent = CREATOR.creator_username ? '@' + CREATOR.creator_username : '';

  // No default privacy: the creator must pick one of the options TikTok returns.
  sel.innerHTML = '<option value="" selected disabled>Select…</option>';
  (CREATOR.privacy_level_options || []).forEach((o) => {
    const el = document.createElement('option');
    el.value = o; el.textContent = PRIV_LABEL[o] || o;
    sel.appendChild(el);
  });

  // Interactions start unchecked; grey out the ones disabled in the creator's settings.
  const dis = { allowComment: CREATOR.comment_disabled, allowDuet: CREATOR.duet_disabled, allowStitch: CREATOR.stitch_disabled };
  let any = false;
  Object.entries(dis).forEach(([id, off]) => {
    const c = $(id); c.checked = false; c.disabled = !!off;
    c.parentElement.classList.toggle('dis', !!off); any = any || !!off;
  });
  $('interNote').hidden = !any;
  updateState();
}

/** Recomputes labels, consent text and whether Publish is allowed. */
function updateState() {
  const priv = $('privacy');
  const cc = $('cc').checked, yours = $('ccYours').checked, branded = $('ccBranded').checked;
  $('ccBox').hidden = !cc;

  // Branded content cannot be private.
  const selfOpt = [...priv.options].find((o) => o.value === 'SELF_ONLY');
  if (selfOpt) {
    selfOpt.disabled = cc && branded;
    selfOpt.textContent = cc && branded ? 'Only me (not available for branded content)' : PRIV_LABEL.SELF_ONLY;
    if (cc && branded && priv.value === 'SELF_ONLY') priv.value = '';
  }

  $('ccLabel').textContent = !cc ? '' :
    branded ? 'Your video will be labeled as "Paid partnership".' :
    yours ? 'Your video will be labeled as "Promotional content".' :
    'You need to indicate if your content promotes yourself, a third party, or both.';

  $('consent').innerHTML = cc && branded
    ? 'By posting, you agree to TikTok\'s ' + BC + ' and ' + MUSIC + '.'
    : 'By posting, you agree to TikTok\'s ' + MUSIC + '.';

  const max = CREATOR && CREATOR.max_video_post_duration_sec;
  const tooLong = max && VIDEO_SEC && VIDEO_SEC > max;
  const f = $('video').files[0];
  const tooBig = f && f.size > 1024 * 1048576;
  const wrong = wrongAccount();
  $('switchAcc').hidden = !wrong;
  const note = wrong ? `This video is meant for @${HAND.account}, but @${wrong} is connected.` : tooLong ? `This video is ${Math.round(VIDEO_SEC)} s — your account can post up to ${max} s.`
    : tooBig ? 'Video is too large (max 1 GB).' : '';
  if (CREATOR) { $('limitNote').hidden = !note; $('limitNote').textContent = note; }

  $('publish').disabled = BUSY || !!wrong || !CREATOR || !f || !priv.value || tooLong || tooBig || (cc && !yours && !branded);
  $('draft').disabled = BUSY || !!wrong || !f || tooBig;
}

/** The connected username when a handed-over video is meant for another account, otherwise ''. */
function wrongAccount() {
  const now = (CREATOR && CREATOR.creator_username) || (USER && USER.username) || '';
  return HAND && HAND.account && now && now.toLowerCase() !== HAND.account.toLowerCase() ? now : '';
}

/** mode 'direct' = Direct Post (video.publish) · 'draft' = upload to the TikTok inbox (video.upload). */
async function doUpload(mode) {
  const f = $('video').files[0];
  if (!f) return;
  const out = $('pubResult');
  BUSY = true; updateState();
  out.hidden = false; out.className = 'result';
  out.textContent = 'Preparing…';

  try {
    // 1) init
    const initR = mode === 'draft'
      ? await fetch('/api/upload-init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ video_size: f.size }),
        })
      : await fetch('/api/publish-init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: $('caption').value,
            privacy_level: $('privacy').value,
            disable_comment: !$('allowComment').checked,
            disable_duet: !$('allowDuet').checked,
            disable_stitch: !$('allowStitch').checked,
            brand_organic_toggle: $('cc').checked && $('ccYours').checked,
            brand_content_toggle: $('cc').checked && $('ccBranded').checked,
            video_size: f.size,
          }),
        });
    const init = await initR.json();
    if (!init.upload_url) throw new Error(init.message || init.error || 'Could not start upload');

    // 2) upload the bytes straight to TikTok
    out.textContent = 'Uploading to TikTok…';
    await sendFile(init.upload_url, f, init.chunk_size || f.size, (p) => { out.textContent = `Uploading to TikTok… ${p}%`; });

    // 3) poll status
    out.textContent = mode === 'draft' ? 'Sending to your TikTok inbox…' : 'Publishing…';
    const status = await pollStatus(init.publish_id);
    if (status === 'PUBLISH_COMPLETE' || status === 'SEND_TO_USER_INBOX') {
      out.className = 'result ok';
      const link = profileUrl();
      const linkHtml = link ? ` <a href="${link}" target="_blank" rel="noopener">Open your TikTok profile ↗</a>` : '';
      out.innerHTML = status === 'PUBLISH_COMPLETE'
        ? '✓ Published to your TikTok. It may take a few minutes to appear on your profile.' + linkHtml
        : '✓ Sent to your TikTok inbox. Open the TikTok app — tap the notification to edit and post it.';
      reportHand(status === 'PUBLISH_COMPLETE' ? 'published' : 'draft');
      if (IN_HANDOFF) { clearHand(); $('handClose').hidden = false; }
      $('video').value = ''; $('vinfo').hidden = true; $('preview').hidden = true;
      out.scrollIntoView({ block: 'center', behavior: 'smooth' });   // the result must not stay off-screen
    } else {
      if (status === 'TIMEOUT') { reportHand('unknown'); throw new Error('TikTok is still processing the video. Check your profile before you try again.'); }
      throw new Error('TikTok returned status: ' + status);
    }
  } catch (e) {
    out.className = 'result bad';
    out.textContent = '✕ ' + (e.message || 'Something went wrong.');
  } finally {
    BUSY = false;
    updateState();
  }
}

/** Sends the file in order, in the chunk size agreed with TikTok; the last chunk also carries the remainder. */
async function sendFile(url, f, chunk, progress) {
  const n = Math.max(1, Math.floor(f.size / chunk));
  for (let i = 0; i < n; i++) {
    const from = i * chunk, to = i === n - 1 ? f.size : from + chunk;
    for (let attempt = 1; ; attempt++) {
      const r = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': f.type || 'video/mp4', 'Content-Range': `bytes ${from}-${to - 1}/${f.size}` },
        body: f.slice(from, to),
      }).catch(() => null);
      if (r && r.ok) break;
      if ((r && r.status < 500) || attempt === 3) throw new Error('Upload failed' + (r ? ' (' + r.status + ')' : ''));
      await new Promise((ok) => setTimeout(ok, 1500 * attempt));
    }
    if (n > 1) progress(Math.round((to / f.size) * 100));
  }
}

async function pollStatus(publishId) {
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const r = await fetch('/api/publish-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publish_id: publishId }),
    });
    const j = await r.json();
    const st = j.data && j.data.status;
    if (st === 'PUBLISH_COMPLETE' || st === 'FAILED' || st === 'SEND_TO_USER_INBOX') return st;
  }
  return 'TIMEOUT';
}

/* ---------- Stats ---------- */

function loadStats() {
  const cards = [
    ['follower_count', 'Followers'],
    ['likes_count', 'Likes'],
    ['video_count', 'Videos'],
    ['following_count', 'Following'],
  ];
  $('statCards').innerHTML = cards
    .map(([k, label]) => `<div class="stat"><b>${fmt(USER[k])}</b><span>${label}</span></div>`)
    .join('');
  loadVideos();
}

async function loadVideos() {
  const box = $('vids');
  try {
    const r = await fetch('/api/videos');
    const j = await r.json();
    const vids = j.videos || [];
    if (!vids.length) { box.innerHTML = '<p class="muted">No videos yet.</p>'; return; }
    box.innerHTML = vids.map((v) => {
      const cover = v.cover_image_url ? `<img src="${v.cover_image_url}" alt="">` : '<img alt="">';
      const title = (v.title || '').slice(0, 40) || 'Untitled';
      return `<a class="vid" href="${v.share_url || '#'}" target="_blank" rel="noopener">
        ${cover}<div class="m"><b>${fmt(v.view_count)}</b> views<br>${escapeHtml(title)}</div></a>`;
    }).join('');
  } catch {
    box.innerHTML = '<p class="muted">Could not load videos.</p>';
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
