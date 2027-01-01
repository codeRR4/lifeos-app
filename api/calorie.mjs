// Same-origin proxy: calorieapiadmin.com rejects browser (CORS) requests, so the app calls /api/calorie instead.
const UPSTREAM = 'https://calorieapiadmin.com/api/v1/';

export async function GET(request) {
  // The app's own fetch() carries this browser tag; scripts (curl) don't, so they can't use the server's key
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return Response.json({ detail: 'Same-origin requests only' }, { status: 403 });
  const url = new URL(request.url);
  const path = url.searchParams.get('path') || '';
  // Only the two endpoints the app uses, so this can't be used as an open proxy.
  if (!/^search\/(foods|barcode\/\d{6,14})$/.test(path)) return Response.json({ detail: 'Unsupported path' }, { status: 400 });
  const key = process.env.CALORIE_API_KEY;
  if (!key) return Response.json({ detail: 'Missing API key' }, { status: 401 });
  url.searchParams.delete('path');
  const qs = url.searchParams.toString();
  try {
    const resp = await fetch(UPSTREAM + path + (qs ? '?' + qs : ''), { headers: { 'X-API-Key': key } });
    return new Response(resp.body, {
      status: resp.status,
      headers: { 'content-type': resp.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' }
    });
  } catch (err) {
    return Response.json({ detail: 'Upstream unreachable' }, { status: 502 });
  }
}
