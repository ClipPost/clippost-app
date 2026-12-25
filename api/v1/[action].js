// /api/v1/token, creator, post, status → one server function for all four (the hosting plan limits functions per site to 12).
import { json } from '../../lib/session.js';
import token from '../../lib/v1/token.js';
import creator from '../../lib/v1/creator.js';
import post from '../../lib/v1/post.js';
import status from '../../lib/v1/status.js';

const ACTIONS = new Map(Object.entries({ token, creator, post, status }));

export default function handler(req, res) {
  const run = ACTIONS.get(new URL(req.url, 'http://x').pathname.split('/').pop());
  return run ? run(req, res) : json(res, 404, { error: 'not_found' });
}
