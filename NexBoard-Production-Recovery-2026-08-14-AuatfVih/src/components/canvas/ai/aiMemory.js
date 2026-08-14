// ─── Valentara AI persistent memory helpers ──────────────────────────────────
import { base44 } from "@/api/base44Client";

export async function loadMemories(userEmail, projectId) {
  if (!userEmail) return { project: [], global: [] };
  const [proj, glob] = await Promise.all([
    projectId
      ? base44.entities.AIMemory.filter({ user_email: userEmail, project_id: projectId }).catch(() => [])
      : Promise.resolve([]),
    base44.entities.AIMemory.filter({ user_email: userEmail, scope: "global" }).catch(() => []),
  ]);
  const sort = (arr) => [...(arr || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  return { project: sort(proj), global: sort(glob) };
}

export async function rememberMemory({ userEmail, projectId, content, scope = "project" }) {
  if (!content?.trim() || !userEmail) return null;
  return base44.entities.AIMemory.create({
    user_email: userEmail,
    scope: scope === "global" ? "global" : "project",
    project_id: scope === "global" ? "" : (projectId || ""),
    content: content.trim(),
    pinned: false,
  });
}

// Deletes the first memory whose content matches (project-scoped ones first)
export async function forgetMemory({ userEmail, projectId, content }) {
  if (!userEmail || !content) return null;
  const all = await base44.entities.AIMemory.filter({ user_email: userEmail }).catch(() => []);
  const needle = content.toLowerCase();
  const candidates = (all || []).filter(m => !m.project_id || m.project_id === projectId);
  const match =
    candidates.find(m => (m.content || "").toLowerCase().includes(needle)) ||
    candidates.find(m => needle.includes((m.content || "").toLowerCase()));
  if (match) await base44.entities.AIMemory.delete(match.id).catch(() => {});
  return match || null;
}