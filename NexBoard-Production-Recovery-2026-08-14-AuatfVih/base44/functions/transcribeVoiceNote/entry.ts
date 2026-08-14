import { createClientFromRequest } from 'npm:@base44/sdk@0.8.35';

const MAX_AUDIO_BYTES = 30 * 1024 * 1024;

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

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { audio_url, voice_note_id } = await req.json();
    if (!voice_note_id) return Response.json({ error: 'voice_note_id required' }, { status: 400 });
    const safeUrl = safeRemoteUrl(audio_url);
    if (!safeUrl) return Response.json({ error: 'Invalid audio URL' }, { status: 400 });

    const records = await base44.entities.VoiceNote.filter({ id: voice_note_id }).catch(() => []);
    const ownedVoiceNote = records?.[0] || null;
    if (!ownedVoiceNote || ownedVoiceNote.recorded_by !== user.email) {
      return Response.json({ error: 'Voice note not found' }, { status: 404 });
    }
    if (ownedVoiceNote.audio_url && ownedVoiceNote.audio_url !== audio_url) {
      return Response.json({ error: 'Audio URL does not match this voice note' }, { status: 400 });
    }

    // Voice notes are recorded as .webm. The dedicated speech-to-text provider
    // rejects the .webm extension, so we re-upload the exact same bytes under an
    // audio extension it accepts, then transcribe that URL.
    const audioRes = await fetch(safeUrl, { redirect: 'error' });
    if (!audioRes.ok) return Response.json({ error: 'Could not fetch audio file.', success: false }, { status: 400 });
    const announcedSize = Number(audioRes.headers.get('content-length') || 0);
    if (announcedSize > MAX_AUDIO_BYTES) return Response.json({ error: 'Audio file is too large.', success: false }, { status: 413 });
    const bytes = new Uint8Array(await audioRes.arrayBuffer());
    if (bytes.byteLength > MAX_AUDIO_BYTES) return Response.json({ error: 'Audio file is too large.', success: false }, { status: 413 });
    const file = new File([bytes], "voice_note.mp3", { type: "audio/mpeg" });

    const { file_url } = await base44.integrations.Core.UploadFile({ file });

    // Whisper-based transcription — auto-detects the spoken language and handles
    // any language (Greek, English, etc.) with high accuracy.
    const result = await base44.integrations.Core.TranscribeAudio({ audio_url: file_url });
    const transcript = (typeof result === 'string' ? result : (result?.transcript || result?.text || "")).trim();

    if (!transcript) {
      return Response.json({ error: 'No speech detected.', transcript: "", summary: "", success: false });
    }

    // Auto-generate a short bulleted summary of the transcript.
    let summary = "";
    try {
      const summaryRes = await base44.integrations.Core.InvokeLLM({
        prompt: `Summarize the key takeaways from this voice note transcript as 2-5 short bullet points. Respond in the same language as the transcript. Return ONLY the bullets, one per line, each starting with "• ". Do not add a title or any other text.\n\nTranscript:\n${transcript}`,
      });
      summary = (typeof summaryRes === 'string' ? summaryRes : (summaryRes?.text || "")).trim();
    } catch (e) {
      console.error("Summary generation failed:", e);
    }

    await base44.entities.VoiceNote.update(voice_note_id, { transcript, summary }).catch((e) => {
      console.error("VoiceNote update failed:", e);
    });

    return Response.json({ transcript, summary, success: true });
  } catch (error) {
    console.error("Transcription error:", error);
    return Response.json({ error: error.message, success: false }, { status: 500 });
  }
});
