// Vercel Routing Middleware: password gate for the internal invoice tool at /invoice/.
// The password lives in the Vercel env var INVOICE_PASSWORD (this repo is public, never commit it).
// A correct password sets an HttpOnly cookie holding a SHA-256 of the password, valid 30 days.

export const config = { matcher: ['/invoice', '/invoice/:path*'] };

const COOKIE = 'tr_invoice';

async function token(pw: string): Promise<string> {
  const data = new TextEncoder().encode('taxroots-invoice:' + pw);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readCookie(req: Request, name: string): string {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function loginPage(error = false): Response {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>TaxRoots Invoice</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f2fa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue",Arial,sans-serif;color:#1d1b2e}
.card{background:#fff;padding:36px 32px;border-radius:14px;box-shadow:0 8px 30px rgba(50,39,131,.12);width:min(360px,92vw);text-align:center}
img{width:190px;margin-bottom:18px}h1{font-size:17px;margin:0 0 4px;color:#322783}p{margin:0 0 18px;color:#5d5a72;font-size:13px}
input{width:100%;font:inherit;font-size:18px;letter-spacing:.3em;text-align:center;padding:12px;border:1.5px solid #dcdaea;border-radius:10px;outline:none}
input:focus{border-color:#322783}button{margin-top:12px;width:100%;font:inherit;font-weight:700;font-size:15px;padding:12px;border:0;border-radius:10px;background:#322783;color:#fff;cursor:pointer}
button:hover{background:#271e6b}.err{color:#c62828;font-size:13px;margin-top:10px}
</style></head><body><form class="card" method="POST" action="/invoice/">
<img src="/brand/logo-color-lockup.svg" alt="TaxRoots">
<h1>Invoice template</h1><p>Enter the password to open.</p>
<input type="password" name="password" inputmode="numeric" autocomplete="current-password" autofocus required>
<button type="submit">Open</button>${error ? '<div class="err">Wrong password. Try again.</div>' : ''}
</form></body></html>`;
  return new Response(html, {
    status: error ? 401 : 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
}

export default async function middleware(req: Request): Promise<Response | undefined> {
  const pw = process.env.INVOICE_PASSWORD;
  if (!pw) return new Response('Invoice page is not configured.', { status: 503 });
  const good = await token(pw);

  if (req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    const given = String(form?.get('password') ?? '');
    if ((await token(given)) !== good) {
      await new Promise((r) => setTimeout(r, 800)); // slow down guessing
      return loginPage(true);
    }
    return new Response(null, {
      status: 303,
      headers: {
        location: '/invoice/',
        'set-cookie': `${COOKIE}=${good}; Path=/invoice; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
        'cache-control': 'no-store',
      },
    });
  }

  if (readCookie(req, COOKIE) === good) return undefined; // let the static page through
  return loginPage(false);
}
