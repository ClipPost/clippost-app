// Start a post for the connected account → { publish_id, upload_url, chunk_size }; the app sends the file straight to TikTok.
// { draft: true, video_size } sends it to the person's TikTok inbox instead.
import { json } from '../../lib/session.js';
import { requireKey } from '../../lib/connect.js';
import { readJson, startPost, startDraft } from '../../lib/post.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const k = await requireKey(req, res);
  if (!k) return;
  const b = await readJson(req);
  if (b.user_approved !== true)
    return json(res, 400, { ...k.extra, error: 'approval_required', message: 'Show the video, account and settings, and post only after the person approves.' });
  const r = await (b.draft ? startDraft : startPost)(k.sess, b);
  return json(res, r.status, { ...k.extra, ...r.body });
}
