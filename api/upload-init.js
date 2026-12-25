// Upload a video to the creator's TikTok inbox as a draft (video.upload scope).
// The creator then opens TikTok, edits and posts it themselves.
import { json } from '../lib/session.js';
import { requireSession } from '../lib/tiktok.js';
import { readJson, startDraft } from '../lib/post.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const sess = await requireSession(req, res);
  if (!sess) return;
  const r = await startDraft(sess, await readJson(req));
  return json(res, r.status, r.body);
}
