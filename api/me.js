// Return the signed-in user's profile + stats.
import { json, saveSession } from '../lib/session.js';
import { requireSession, apiGet } from '../lib/tiktok.js';

export default async function handler(req, res) {
  const sess = await requireSession(req, res);
  if (!sess) return;
  // user.info.basic: open_id, avatar_url, display_name · user.info.profile: username, bio_description, is_verified,
  // profile_web_link, profile_deep_link · user.info.stats: counts
  const fields = 'open_id,avatar_url,display_name,username,bio_description,is_verified,profile_web_link,profile_deep_link,follower_count,following_count,likes_count,video_count';
  const j = await apiGet(sess, '/user/info/', fields);
  if (j.error && j.error.code && j.error.code !== 'ok') return json(res, 200, { error: j.error });
  const name = j.data && j.data.user && j.data.user.username;
  if (name && name !== sess.username) saveSession(res, { ...sess, username: name });   // lets the person tell accounts apart
  return json(res, 200, { user: j.data ? j.data.user : null });
}
