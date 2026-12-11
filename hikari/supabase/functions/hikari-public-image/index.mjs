// Anonymous image gateway: never return the raw upload or a path to private storage.
const origin = Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = {apikey: key, Authorization: `Bearer ${key}`};
const cors = {'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff'};
Deno.serve(async (request) => {
  if (request.method !== 'GET') return new Response(null, {status: 405, headers: cors});
  if (!origin || !key) return new Response(null, {status: 503, headers: cors});
  const params = new URL(request.url).searchParams;
  const requestedId = params.get('id'); const variant = params.get('variant');
  if (!requestedId || !uuid.test(requestedId) || !['preview', 'wallpaper'].includes(variant ?? '')) return new Response(null, {status: 400, headers: cors});
  const id = requestedId.toLowerCase();
  try {
    const column = variant === 'preview' ? 'preview_path' : 'image_path';
    const result = await fetch(`${origin}/rest/v1/hikari_wallpaper_publications?id=eq.${id}&select=${column}`, {headers});
    if (!result.ok) return new Response(null, {status: 503, headers: cors});
    const rows = await result.json();
    if (rows.length !== 1) return new Response(null, {status: 404, headers: cors});
    const path = rows[0][column];
    const parts = typeof path === 'string' ? path.split('/') : [];
    if (parts.length !== 3 || parts[0] !== id || !uuid.test(parts[1]) || parts[2] !== `${variant}.jpg`) return new Response(null, {status: 500, headers: cors});
    const image = await fetch(`${origin}/storage/v1/object/authenticated/hikari-wallpaper-published/${path}`, {headers});
    if (!image.ok) return new Response(null, {status: 503, headers: cors});
    return new Response(image.body, {status: 200, headers: {...cors, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=60', ...(variant === 'wallpaper' ? {'Content-Disposition': `attachment; filename="hikari-${id}.jpg"`} : {})}});
  } catch (_) { return new Response(null, {status: 503, headers: cors}); }
});
