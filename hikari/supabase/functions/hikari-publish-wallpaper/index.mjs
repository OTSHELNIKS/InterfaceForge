import { Buffer } from 'node:buffer';
import { processJpeg } from '../../../tools/publication/image.mjs';

// jpeg-js uses Buffer for encoding; Supabase Edge supports node:buffer.
globalThis.Buffer ??= Buffer;
const origin = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
const respond = (status, error) => new Response(JSON.stringify(error ? { error } : { ok: true }), {status, headers: {...cors, 'Content-Type': 'application/json'}});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (req.method !== 'POST') return respond(405, 'method');
  if (!origin || !serviceKey || !anonKey) return respond(503, 'configuration');
  const token = req.headers.get('authorization');
  if (!token?.startsWith('Bearer ') || token.length > 8192) return respond(401, 'authentication');
  let created = [], commitStarted = false;
  try {
    if (Number(req.headers.get('content-length') || 0) > 1024) return respond(400, 'request');
    // Do not consume an unbounded client-supplied request body.
    const reader = req.body?.getReader(); let parts = [], total = 0;
    if (!reader) return respond(400, 'request');
    while (true) { const {value, done} = await reader.read(); if (done) break; total += value.length; if (total > 1024) { await reader.cancel(); return respond(400, 'request'); } parts.push(value); }
    const input = new Uint8Array(total); let offset = 0; for (const part of parts) { input.set(part, offset); offset += part.length; }
    let payload;
    try { payload = JSON.parse(new TextDecoder().decode(input)); } catch (_) { return respond(400, 'request'); }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || typeof payload.id !== 'string' || !uuid.test(payload.id)) return respond(400, 'request');
    const id = payload.id.toLowerCase();
    const auth = await fetch(`${origin}/auth/v1/user`, {headers: {apikey: anonKey, Authorization: token}});
    if (!auth.ok) return respond(401, 'authentication');
    const user = await auth.json();
    if (typeof user.id !== 'string' || !uuid.test(user.id)) return respond(401, 'authentication');
    const role = await fetch(`${origin}/rest/v1/hikari_moderators?user_id=eq.${user.id}&select=user_id`, {headers});
    if (!role.ok) throw Error('role_lookup');
    if ((await role.json()).length !== 1) return respond(403, 'moderator_required');
    const query = await fetch(`${origin}/rest/v1/hikari_wallpaper_submissions?id=eq.${id}&select=id,author_id,status`, {headers});
    if (!query.ok) throw Error('work_lookup');
    const rows = await query.json(); const work = rows[0];
    if (rows.length !== 1 || work.status !== 'approved_private' || work.author_id === user.id || !uuid.test(work.author_id)) return respond(409, 'publication_not_allowed');
    const source = await fetch(`${origin}/storage/v1/object/authenticated/hikari-wallpaper-drafts/${work.author_id}/${id}/original.jpg`, {headers});
    if (!source.ok) throw Error('source_unavailable');
    const length = Number(source.headers.get('content-length') || 0);
    if (length > 10 * 1024 * 1024) return respond(422, 'invalid_image');
    if (!source.body) return respond(422, 'invalid_image');
    const sourceReader = source.body.getReader();
    const chunks = []; let sourceLength = 0;
    while (true) { const {value, done} = await sourceReader.read(); if (done) break; sourceLength += value.length; if (sourceLength > 10 * 1024 * 1024) { await sourceReader.cancel(); return respond(422, 'invalid_image'); } chunks.push(value); }
    const bytes = new Uint8Array(sourceLength); let position = 0; for (const chunk of chunks) { bytes.set(chunk, position); position += chunk.length; }
    let output; try { output = processJpeg(bytes); } catch (_) { return respond(422, 'invalid_image'); }
    const nonce = crypto.randomUUID();
    for (const [file, data] of [['preview.jpg', output.preview], ['wallpaper.jpg', output.image]]) {
      if (data.length > 10 * 1024 * 1024) throw Error('output_size');
      const path = `${id}/${nonce}/${file}`;
      const upload = await fetch(`${origin}/storage/v1/object/hikari-wallpaper-published/${path}`, {
        method: 'POST', headers: {...headers, 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'x-upsert': 'false'}, body: data,
      });
      if (!upload.ok) throw Error('upload');
      created.push(path);
    }
    // A network failure here is ambiguous: do not delete objects after sending
    // the commit, since the transaction might have succeeded.
    commitStarted = true;
    const commit = await fetch(`${origin}/rest/v1/rpc/hikari_commit_wallpaper_publication`, {
      method: 'POST', headers: {...headers, 'Content-Type': 'application/json'},
      body: JSON.stringify({p_id: id, p_moderator: user.id, p_nonce: nonce, p_width: output.width, p_height: output.height}),
    });
    if (!commit.ok) throw Error('commit');
    return respond(200);
  } catch (_) {
    // Stale temporary objects are private even if cleanup is interrupted.
    if (!commitStarted && created.length) {
      try { await fetch(`${origin}/storage/v1/object/hikari-wallpaper-published`, {method: 'DELETE', headers: {...headers, 'Content-Type': 'application/json'}, body: JSON.stringify({prefixes: created})}); } catch (_) { /* sweep private orphans later */ }
    }
    return respond(500, 'publication_failed');
  }
});
