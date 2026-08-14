import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// IndexNow submission for public NexBoard URLs (admin-only).
// The key is self-generated per the IndexNow protocol and verified via the
// public key file at https://nexboard.ca/{KEY}.txt (in the app's public/ dir).
const INDEXNOW_KEY = "a7c31f92e5b64d8f0a2c9e51b3d7f684";
const HOST = "nexboard.ca";
const PRIVATE_PREFIXES = ["/dashboard", "/canvas", "/profile", "/share", "/upgradeprosuccess", "/upgradeultrasuccess", "/seo-audit"];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden — admin only' }, { status: 403 });

    const { urls } = await req.json();
    if (!Array.isArray(urls) || urls.length === 0) {
      return Response.json({ error: 'Provide a non-empty "urls" array' }, { status: 400 });
    }
    if (urls.length > 100) {
      return Response.json({ error: 'Maximum 100 URLs per submission' }, { status: 400 });
    }

    // Validate: production host only, no private routes — never submit private URLs.
    const invalid = [];
    const valid = [];
    for (const u of urls) {
      if (typeof u !== 'string' || !u.startsWith(`https://${HOST}/`) && u !== `https://${HOST}/`) {
        invalid.push(u);
        continue;
      }
      const path = new URL(u).pathname.toLowerCase();
      if (PRIVATE_PREFIXES.some((p) => path.startsWith(p))) {
        invalid.push(u);
        continue;
      }
      valid.push(u);
    }
    if (valid.length === 0) {
      return Response.json({ error: 'No valid public production URLs to submit', invalid }, { status: 400 });
    }

    const payload = {
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`,
      urlList: valid,
    };

    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });

    console.log(`IndexNow: submitted ${valid.length} URLs, status ${res.status}`);
    if (!res.ok && res.status !== 200 && res.status !== 202) {
      const text = await res.text().catch(() => '');
      console.error(`IndexNow error ${res.status}: ${text}`);
      return Response.json({ ok: false, status: res.status, submitted: 0, invalid }, { status: 502 });
    }

    return Response.json({ ok: true, status: res.status, submitted: valid.length, skipped: invalid });
  } catch (error) {
    console.error('IndexNow function error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});