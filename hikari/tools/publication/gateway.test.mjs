import {test} from 'node:test';
import assert from 'node:assert/strict';
let handler;
globalThis.Deno = {env: {get: key => ({SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'service'})[key]}, serve: fn => {handler = fn;}};
await import('../../supabase/functions/hikari-public-image/index.mjs');
const id = '11111111-1111-4111-8111-111111111111';
const nonce = '33333333-3333-4333-8333-333333333333';
const req = (query) => new Request('https://example.test?' + query);
function mock({missing=false, path=null}={}) {
  const calls=[];
  globalThis.fetch=async (url, options={}) => {
    calls.push(url);
    if (url.includes('/rest/v1/')) return new Response(JSON.stringify(missing ? [] : [{preview_path: path ?? `${id}/${nonce}/preview.jpg`}]));
    if (url.includes('/storage/v1/object/authenticated/')) return new Response(new Uint8Array([255,216,255,217]));
    throw Error('unexpected request');
  };
  return calls;
}
test('rejects malformed ids and unknown variants before lookup', async () => {
  const calls=mock(); assert.equal((await handler(req('id=invalid&variant=preview'))).status,400);
  assert.equal((await handler(req(`id=${id}&variant=original`))).status,400);
  assert.deepEqual(calls,[]);
});
test('only serves content after published database record is found', async () => {
  let calls=mock({missing:true}); assert.equal((await handler(req(`id=${id}&variant=preview`))).status,404); assert.equal(calls.length,1);
  calls=mock(); const response=await handler(req(`id=${id}&variant=preview`)); assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/jpeg');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.ok(calls[1].includes('/hikari-wallpaper-published/'));
});
test('rejects an unexpected storage path rather than reading drafts', async () => {
  const calls=mock({path:'../../hikari-wallpaper-drafts/original.jpg'});
  assert.equal((await handler(req(`id=${id}&variant=preview`))).status,500); assert.equal(calls.length,1);
});
test('requires the exact publication id, nonce and requested variant in the path', async () => {
  for (const path of [`${id}/not-a-uuid/preview.jpg`, `${id}/${nonce}/nested/preview.jpg`, `${id}/${nonce}/wallpaper.jpg`, `${nonce}/${nonce}/preview.jpg`]) {
    const calls = mock({path});
    assert.equal((await handler(req(`id=${id}&variant=preview`))).status, 500);
    assert.equal(calls.length, 1);
  }
});
test('accepts uppercase UUID input while using the canonical database id', async () => {
  const canonical = 'abcdefab-cdef-4abc-8def-abcdefabcdef';
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(url);
    if (url.includes('/rest/v1/')) return new Response(JSON.stringify([{preview_path: `${canonical}/${nonce}/preview.jpg`}]));
    return new Response(new Uint8Array([255,216,255,217]));
  };
  assert.equal((await handler(req(`id=${canonical.toUpperCase()}&variant=preview`))).status, 200);
  assert.ok(calls[0].includes(`id=eq.${canonical}`));
});
