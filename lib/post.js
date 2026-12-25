// Starting a post, shared by the website and by connected apps, so both follow the same rules.
import { apiPost, fileSource, MAX_VIDEO } from './tiktok.js';

export async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) || {}; } catch { return {}; }
}

const bad = (error, message) => ({ status: 400, body: { error, message } });
function checkSize(size) {
  if (!Number.isInteger(size) || size < 1) return bad('missing_video_size', 'Missing video size.');
  return size > MAX_VIDEO ? bad('too_large', 'Video must be 1 GB or smaller.') : null;
}
function started(j, size) {
  if (!j.data || !j.data.upload_url)
    return { status: 200, body: { error: (j.error && j.error.message) || 'init_failed', code: (j.error && j.error.code) || '', raw: j.error || j } };
  return { status: 200, body: { publish_id: j.data.publish_id, upload_url: j.data.upload_url, chunk_size: fileSource(size).chunk_size } };
}

/** Direct Post. Privacy has no default; commercial content needs a type; branded content can't be private. */
export async function startPost(sess, body) {
  const size = Number(body.video_size || 0), privacy = body.privacy_level;
  const organic = !!body.brand_organic_toggle, branded = !!body.brand_content_toggle;
  if (!['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'].includes(privacy))
    return bad('privacy_required', 'Choose who can see this video.');
  if (branded && privacy === 'SELF_ONLY') return bad('branded_private', 'Branded content cannot be private.');
  const no = checkSize(size);
  if (no) return no;
  return started(await apiPost(sess, '/post/publish/video/init/', {
    post_info: {
      title: String(body.title || '').slice(0, 2200),
      privacy_level: privacy,
      disable_comment: !!body.disable_comment,
      disable_duet: !!body.disable_duet,
      disable_stitch: !!body.disable_stitch,
      brand_organic_toggle: organic,
      brand_content_toggle: branded,
      video_cover_timestamp_ms: 1000,
    },
    source_info: fileSource(size),
  }), size);
}

/** Draft in the person's TikTok inbox; they finish it in the TikTok app. */
export async function startDraft(sess, body) {
  const size = Number(body.video_size || 0), no = checkSize(size);
  return no || started(await apiPost(sess, '/post/publish/inbox/video/init/', { source_info: fileSource(size) }), size);
}
