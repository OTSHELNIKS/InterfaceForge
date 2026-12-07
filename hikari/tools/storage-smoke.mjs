// Manual, temporary integration smoke test. Credentials exist only in this process.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const url = 'https://tscnzofjqmkserxjyrut.supabase.co';
const api = 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9';
const nonce = randomBytes(12).toString('hex');
const password = randomBytes(24).toString('base64url');
const emails = ['author', 'reviewer'].map(x => `hikari-ci-${nonce}-${x}@example.invalid`);
const base = { apikey: api, 'Content-Type': 'application/json' };
async function request(path, { token, method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(url + path, { method, headers: { ...base, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) }) });
  const data = await r.text();
  return { status: r.status, data, json: () => JSON.parse(data) };
}
function expect(ok, description) { if (!ok) throw Error(description); console.log('OK:', description); }
for (const email of emails) {
  const r = await request('/auth/v1/signup', { method: 'POST', body: { email, password } });
  expect(r.status === 200 || r.status === 201, `test account signup (${r.status}): ${r.status >= 400 ? r.data : 'created'}`);
}
console.log('Waiting for administrator to confirm two disposable test accounts and grant reviewer role.');
let sessions;
for (let i = 0; i < 90; i++) {
  const r = await Promise.all(emails.map(email => request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })));
  if (r.every(x => x.status === 200)) { sessions = r.map(x => x.json()); break; }
  await new Promise(resolve => setTimeout(resolve, 5000));
}
expect(sessions, 'both test accounts confirmed');
const [a, m] = sessions; const author = a.access_token; const mod = m.access_token; const aid = a.user.id;
const profile = await request('/rest/v1/hikari_creator_profiles', { token: author, method: 'POST', body: { user_id: aid, handle: `ci_${nonce.slice(0, 16)}`, display_name: 'CI test' } });
expect(profile.status === 201, `create author profile (${profile.status})`);
const create = await request('/rest/v1/hikari_wallpaper_submissions?select=id', { token: author, method: 'POST', headers: { Prefer: 'return=representation' }, body: { author_id: aid, title: 'CI temporary test' } });
expect(create.status === 201, `create draft (${create.status}): ${create.status >= 400 ? create.data : ''}`);
const id = create.json()[0].id;
const path = `${aid}/${id}/original.jpg`;
const fixture = await readFile('hikari/assets/design/work-01.jpg');
const upload = await request(`/storage/v1/object/hikari-wallpaper-drafts/${path}`, { token: author, method: 'POST', body: fixture, headers: { 'Content-Type': 'image/jpeg' } });
expect(upload.status === 200 || upload.status === 201, `upload through Storage API (${upload.status}): ${upload.status >= 400 ? upload.data : ''}`);
const other = await request(`/storage/v1/object/authenticated/hikari-wallpaper-drafts/${path}`, { token: mod });
expect(other.status >= 400, `another account cannot read draft (${other.status})`);
const submit = await request('/rest/v1/rpc/hikari_submit_wallpaper', { token: author, method: 'POST', body: { p_id: id, p_rights: true } });
expect(submit.status === 204 || submit.status === 200, `submit with actual metadata (${submit.status}): ${submit.status >= 400 ? submit.data : ''}`);
const permitted = await request('/rest/v1/rpc/hikari_is_moderator', { token: mod, method: 'POST', body: {} });
expect(permitted.status === 200 && permitted.data === 'true', 'reviewer is authorized');
const download = await request(`/storage/v1/object/authenticated/hikari-wallpaper-drafts/${path}`, { token: mod });
expect(download.status === 200, `moderator can read pending file (${download.status})`);
const review = await request('/rest/v1/rpc/hikari_review_wallpaper', { token: mod, method: 'POST', body: { p_id: id, p_decision: 'rejected', p_note: 'Temporary integration test' } });
expect(review.status === 204 || review.status === 200, `reject pending work (${review.status}): ${review.status >= 400 ? review.data : ''}`);
const removed = await request('/storage/v1/object/hikari-wallpaper-drafts', { token: author, method: 'DELETE', body: { prefixes: [path] } });
expect(removed.status === 200 && removed.json().length === 1, `delete rejected original through Storage API (${removed.status}): ${removed.data}`);
console.log('Smoke test finished; administrator should remove both disposable accounts and test records.');
