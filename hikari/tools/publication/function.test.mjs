import {test} from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';

let handler;
globalThis.Deno = {env: {get: (key) => ({SUPABASE_URL:'https://example.test', SUPABASE_SERVICE_ROLE_KEY:'service', SUPABASE_ANON_KEY:'anon'})[key]}, serve: fn => {handler = fn;}};
await import('../../supabase/functions/hikari-publish-wallpaper/index.mjs');
const id = '11111111-1111-4111-8111-111111111111';
const author = '22222222-2222-4222-8222-222222222222';
const moderator = '33333333-3333-4333-8333-333333333333';
const jpegData = jpeg.encode({width: 3, height: 3, data: new Uint8Array(36).fill(128)}, 80).data;
const request = (token = 'Bearer token') => new Request('https://example.test', {method: 'POST', headers:{authorization: token, 'content-type':'application/json'}, body: JSON.stringify({id})});
const json = (value, status=200) => new Response(JSON.stringify(value), {status, headers: {'content-type':'application/json'}});
function mock({allowed=true, status='approved_private', self=false, invalid=false, commit=204, secondUploadFails=false} = {}) {
  const calls = [];
  globalThis.fetch = async (url, options={}) => {
    calls.push([url, options]);
    if (url.endsWith('/auth/v1/user')) return json({id: self ? author : moderator});
    if (url.includes('/rest/v1/hikari_moderators?')) return json(allowed ? [{}] : []);
    if (url.includes('/rest/v1/hikari_wallpaper_submissions?')) return json([{id, author_id: author, status}]);
    if (url.includes('/storage/v1/object/authenticated/hikari-wallpaper-drafts/')) return new Response(invalid ? new Uint8Array([255,216,255,217]) : jpegData);
    if (url.includes('/storage/v1/object/hikari-wallpaper-published/')) {
      if (secondUploadFails && url.endsWith('/wallpaper.jpg')) return new Response(null, {status: 500});
      return new Response(null, {status: 200});
    }
    if (url.endsWith('/storage/v1/object/hikari-wallpaper-published')) return new Response(null, {status: 200});
    if (url.endsWith('/rest/v1/rpc/hikari_commit_wallpaper_publication')) return new Response(null, {status:commit});
    throw Error('unexpected request');
  };
  return calls;
}
test('requires authentication and a moderator', async () => {
  let calls = mock(); assert.equal((await handler(request(''))).status, 401); assert.equal(calls.length, 0);
  calls = mock({allowed:false}); assert.equal((await handler(request())).status, 403);
  assert.ok(!calls.some(([url]) => url.includes('storage/v1/object')));
});
test('cannot publish unapproved work or own work', async () => {
  for (const opts of [{status:'pending'}, {status:'rejected'}, {self:true}]) {
    const calls = mock(opts); assert.equal((await handler(request())).status, 409);
    assert.ok(!calls.some(([url]) => url.includes('storage/v1/object')));
  }
});
test('rejects malformed image without uploading', async () => {
  const calls = mock({invalid:true}); assert.equal((await handler(request())).status, 422);
  assert.ok(!calls.some(([url]) => url.includes('wallpaper-published')));
});
test('uploads only re-encoded derivatives then asks database to publish', async () => {
  const calls = mock(); assert.equal((await handler(request())).status, 200);
  const uploads = calls.filter(([url]) => url.includes('wallpaper-published/'));
  assert.equal(uploads.length, 2); assert.equal(jpeg.decode(uploads[0][1].body).width, 3);
  const commit = calls.find(([url]) => url.includes('/rpc/')); const body = JSON.parse(commit[1].body);
  assert.equal(body.p_id, id); assert.equal(body.p_moderator, moderator);
  assert.ok(uploads.every(([url]) => url.includes(body.p_nonce)));
});
test('cleans failed upload, but leaves objects private on ambiguous database outcome', async () => {
  let calls = mock({secondUploadFails:true}); assert.equal((await handler(request())).status, 500);
  assert.ok(calls.some(([url, options]) => url.endsWith('wallpaper-published') && options.method === 'DELETE'));
  calls = mock({commit:500}); assert.equal((await handler(request())).status, 500);
  assert.ok(!calls.some(([url, options]) => url.endsWith('wallpaper-published') && options.method === 'DELETE'));
});
test('rejects malformed and non-object JSON without backend calls', async () => {
  for (const body of ['{', 'null', '[]', '"x"', '{}']) {
    const calls = mock();
    const malformed = new Request('https://example.test', {method: 'POST', headers: {authorization: 'Bearer token'}, body});
    assert.equal((await handler(malformed)).status, 400);
    assert.equal(calls.length, 0);
  }
});
