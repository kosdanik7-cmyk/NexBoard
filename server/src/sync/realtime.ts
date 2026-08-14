import { supabaseAdmin } from "../supabase.js";

export async function broadcastCommittedOperations(projectId: string, operations: Array<Record<string, unknown>>, revision: number) {
  const channel = supabaseAdmin.channel(`project:${projectId}`);
  try {
    const status = await channel.send({ type: "broadcast", event: "operations.committed", payload: { projectId, revision, operations } });
    if (status !== "ok") throw new Error(`Realtime broadcast returned ${status}.`);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "realtime_broadcast_failed", projectId, revision, message: error instanceof Error ? error.message : String(error) }));
  } finally {
    await supabaseAdmin.removeChannel(channel).catch(() => {});
  }
}

export async function broadcastProjectEvent(projectId: string, event: string, payload: Record<string, unknown> = {}) {
  const channel = supabaseAdmin.channel(`project:${projectId}`);
  try {
    const status = await channel.send({ type: "broadcast", event, payload: { projectId, ...payload } });
    if (status !== "ok") throw new Error(`Realtime broadcast returned ${status}.`);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "project_event_broadcast_failed", projectId, projectEvent: event, message: error instanceof Error ? error.message : String(error) }));
  } finally {
    await supabaseAdmin.removeChannel(channel).catch(() => {});
  }
}
