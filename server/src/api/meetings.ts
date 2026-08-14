import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { projectRole, requireProjectRole } from "../middleware/permissions.js";
import { query, transaction } from "../database/pool.js";
import { createAccessUrl } from "../storage/r2.js";
import { ApiError } from "../utilities/errors.js";

const settingsSchema = z.object({
  chat_enabled: z.boolean().optional(), reactions_enabled: z.boolean().optional(), recording_active: z.boolean().optional(),
  recordings: z.array(z.object({ id: z.string().max(160), asset_id: z.string().uuid().optional(), url: z.string().url().optional(), name: z.string().max(200), duration: z.number().nonnegative().optional(), by: z.string().max(320).optional(), created_at: z.string().optional() }).passthrough()).max(100).optional(),
}).strict();
const presentationSchema = z.object({
  active: z.boolean(),
  objectId: z.string().min(1).max(200).nullable().default(null),
  slideIndex: z.number().int().min(0).max(10_000).default(0),
  pointer: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).nullable().optional(),
}).strict();
const roleRank: Record<string, number> = { viewer: 1, commenter: 2, editor: 3, admin: 4, owner: 5 };

async function assertMeetingProject(meetingId: string, userId: string, minimum: "viewer" | "commenter" | "editor" = "viewer") {
  const found = await query<{ project_id: string; host_id: string; status: string }>(`select project_id,host_id,status from meetings where id=$1`, [meetingId]);
  if (!found.rows[0]) throw new ApiError(404, "MEETING_NOT_FOUND", "Meeting not found.");
  await requireProjectRole(found.rows[0].project_id, userId, minimum);
  return found.rows[0];
}

async function meetingPayload(meetingId: string, userId: string) {
  const meetingResult = await query<any>(
    `select m.*,p.workspace_id,h.email host_email,h.full_name host_name,h.profile_colour host_colour,a.object_key host_avatar_key
       from meetings m join projects p on p.id=m.project_id join profiles h on h.id=m.host_id
       left join assets a on a.id=h.avatar_asset_id and a.deleted_at is null and a.status='ready' where m.id=$1`, [meetingId],
  );
  const row = meetingResult.rows[0];
  if (!row) return null;
  const [participantResult, messageResult, noteResult] = await Promise.all([
    query<any>(`select mp.*,p.email,p.full_name,p.profile_colour,a.object_key avatar_key from meeting_participants mp join profiles p on p.id=mp.user_id left join assets a on a.id=p.avatar_asset_id and a.deleted_at is null and a.status='ready' where mp.meeting_id=$1 and mp.left_at is null order by mp.joined_at`, [meetingId]),
    query<any>(`select mm.id,mm.meeting_id,mm.author_id,mm.message_type kind,mm.body text,mm.data,mm.created_at,p.email user_email,p.full_name user_name,p.profile_colour user_color from meeting_messages mm join profiles p on p.id=mm.author_id where mm.meeting_id=$1 and mm.deleted_at is null order by mm.created_at asc limit 300`, [meetingId]),
    query<any>(`select note_kind,author_id,body,decisions,action_items,bookmarks from meeting_notes where meeting_id=$1 and (note_kind='shared' or author_id=$2)`, [meetingId, userId]),
  ]);
  const participants = await Promise.all(participantResult.rows.map(async ({ avatar_key, ...participant }: any) => ({
    id: participant.user_id, userId: participant.user_id, email: participant.email, name: participant.full_name || participant.email,
    color: participant.profile_colour, picture: avatar_key ? await createAccessUrl(avatar_key).catch(() => "") : "",
    joined_at: participant.joined_at, last_seen_at: participant.last_seen_at, hand_raised: participant.hand_raised, follow_presenter: participant.follow_presenter, host: participant.user_id === row.host_id,
  })));
  const messages = messageResult.rows.map(({ data, ...message }: any) => ({ ...message, ...(data || {}), created_date: message.created_at }));
  const shared = noteResult.rows.find((note: any) => note.note_kind === "shared") || {};
  const personal = noteResult.rows.find((note: any) => note.note_kind === "personal" && note.author_id === userId) || {};
  const hostPicture = row.host_avatar_key ? await createAccessUrl(row.host_avatar_key).catch(() => "") : "";
  const settings = row.settings || {};
  delete row.host_avatar_key;
  return {
    meeting: { ...row, ...settings, host_picture: hostPicture, host_last_seen: row.host_last_seen ? new Date(row.host_last_seen).getTime() : null,
      participants: JSON.stringify(participants), notes: shared.body || "", decisions: shared.decisions || "", action_items: shared.action_items || "",
      presenter_notes: personal.body || "", recordings: JSON.stringify(settings.recordings || []) },
    participants, messages,
  };
}

async function joinedParticipant(meetingId: string, userId: string) {
  const participant = await query(`select 1 from meeting_participants where meeting_id=$1 and user_id=$2 and left_at is null`, [meetingId, userId]);
  if (!participant.rowCount) throw new ApiError(403, "MEETING_JOIN_REQUIRED", "Join the meeting before using this feature.");
}

export async function meetingRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/v1/projects/:projectId/meetings/active", async (request) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "viewer");
    const active = await query<{ id: string }>(`select id from meetings where project_id=$1 and status='active' order by started_at desc limit 1`, [projectId]);
    return active.rows[0] ? await meetingPayload(active.rows[0].id, request.auth.userId) : { meeting: null, participants: [], messages: [] };
  });

  app.post("/v1/projects/:projectId/meetings/start", async (request, reply) => {
    const projectId = z.string().uuid().parse((request.params as Record<string, string>).projectId);
    await requireProjectRole(projectId, request.auth.userId, "editor");
    const input = z.object({ title: z.string().trim().max(200).default("Team meeting") }).parse(request.body || {});
    const started = await transaction(async (client) => {
      await client.query(`select id from projects where id=$1 for update`, [projectId]);
      const existing = await client.query<{ id: string }>(`select id from meetings where project_id=$1 and status='active' limit 1`, [projectId]);
      if (existing.rows[0]) return { id: existing.rows[0].id, created: false };
      const created = await client.query<{ id: string }>(`insert into meetings(project_id,host_id,status,title,settings,started_at,host_last_seen) values($1,$2,'active',$3,'{"chat_enabled":true,"reactions_enabled":true}'::jsonb,now(),now()) returning id`, [projectId, request.auth.userId, input.title || "Team meeting"]);
      const id = created.rows[0]!.id;
      const role = await projectRole(projectId, request.auth.userId, client) || "editor";
      await client.query(`insert into meeting_participants(meeting_id,user_id,role_at_join) values($1,$2,$3) on conflict(meeting_id,user_id) do update set left_at=null,last_seen_at=now(),role_at_join=excluded.role_at_join`, [id, request.auth.userId, role]);
      return { id, created: true };
    });
    if (started.created) {
      await Promise.allSettled([
        query(`insert into notifications(user_id,project_id,type,title,data,expires_at)
          select member_id,$1,'meeting.started',$2,jsonb_build_object('meetingId',$3::uuid),now()+interval '8 hours' from (
            select user_id member_id from project_members where project_id=$1 and user_id<>$4
            union select owner_id from projects where id=$1 and owner_id<>$4
          ) members on conflict do nothing`, [projectId, "A live meeting has started", started.id, request.auth.userId]),
        query(`insert into usage_events(user_id,project_id,event_name,properties) values($1,$2,'meeting_started','{"source":"canvas"}'::jsonb)`, [request.auth.userId, projectId]),
      ]);
    }
    return reply.status(started.created ? 201 : 200).send(await meetingPayload(started.id, request.auth.userId));
  });

  app.post("/v1/meetings/:meetingId/join", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    if (meeting.status !== "active") throw new ApiError(409, "MEETING_ENDED", "This meeting has ended.");
    const role = await projectRole(meeting.project_id, request.auth.userId) || "viewer";
    await query(`insert into meeting_participants(meeting_id,user_id,role_at_join) values($1,$2,$3) on conflict(meeting_id,user_id) do update set left_at=null,last_seen_at=now(),role_at_join=excluded.role_at_join`, [meetingId, request.auth.userId, role]);
    await query(`insert into usage_events(user_id,project_id,event_name,properties) values($1,$2,'meeting_joined','{"source":"notification"}'::jsonb)`, [request.auth.userId, meeting.project_id]).catch(() => {});
    return meetingPayload(meetingId, request.auth.userId);
  });

  app.post("/v1/meetings/:meetingId/leave", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    await query(`update meeting_participants set left_at=now(),last_seen_at=now(),hand_raised=false where meeting_id=$1 and user_id=$2`, [meetingId, request.auth.userId]);
    return { left: true };
  });

  app.post("/v1/meetings/:meetingId/heartbeat", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    await query(`update meeting_participants set last_seen_at=now() where meeting_id=$1 and user_id=$2 and left_at is null`, [meetingId, request.auth.userId]);
    if (meeting.host_id === request.auth.userId) await query(`update meetings set host_last_seen=now(),updated_at=now() where id=$1 and status='active'`, [meetingId]);
    return { alive: true };
  });

  app.post("/v1/meetings/:meetingId/end", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "editor");
    const role = await projectRole(meeting.project_id, request.auth.userId);
    if (meeting.host_id !== request.auth.userId && (roleRank[role || ""] || 0) < (roleRank.admin || 4)) throw new ApiError(403, "MEETING_END_DENIED", "Only the host or a project administrator can end this meeting.");
    await query(`update meetings set status='ended',ended_at=now(),settings=jsonb_set(settings,'{recording_active}','false'::jsonb,true),updated_at=now() where id=$1 and status='active'`, [meetingId]);
    return { ended: true };
  });

  app.post("/v1/meetings/:meetingId/messages", { config: { rateLimit: { max: 50, timeWindow: "1 minute" } } }, async (request, reply) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    await joinedParticipant(meetingId, request.auth.userId);
    const input = z.object({ kind: z.enum(["chat","system","question","reaction"]), text: z.string().trim().min(1).max(10_000), data: z.record(z.unknown()).default({}) }).parse(request.body);
    if (input.kind === "reaction") {
      const recent = await query(`select 1 from meeting_messages where meeting_id=$1 and author_id=$2 and message_type='reaction' and created_at>now()-interval '700 milliseconds'`, [meetingId, request.auth.userId]);
      if (recent.rowCount) return reply.status(202).send({ grouped: true });
    }
    const safeData = input.kind === "question" ? { upvotes: [], answered: false } : {};
    const created = await query<{ id: string }>(`insert into meeting_messages(meeting_id,author_id,message_type,body,data) values($1,$2,$3,$4,$5::jsonb) returning id`, [meetingId, request.auth.userId, input.kind, input.text, JSON.stringify(safeData)]);
    return reply.status(201).send({ id: created.rows[0]?.id });
  });

  app.patch("/v1/meetings/:meetingId/messages/:messageId", async (request) => {
    const params = z.object({ meetingId: z.string().uuid(), messageId: z.string().uuid() }).parse(request.params);
    const meeting = await assertMeetingProject(params.meetingId, request.auth.userId, "viewer");
    await joinedParticipant(params.meetingId, request.auth.userId);
    const input = z.object({ text: z.string().max(10_000).optional(), kind: z.enum(["chat","system","question","reaction"]).optional(), pinned: z.boolean().optional(), answered: z.boolean().optional(), upvotes: z.array(z.string().max(320)).max(500).optional() }).strict().parse(request.body);
    const current = await query<{ author_id: string; data: Record<string, unknown> }>(`select author_id,data from meeting_messages where id=$1 and meeting_id=$2 and deleted_at is null`, [params.messageId, params.meetingId]);
    if (!current.rows[0]) throw new ApiError(404, "MEETING_MESSAGE_NOT_FOUND", "Message not found.");
    const role = await projectRole(meeting.project_id, request.auth.userId);
    const moderator = meeting.host_id === request.auth.userId || (roleRank[role || ""] || 0) >= (roleRank.editor || 3);
    if (!moderator && current.rows[0].author_id !== request.auth.userId && !input.upvotes) throw new ApiError(403, "MEETING_MESSAGE_UPDATE_DENIED", "You cannot update this message.");
    const data = { ...(current.rows[0].data || {}), ...(input.pinned != null && moderator ? { pinned: input.pinned } : {}), ...(input.answered != null && moderator ? { answered: input.answered } : {}), ...(input.upvotes ? { upvotes: input.upvotes } : {}) };
    await query(`update meeting_messages set body=coalesce($3,body),message_type=coalesce($4,message_type),data=$5::jsonb where id=$1 and meeting_id=$2`, [params.messageId, params.meetingId, input.text ?? null, input.kind ?? null, JSON.stringify(data)]);
    return { updated: true };
  });

  app.patch("/v1/meetings/:meetingId/notes", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    await joinedParticipant(meetingId, request.auth.userId);
    const input = z.object({ noteKind: z.enum(["personal","shared"]), body: z.string().max(100_000).optional(), decisions: z.string().max(50_000).optional(), actionItems: z.string().max(50_000).optional() }).strict().parse(request.body);
    if (input.noteKind === "shared") await requireProjectRole(meeting.project_id, request.auth.userId, "editor");
    await query(`insert into meeting_notes(meeting_id,author_id,note_kind,body,decisions,action_items) values($1,$2,$3,$4,$5,$6)
      on conflict(meeting_id,author_id,note_kind) do update set body=coalesce($4,meeting_notes.body),decisions=coalesce($5,meeting_notes.decisions),action_items=coalesce($6,meeting_notes.action_items),updated_at=now()`, [meetingId, request.auth.userId, input.noteKind, input.body ?? "", input.decisions ?? "", input.actionItems ?? ""]);
    return { saved: true };
  });

  app.patch("/v1/meetings/:meetingId/participant", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    await assertMeetingProject(meetingId, request.auth.userId, "viewer");
    const input = z.object({ handRaised: z.boolean().optional(), followPresenter: z.boolean().optional() }).strict().parse(request.body);
    await query(`update meeting_participants set hand_raised=coalesce($3,hand_raised),follow_presenter=coalesce($4,follow_presenter),last_seen_at=now() where meeting_id=$1 and user_id=$2 and left_at is null`, [meetingId, request.auth.userId, input.handRaised ?? null, input.followPresenter ?? null]);
    return { updated: true };
  });

  app.patch("/v1/meetings/:meetingId/settings", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "editor");
    if (meeting.host_id !== request.auth.userId) throw new ApiError(403, "MEETING_HOST_REQUIRED", "Only the meeting host can change live meeting settings.");
    const input = settingsSchema.parse(request.body);
    await query(`update meetings set settings=settings||$2::jsonb,updated_at=now() where id=$1 and status='active'`, [meetingId, JSON.stringify(input)]);
    return { updated: true };
  });

  app.patch("/v1/meetings/:meetingId/presentation", async (request) => {
    const meetingId = z.string().uuid().parse((request.params as Record<string, string>).meetingId);
    const meeting = await assertMeetingProject(meetingId, request.auth.userId, "editor");
    if (meeting.host_id !== request.auth.userId) throw new ApiError(403, "MEETING_HOST_REQUIRED", "Only the meeting host can present to the meeting.");
    await joinedParticipant(meetingId, request.auth.userId);
    const input = presentationSchema.parse(request.body);
    if (input.active) {
      const presentation = await query<{ data: Record<string, unknown> }>(
        `select data from canvas_objects where project_id=$1 and id=$2 and type='presentation' and deleted_at is null
         and (private_to_user_id is null or private_to_user_id=$3)`,
        [meeting.project_id, input.objectId, request.auth.userId],
      );
      if (!presentation.rows[0]) throw new ApiError(404, "MEETING_PRESENTATION_NOT_FOUND", "That presentation is unavailable on this board.");
      const slides = Array.isArray(presentation.rows[0].data?.slides) ? presentation.rows[0].data.slides : [];
      if (!slides.length || input.slideIndex >= slides.length) throw new ApiError(409, "MEETING_PRESENTATION_SLIDE_INVALID", "That presentation slide is unavailable.");
    }
    const presentationState = {
      active: input.active,
      objectId: input.active ? input.objectId : null,
      slideIndex: input.active ? input.slideIndex : 0,
      pointer: input.active ? input.pointer || null : null,
      presenterId: request.auth.userId,
      updatedAt: new Date().toISOString(),
    };
    await query(`update meetings set settings=jsonb_set(settings,'{presentation}',$2::jsonb,true),updated_at=now() where id=$1 and status='active'`, [meetingId, JSON.stringify(presentationState)]);
    return { updated: true, presentation: presentationState };
  });
}
