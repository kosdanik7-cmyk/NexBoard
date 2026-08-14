import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const CONNECTOR_ID = '6a454ce5321b83c74493ed8b';
const STORAGE_MB = { free: 256, pro: 2560, ultra: 15360 };
const MB = 1024 * 1024;
const FILE_LIMITS = {
  free:  { image: 5 * MB, pdf: 10 * MB, video: 25 * MB, audio: 15 * MB },
  pro:   { image: 25 * MB, pdf: 50 * MB, video: 200 * MB, audio: 75 * MB },
  ultra: { image: 75 * MB, pdf: 150 * MB, video: 750 * MB, audio: 250 * MB },
};

function categoryFor(type: string): 'image' | 'pdf' | 'video' | 'audio' | null {
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('audio/')) return 'audio';
  return null;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { fileId, fileName, mimeType } = body;
    if (!fileId) return Response.json({ error: 'Missing fileId' }, { status: 400 });

    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
    const safeFileId = encodeURIComponent(String(fileId));
    const plan = ['pro', 'ultra'].includes(user.subscription_plan)
      && ['active', 'trialing', 'canceled'].includes(user.subscription_status)
      ? user.subscription_plan : 'free';

    // Read Drive metadata first so oversized or unsupported files never enter
    // edge-function memory and the client cannot forge MIME/size information.
    const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${safeFileId}?fields=id,name,size,mimeType`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!metaRes.ok) return Response.json({ error: 'Could not inspect the Drive file' }, { status: 502 });
    const metadata = await metaRes.json();
    const trustedType = String(metadata.mimeType || mimeType || '');
    const category = categoryFor(trustedType);
    if (!category) return Response.json({ error: 'This Drive file type is not supported' }, { status: 400 });
    const declaredBytes = Number(metadata.size || 0);
    const maxFileBytes = FILE_LIMITS[plan][category];
    if (declaredBytes > maxFileBytes) return Response.json({ error: 'This file is too large for your plan' }, { status: 413 });

    // Download the file's binary content from Drive.
    const dlRes = await fetch(`https://www.googleapis.com/drive/v3/files/${safeFileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!dlRes.ok) {
      const text = await dlRes.text();
      console.error('Drive download error', dlRes.status, text);
      return Response.json({ error: 'Failed to download file from Drive' }, { status: 502 });
    }
    const blob = await dlRes.blob();
    const sizeBytes = blob.size;
    if (sizeBytes > maxFileBytes) return Response.json({ error: 'This file is too large for your plan' }, { status: 413 });

    // Enforce the user's storage quota.
    const limitBytes = (STORAGE_MB[plan] ?? STORAGE_MB.free) * 1024 * 1024;
    const existing = await base44.asServiceRole.entities.UserAsset.filter({ owner_email: user.email });
    const usedBytes = (existing || []).reduce((s, a) => s + (a.size_bytes || 0), 0);
    if (usedBytes + sizeBytes > limitBytes) {
      return Response.json({ error: 'Not enough storage left on your plan to import this file.' }, { status: 400 });
    }

    // Upload into NexBoard storage.
    const type = trustedType || blob.type || 'application/octet-stream';
    const safeFileName = String(metadata.name || fileName || 'drive-import').replace(/[\r\n\\/]/g, '_').slice(0, 180);
    const file = new File([blob], safeFileName, { type });
    const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });
    if (!file_url) return Response.json({ error: 'Upload failed' }, { status: 502 });

    const kind = type.startsWith('video/') ? 'video' : type.startsWith('image/') ? 'image' : 'other';
    const asset = await base44.asServiceRole.entities.UserAsset.create({
      owner_email: user.email,
      file_url,
      file_name: safeFileName,
      file_type: type,
      kind,
      size_bytes: sizeBytes,
    });

    return Response.json({ asset });
  } catch (error) {
    console.error('driveImportFile error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
