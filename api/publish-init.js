// Start a Direct Post. Returns { publish_id, upload_url, chunk_size }.
// The browser then PUTs the video bytes straight to upload_url (TikTok), so
// large files never pass through our server.
import { json } from '../lib/session.js';
import { requireSession } from '../lib/tiktok.js';
import { readJson, startPost } from '../lib/post.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const sess = await requireSession(req, res);
  if (!sess) return;
  const r = await startPost(sess, await readJson(req));
  return json(res, r.status, r.body);
}
