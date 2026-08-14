import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const MAX_CANVAS_BYTES = 20 * 1024 * 1024;

function trustedStorageUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:'
      && url.hostname.toLowerCase().endsWith('.supabase.co')
      && url.pathname.startsWith('/storage/') ? url : null;
  } catch { return null; }
}

// Public endpoint: returns a read-only snapshot of a board that has public
// sharing enabled. No login required — access is gated by the unguessable
// share token stored on the project.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { share_id } = await req.json().catch(() => ({}));
    if (!share_id || typeof share_id !== "string" || !/^[a-f0-9]{24,64}$/i.test(share_id)) {
      return Response.json({ error: "Invalid share link" }, { status: 400 });
    }

    const projects = await base44.asServiceRole.entities.Project.filter({
      public_share_id: share_id,
      public_share_enabled: true,
    });
    const proj = projects && projects[0];
    if (!proj) {
      return Response.json({ error: "This board is not shared or the link was disabled" }, { status: 404 });
    }

    let objects = [];
    const raw = proj.canvas_data || "{}";
    try {
      if (raw.startsWith("http")) {
        const url = trustedStorageUrl(raw);
        if (!url) throw new Error('Invalid canvas storage URL');
        const r = await fetch(url, { redirect: 'error' });
        if (!r.ok || Number(r.headers.get('content-length') || 0) > MAX_CANVAS_BYTES) throw new Error('Canvas unavailable');
        const text = await r.text();
        if (new TextEncoder().encode(text).byteLength > MAX_CANVAS_BYTES) throw new Error('Canvas too large');
        const data = JSON.parse(text);
        objects = data.objects || [];
      } else {
        objects = (JSON.parse(raw)).objects || [];
      }
    } catch (e) {
      console.error("Shared board parse error", e);
    }
    // Objects hidden from public viewers are stripped server-side — they never
    // reach the public response, search, or presentation views.
    objects = objects.filter((o) => !o.public_hidden);

    return Response.json({ name: proj.name || "Shared board", objects });
  } catch (error) {
    console.error("getSharedBoard error", error);
    return Response.json({ error: "Shared board could not be loaded" }, { status: 500 });
  }
});
