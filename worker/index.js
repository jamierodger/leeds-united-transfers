// Serves the website, plus one private route that lets this repository's own GitHub workflow use Cloudflare's AI.
const ISS = 'https://token.actions.githubusercontent.com', REPO = 'jamierodger/leeds-united-transfers';
const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash'];
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), json = s => JSON.parse(new TextDecoder().decode(bytes(s)));
export async function allowed(jwt, get = fetch, now = Date.now()) {
  try {
    const [h, p, s] = jwt.split('.'), head = json(h), c = json(p);
    if (head.alg !== 'RS256' || c.iss !== ISS || c.aud !== 'leeds-tracker' || c.repository !== REPO || c.ref !== 'refs/heads/main' || !(c.exp * 1000 > now) || c.nbf * 1000 > now + 60000) return false;
    const key = (await (await get(ISS + '/.well-known/jwks', { cf: { cacheTtl: 3600 } })).json()).keys.find(k => k.kid === head.kid); if (!key) return false;
    const k = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, bytes(s), new TextEncoder().encode(h + '.' + p));
  } catch { return false; }
}
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path !== '/ai/brief') return env.ASSETS.fetch(req);
    if (req.method !== 'POST') return new Response('Not found', { status: 404 });
    if (!await allowed((req.headers.get('authorization') || '').replace(/^Bearer /, ''))) return new Response('Not allowed', { status: 403 });
    const body = await req.text(); if (body.length > 40000) return new Response('Too long', { status: 413 });
    const { messages, backup } = JSON.parse(body);
    try {
      const r = await env.AI.run(MODELS[backup ? 1 : 0], { messages, max_tokens: 9000, temperature: 0.2, chat_template_kwargs: { enable_thinking: !backup } });
      return Response.json({ text: r.choices?.[0]?.message?.content ?? r.response ?? '' });
    } catch (e) { return new Response(String(e?.message || e).slice(0, 200), { status: 502 }); }
  }
};
