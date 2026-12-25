// The connected account and the choices TikTok allows for it right now. Show these before every post.
import { json } from '../../lib/session.js';
import { apiPost } from '../../lib/tiktok.js';
import { requireKey } from '../../lib/connect.js';

export default async function handler(req, res) {
  const k = await requireKey(req, res);
  if (!k) return;
  const j = await apiPost(k.sess, '/post/publish/creator_info/query/', {});
  if (!j.data || (j.error && j.error.code && j.error.code !== 'ok'))
    return json(res, 200, { ...k.extra, error: (j.error && j.error.message) || 'creator_failed', code: (j.error && j.error.code) || '' });
  return json(res, 200, { ...k.extra, creator: j.data });
}
