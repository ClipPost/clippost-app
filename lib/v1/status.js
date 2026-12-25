// { publish_id } → TikTok's status for that post.
import { json } from '../session.js';
import { apiPost } from '../tiktok.js';
import { requireKey } from '../connect.js';
import { readJson } from '../post.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const k = await requireKey(req, res);
  if (!k) return;
  const b = await readJson(req);
  if (!b.publish_id) return json(res, 400, { ...k.extra, error: 'missing_publish_id' });
  const j = await apiPost(k.sess, '/post/publish/status/fetch/', { publish_id: b.publish_id });
  return json(res, 200, { ...k.extra, data: j.data || null, error: j.error && j.error.code !== 'ok' ? j.error.message || j.error.code : undefined });
}
