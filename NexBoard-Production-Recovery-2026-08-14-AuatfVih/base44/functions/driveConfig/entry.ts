import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// New narrow-scope Drive connector: openid, email, profile, drive.file only.
const CONNECTOR_ID = '6a454ce5321b83c74493ed8b';

// Returns everything the frontend Google Picker needs:
//   - a live OAuth access token (drive.file scope)
//   - the Picker API key and Cloud project app id
// Also used to check whether the user has connected Drive at all.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    let accessToken = null;
    try {
      const conn = await base44.asServiceRole.connectors.getCurrentAppUserConnection(CONNECTOR_ID);
      accessToken = conn?.accessToken || null;
    } catch (e) {
      console.error('driveConfig: no connection', e.message);
    }

    return Response.json({
      connected: !!accessToken,
      accessToken,
      apiKey: Deno.env.get('GOOGLE_PICKER_API_KEY') || null,
      appId: Deno.env.get('GOOGLE_PICKER_APP_ID') || null,
    });
  } catch (error) {
    console.error('driveConfig error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});