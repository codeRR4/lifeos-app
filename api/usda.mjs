// Same-origin proxy for USDA FoodData Central search. The key lives in the USDA_API_KEY env var (free: fdc.nal.usda.gov/api-key-signup),
// never in the browser. Without it this returns 501 and the app skips USDA.
const UPSTREAM = 'https://api.nal.usda.gov/fdc/v1/foods/search';

export async function GET(request) {
  // The app's own fetch() carries this browser tag; scripts (curl) don't, so they can't use the server's key
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return Response.json({ detail: 'Same-origin requests only' }, { status: 403 });
  const key = process.env.USDA_API_KEY;
  if (!key) return Response.json({ detail: 'USDA_API_KEY not configured' }, { status: 501 });
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 100);
  if (!q) return Response.json({ detail: 'Missing q' }, { status: 400 });
  // Foundation + FNDDS survey foods only: SR Legacy ships with the app, and Branded is US-only products
  const qs = new URLSearchParams({ query: q, pageSize: '15', dataType: 'Foundation,Survey (FNDDS)', api_key: key });
  try {
    let resp = await fetch(`${UPSTREAM}?${qs}`);
    if (resp.status >= 400) resp = await fetch(`${UPSTREAM}?${qs}`); // USDA's gateway sometimes returns a bare 400/5xx for a valid query; one retry clears it
    // Failures are never cached, or one bad answer would stick for an hour
    return new Response(resp.body, {
      status: resp.status,
      headers: { 'content-type': resp.headers.get('content-type') || 'application/json', 'cache-control': resp.ok ? 'public, max-age=3600' : 'no-store' }
    });
  } catch (err) {
    return Response.json({ detail: 'Upstream unreachable' }, { status: 502 });
  }
}
