// Same-origin proxy for Gemini generateContent. The key lives in the GEMINI_API_KEY env var, never in the browser.
// POST body is forwarded as-is, only the model is chosen via ?model=.
const UPSTREAM = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MODELS = ['gemini-flash-latest', 'gemini-3.5-flash']; // the two the app uses (runGeminiAnalysis in index.html)
const MAX_BODY = 4 * 1024 * 1024; // one photo; Vercel's own limit is 4.5 MB
const err = (status, message) => Response.json({ error: { message } }, { status });

export async function POST(request) {
  // The app's own fetch() always carries this browser tag; scripts (curl) and other sites don't, so they can't spend this key
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return err(403, 'Same-origin requests only');
  const model = new URL(request.url).searchParams.get('model') || '';
  if (!MODELS.includes(model)) return err(400, 'Unsupported model');
  if (Number(request.headers.get('content-length')) > MAX_BODY) return err(413, 'Request too large');
  const key = process.env.GEMINI_API_KEY;
  if (!key) return err(501, 'GEMINI_API_KEY not configured');
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return err(413, 'Request too large');
    const resp = await fetch(`${UPSTREAM}${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body
    });
    return new Response(resp.body, { status: resp.status, headers: { 'content-type': resp.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' } });
  } catch (e) {
    return err(502, 'Upstream unreachable');
  }
}
