// Manual test: point HIKARI_TEST_AUTH_FILE at an external JSON file containing
// {"password": "...", "emails": ["author@example.com", "moderator@example.com"]}.
// Use only isolated temporary accounts and remove them and test records afterward.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const { password, emails } = JSON.parse(await readFile(process.env.HIKARI_TEST_AUTH_FILE ?? '/tmp/hikari-test-auth.json', 'utf8'));
const url = 'https://tscnzofjqmkserxjyrut.supabase.co';
const api = 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9';
const base = { apikey: api, 'Content-Type': 'application/json' };
async function request(path, { token, method = 'GET', body, headers = {}, binary = false } = {}) {
  const r = await fetch(url + path, { method, headers: { ...base, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) }) });
  const data = binary ? Buffer.from(await r.arrayBuffer()) : await r.text();
  return { status: r.status, data, json: () => JSON.parse(data) };
}
function assert(ok, label) { if (!ok) throw Error(label); console.log('PASS', label); }
async function login(email) { return request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }); }
console.log('Waiting for the isolated temporary accounts to become available.');
let sessions;
for (let i = 0; i < 100; i++) {
  const results = await Promise.all(emails.map(login));
  if (results.every(x => x.status === 200)) { sessions = results.map(x => x.json()); break; }
  if (i % 10 === 0) console.log('Login waiting:', results.map(r => `${r.status}: ${r.data}`).join('; '));
  await new Promise(resolve => setTimeout(resolve, 5000));
}
assert(sessions, 'temporary accounts sign in');
const [a, m] = sessions; const author = a.access_token, mod = m.access_token, aid = a.user.id;
const hash = b => createHash('sha256').update(b).digest('hex');
const profile = await request('/rest/v1/hikari_creator_profiles', { token: author, method: 'POST', body: { user_id: aid, handle: `ci_${aid.replaceAll('-', '').slice(0, 18)}`, display_name: 'CI temporary author' } });
assert(profile.status === 201, `create author profile (${profile.status})`);
const fixture = await readFile('hikari/assets/design/work-01.jpg');
let workId, path;
async function newDraft(title) {
  const r = await request('/rest/v1/hikari_wallpaper_submissions?select=id', { token: author, method: 'POST', headers: { Prefer: 'return=representation' }, body: { author_id: aid, title } });
  assert(r.status === 201, `create draft (${r.status} ${r.status >= 400 ? r.data : ''})`);
  workId = r.json()[0].id; path = `${aid}/${workId}/original.jpg`;
}
async function upload() {
  const r = await request(`/storage/v1/object/hikari-wallpaper-drafts/${path}`, { token: author, method: 'POST', body: fixture, headers: { 'Content-Type': 'image/jpeg' } });
  assert(r.status === 200 || r.status === 201, `actual Storage upload (${r.status} ${r.status >= 400 ? r.data : ''})`);
}
async function remove() {
  const r = await request('/storage/v1/object/hikari-wallpaper-drafts', { token: author, method: 'DELETE', body: { prefixes: [path] } });
  assert(r.status === 200 && r.json().length === 1, `Storage delete (${r.status} ${r.data})`);
}
async function get(token) { return request(`/storage/v1/object/authenticated/hikari-wallpaper-drafts/${path}`, { token, binary: true }); }
let pending = false, draft = false;
try {
  await newDraft('CI real storage test'); draft = true; await upload();
  const own = await get(author); assert(own.status === 200 && hash(own.data) === hash(fixture), 'owner downloads same original');
  assert((await get(mod)).status >= 400, 'moderator cannot view draft');
  const anon = await request(`/storage/v1/object/public/hikari-wallpaper-drafts/${path}`); assert(anon.status >= 400, 'anonymous cannot access file');
  const denied = await request('/rest/v1/rpc/hikari_submit_wallpaper', { token: author, method: 'POST', body: { p_id: workId, p_rights: false } });
  assert(denied.status >= 400, 'rights confirmation required');
  const submit = await request('/rest/v1/rpc/hikari_submit_wallpaper', { token: author, method: 'POST', body: { p_id: workId, p_rights: true } });
  assert(submit.status === 204 || submit.status === 200, `submit using actual storage metadata (${submit.status} ${submit.status >= 400 ? submit.data : ''})`); draft = false; pending = true;
  const forbiddenDelete = await request('/storage/v1/object/hikari-wallpaper-drafts', { token: author, method: 'DELETE', body: { prefixes: [path] } });
  assert(forbiddenDelete.status >= 400 || (forbiddenDelete.status === 200 && forbiddenDelete.json().length === 0), 'author cannot delete pending file');
  const permitted = await request('/rest/v1/rpc/hikari_is_moderator', { token: mod, method: 'POST', body: {} });
  assert(permitted.status === 200 && permitted.data === 'true', 'reviewer role works');
  const list = await request(`/rest/v1/hikari_wallpaper_submissions?id=eq.${workId}&select=id,title,hikari_creator_profiles(handle,display_name)`, { token: mod });
  assert(list.status === 200 && list.json().length === 1, `moderator query and profile join (${list.status} ${list.status >= 400 ? list.data : ''})`);
  const modDownload = await get(mod); assert(modDownload.status === 200 && hash(modDownload.data) === hash(fixture), 'moderator reads same pending original');
  const nonmodReview = await request('/rest/v1/rpc/hikari_review_wallpaper', { token: author, method: 'POST', body: { p_id: workId, p_decision: 'approved_private', p_note: '' } });
  assert(nonmodReview.status >= 400, 'author cannot self-review');
  const review = await request('/rest/v1/rpc/hikari_review_wallpaper', { token: mod, method: 'POST', body: { p_id: workId, p_decision: 'rejected', p_note: 'Temporary integration test' } });
  assert(review.status === 204 || review.status === 200, `moderator rejects work (${review.status} ${review.status >= 400 ? review.data : ''})`); pending = false;
  const reviewedList = await request(`/rest/v1/hikari_wallpaper_submissions?id=eq.${workId}&select=id`, { token: mod });
  assert(reviewedList.status === 200 && reviewedList.json().length === 0, 'moderator loses database access after review');
  const cached = await get(mod);
  console.log(`Previously authorized Storage response after review: ${cached.status}; CDN may retain access until JWT expires.`);
  const authorResult = await request(`/rest/v1/hikari_wallpaper_submissions?id=eq.${workId}&select=status,moderation_note`, { token: author });
  assert(authorResult.status === 200 && authorResult.json()[0]?.status === 'rejected' && authorResult.json()[0]?.moderation_note === 'Temporary integration test', 'author can see decision');
  await remove(); workId = null;
  await newDraft('CI cancellation test'); draft = true; await upload();
  const cancel = await request('/rest/v1/rpc/hikari_cancel_wallpaper_draft', { token: author, method: 'POST', body: { p_id: workId } });
  assert(cancel.status === 204 || cancel.status === 200, `cancel draft (${cancel.status})`); draft = false;
  await remove(); workId = null;
} finally {
  if (workId) {
    if (pending) await request('/rest/v1/rpc/hikari_review_wallpaper', { token: mod, method: 'POST', body: { p_id: workId, p_decision: 'rejected', p_note: 'Integration test cleanup' } });
    if (draft) await request('/rest/v1/rpc/hikari_cancel_wallpaper_draft', { token: author, method: 'POST', body: { p_id: workId } });
    await request('/storage/v1/object/hikari-wallpaper-drafts', { token: author, method: 'DELETE', body: { prefixes: [path] } });
  }
}
console.log('Integration checks complete; remove temporary accounts and audit entries.');

// Temporary accounts use the default GoTrue instance.
