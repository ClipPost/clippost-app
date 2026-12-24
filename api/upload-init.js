// Upload a video to the creator's TikTok inbox as a draft (video.upload scope).
// The creator then opens TikTok, edits and posts it themselves.
// Returns { publish_id, upload_url }; the browser PUTs the bytes straight to TikTok.
import { json } from '../lib/session.js';
import { requireSession, apiPost } from '../lib/tiktok.js';

const MAX = 64 * 1024 * 1024; // single-chunk limit for v1

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const sess = await requireSession(req, res);
  if (!sess) return;

  const body = await readJson(req);
  const size = Number(body.video_size || 0);
  if (!size || size < 1) return json(res, 400, { error: 'missing_video_size' });
  if (size > MAX) return json(res, 400, { error: 'too_large', message: 'Video must be 64 MB or smaller in this version.' });

  const j = await apiPost(sess, '/post/publish/inbox/video/init/', {
    source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: size, total_chunk_count: 1 },
  });
  if (!j.data || !j.data.upload_url) {
    return json(res, 200, { error: (j.error && j.error.message) || 'init_failed', raw: j.error || j });
  }
  return json(res, 200, { publish_id: j.data.publish_id, upload_url: j.data.upload_url });
}
