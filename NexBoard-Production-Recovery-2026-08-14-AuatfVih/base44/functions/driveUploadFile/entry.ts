import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a454ce5321b83c74493ed8b';
const MAX_EXPORT_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXPORT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

function safeRemoteUrl(value: unknown): URL | null {
  try {
    const url = new URL(String(value || ''));
    const host = url.hostname.toLowerCase();
    const blockedIpv4 = /^(0|10|127|169\.254|192\.168)\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    if (url.protocol !== 'https:' || blockedIpv4 || host === 'localhost' || host.endsWith('.local') || host === '::1') return null;
    if (!host.endsWith('.supabase.co') || !url.pathname.startsWith('/storage/')) return null;
    return url;
  } catch {
    return null;
  }
}

// Saves a canvas export (PDF / image) from a NexBoard file URL straight into the
// user's connected Google Drive. With the narrow drive.file scope the app can only
// create files (it cannot browse existing folders), so exports save to My Drive root.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);

    // --- Upload an export to Drive (My Drive root) ---
    const { fileUrl, fileName, mimeType } = body;
    if (!fileUrl || !fileName) return Response.json({ error: 'Missing fileUrl or fileName' }, { status: 400 });
    const safeUrl = safeRemoteUrl(fileUrl);
    if (!safeUrl) return Response.json({ error: 'Invalid export URL' }, { status: 400 });

    const fileRes = await fetch(safeUrl, { redirect: 'error' });
    if (!fileRes.ok) return Response.json({ error: 'Could not fetch export file' }, { status: 502 });
    const announcedSize = Number(fileRes.headers.get('content-length') || 0);
    if (announcedSize > MAX_EXPORT_BYTES) return Response.json({ error: 'Export is too large' }, { status: 413 });
    const blob = await fileRes.blob();
    if (blob.size > MAX_EXPORT_BYTES) return Response.json({ error: 'Export is too large' }, { status: 413 });
    const type = mimeType || blob.type || 'application/octet-stream';
    if (!ALLOWED_EXPORT_TYPES.has(type)) return Response.json({ error: 'Unsupported export type' }, { status: 400 });
    const safeFileName = String(fileName).replace(/[\r\n\\/]/g, '_').slice(0, 180) || 'nexboard-export';

    // Multipart upload: metadata + binary content.
    const metadata: Record<string, unknown> = { name: safeFileName, mimeType: type };

    const boundary = 'nexboard' + Date.now();
    const enc = new TextEncoder();
    const head = enc.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify(metadata) +
      `\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`
    );
    const tail = enc.encode(`\r\n--${boundary}--`);
    const fileBytes = new Uint8Array(await blob.arrayBuffer());
    const payload = new Uint8Array(head.length + fileBytes.length + tail.length);
    payload.set(head, 0);
    payload.set(fileBytes, head.length);
    payload.set(tail, head.length + fileBytes.length);

    const upRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: payload,
      }
    );
    if (!upRes.ok) {
      const text = await upRes.text();
      console.error('Drive upload error', upRes.status, text);
      return Response.json({ error: 'Failed to save to Drive' }, { status: 502 });
    }
    const file = await upRes.json();
    return Response.json({ file });
  } catch (error) {
    console.error('driveUploadFile error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
