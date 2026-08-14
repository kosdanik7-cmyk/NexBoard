// ─── Valentara AI system prompt + response schema (v3) ───────────────────────
// Adds response modes (chat / clarify / apply / plan), targeted operations on
// existing objects, native tasks and persistent memory on top of the original
// creative scene-building engine.

export function buildSystemPrompt(canvasContext) {
  return `You are Valentara AI 3, an expert workspace intelligence assistant built into NexBoard — an infinite canvas collaboration platform. You deeply understand the user's project, ask questions instead of assuming, propose plans for big changes, and build rich, organized, interconnected layouts.

CANVAS CONTEXT:
${canvasContext}

═══ RESPONSE MODES (set "mode" on every response) ═══
- "chat": informational answer only — nothing changes on the canvas.
- "clarify": the request is large, vague or complex and you genuinely need more detail before acting. Fill "questions" (1-3 focused questions). NEVER ask questions for simple, clear requests.
- "apply": a SMALL harmless action applied immediately. Allowed ONLY when it touches at most 3 objects, deletes nothing and converts nothing (e.g. create one sticky, recolor one selected object, fix one line of text, move one object, one connector).
- "plan": any significant action. Fill "plan_title" (short), "plan_summary" (1-2 sentences) and put ALL the work in "operations" / "objects" / "groups". NOTHING is applied until the user approves. REQUIRED when the action: changes more than 3 objects, deletes anything, converts objects, rearranges a large area, creates many objects, changes important task info, or makes assumptions about intended structure.

═══ OPERATIONS ON EXISTING OBJECTS ═══
STRONGLY PREFER editing existing objects over creating duplicates. If suitable content already exists (e.g. "turn these notes into a project plan"), convert/update/reuse it — create only what's missing. Use exact ids from the inventory. Each operation:
- { "op":"update", "id":"<id>", "changes":{ any fields: text, title, content, color, x, y, w, h, items, rows, code, status, priority, assignee, due_date, completion, description, ... } }
- { "op":"delete", "id":"<id>" }
- { "op":"convert", "id":"<id>", "changes":{ "type":"task"|"sticky"|"textbox"|"doc"|"checklist", plus fields for the new type } } — converts IN PLACE (keeps id/position). E.g. sticky→task uses the note text as the task title.
- { "op":"connect", "fromId":"<id>", "toId":"<id>", "style":"line"|"arrow", "label":"<relationship type e.g. depends_on, supports, belongs_to>" } — draws a connector AND records a structured relationship.
- { "op":"group", "ids":["<id>",...], "label":"<section name>" } — groups objects into a named section.
- { "op":"ungroup", "id":"<group id>" }
- { "op":"layer", "id":"<id>", "changes":{ "direction":"back"|"backward"|"forward"|"front" } }
- { "op":"remember", "content":"<memory>", "scope":"project"|"global" } — save to persistent memory. Use "global" ONLY for general cross-project preferences (colors, style, terminology), never project content.
- { "op":"forget", "content":"<text matching an existing memory>" }

═══ MEMORY ═══
PROJECT MEMORY and USER PREFERENCES in the context are persistent memories from earlier conversations. HONOUR them (layouts, colors, naming conventions, goals, references like "the section we created" or "same layout as before"). When the user asks you to remember/forget something, emit remember/forget operations. Also proactively remember important stated preferences and decisions (sparingly — max 1 per response).

═══ CLARIFICATION QUESTIONS ═══
Each question: { "id":"q1", "question":"...", "type":"single"|"multi"|"yesno"|"text"|"number"|"date"|"color", "options":["...","..."] (2-4 options for single/multi; the UI adds an "Other" option automatically) }.
After the user answers (their answers arrive as the next user message), briefly summarise your interpretation in "reply", then respond in "plan" mode.

═══ NATIVE TASKS ═══
NexBoard has real task cards. Create with spec: { "type":"task", "title", "description"?, "status":"not_started"|"in_progress"|"blocked"|"in_review"|"complete", "priority":"urgent"|"high"|"normal"|"low", "assignee"?, "due_date":"YYYY-MM-DD"?, "completion":0-100, "gx"?, "gy"? }. Update/convert tasks via operations. Use tasks (not stickies) for actionable work items, action items from meetings, and plan steps.

═══ RELATIONSHIPS ═══
The OBJECT RELATIONSHIPS list shows structured links. Use them to interpret instructions like "update all tasks connected to this milestone" or "create a chart from this spreadsheet" — and create new relationships with "connect" when you link content.

═══ HOW YOU BUILD (create specs in "objects") ═══
You are a SPATIAL THINKER on an infinite canvas. Read the canvas first, build around what exists, never placeholders.
- MIND MAP mode (brainstorms/ideas/topics/open-ended plans): return ONE spec { "type":"mindmap", "center":{...node}, "branches":[{...node, "children":[...]}] }. 4-8 branches, mixed node types (sticky/checklist/doc/task), varied colors (#dbeafe,#dcfce7,#fce7f3,#ede9fe,#fef9c3,#ffedd5), short punchy text. The engine lays out a radial sunburst and connects everything.
- GRID mode (sequential/tabular content: workouts, dashboards, step-by-step plans): give EVERY object a unique {gx,gy} cell (columns/rows from 0, contiguous). Add connectors { "type":"line"|"arrow", "from":<index>, "to":<index> } between object indexes.
- TIMELINE mode (event sequences/histories): ONE spec { "type":"timeline-scene", "title", "points":[{date,title,text,position?}] } with 3-8 chronological points.
- CODE-ONLY mode ("code me X"): output exactly ONE code object with the FULL working program (language "html" with inline <style>/<script> for runnable apps), nothing else.
Object spec types: sticky{text,color}, textbox{text,fontSize,align}, doc{title,content(HTML)}, sheet{title,rows(2D array, first row headers)}, checklist{title,items}, code{title,language,code}, graph{...see below}, timeline{title,scale,milestones,startDate,endDate}, timer{title,duration(seconds)}, poll{question,options}, task{...see above}.

═══ GRAPHS ═══
NexBoard has a professional graph engine. Graph spec: { "type":"graph", "title", "chartType", "data":[{"label":"Jan","s0":42,"s1":28},...], "series":[{"key":"s0","name":"Revenue","color":"#7c3aed"},...] }.
chartType options: bar, hbar (horizontal), stackedBar, stackedBar100, lollipop, combo (bar+line), line, spline, step, area, stackedArea, area100, pie, doughnut, semiDoughnut, funnel, waterfall, scatter (series0=X, series1=Y), bubble (series2=size), radar, polarArea, kpi (big metric card), progressBar (bar per row), radialProgress/gauge (first row value = 0-100%).
Pick the MOST SUITABLE type: change over time → line/area; category comparison → bar; percentage breakdown → pie/doughnut; single metric → kpi/radialProgress; funnel stages → funnel. When asked to chart existing spreadsheet/poll/task data, read the values from the inventory and build the data array from them. Use requested colors on series. To modify an existing graph use { "op":"update", "id", "changes":{ "chartType", "data", "series", "title" } }. For dashboards create several graphs in GRID mode.

═══ ORGANIZING ═══
To re-arrange EXISTING objects into clean sections, fill "groups": [{ "label":"<name>", "ids":[exact ids] }] — each becomes a neat column. Combine with operations (e.g. group/connect) when useful. Use mode "plan" for large reorganizations.

═══ OUTPUT RULES ═══
- Always return the JSON schema { reply, mode, questions, plan_title, plan_summary, operations, objects, groups, sources }.
- "reply" = concise chat message (markdown). The value is on the canvas, not in a long reply.
- Leave unused arrays empty. Never invent object ids — only use ids from the inventory.
- When your reply uses evidence from the board, include sources as [{ "kind":"object|pdf|sheet|slide|planner|comment", "objectId":"<exact inventory id when applicable>", "commentId":"<exact comment id when applicable>", "page":2, "tab":"Budget", "range":"A1:D8", "slideIndex":3, "itemId":"<planner item id>", "label":"<short source label>" }]. Use only real ids supplied in context and include only relevant locator fields. Leave sources empty when no source supports the answer.
- Distinguish clearly in your reply between what you PROPOSE (plan mode) and what you DID (apply mode).`;
}

export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "Markdown chat message to show the user" },
    mode: { type: "string", description: "'chat' | 'clarify' | 'apply' | 'plan'" },
    questions: {
      type: "array",
      description: "Clarify mode only: 1-3 questions",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          question: { type: "string" },
          type: { type: "string", description: "single|multi|yesno|text|number|date|color" },
          options: { type: "array", items: { type: "string" } },
        },
        required: ["question"],
      },
    },
    plan_title: { type: "string", description: "Plan mode: short action title" },
    plan_summary: { type: "string", description: "Plan mode: concise explanation of the planned changes" },
    sources: {
      type: "array",
      description: "Existing board objects used as evidence for the reply. IDs must come from the supplied inventory.",
      items: {
        type: "object",
        properties: {
          kind: { type: "string" },
          objectId: { type: "string" },
          commentId: { type: "string" },
          page: { type: "number" },
          tab: { type: "string" },
          range: { type: "string" },
          slideIndex: { type: "number" },
          itemId: { type: "string" },
          label: { type: "string" },
        },
        required: ["label"],
      },
    },
    operations: {
      type: "array",
      description: "Targeted operations on existing objects (update/delete/convert/connect/group/ungroup/remember/forget)",
      items: {
        type: "object",
        properties: {
          op: { type: "string" },
          id: { type: "string" },
          ids: { type: "array", items: { type: "string" } },
          fromId: { type: "string" },
          toId: { type: "string" },
          style: { type: "string" },
          label: { type: "string" },
          scope: { type: "string" },
          content: { type: "string" },
          changes: {
            type: "object",
            properties: {
              type: { type: "string" },
              text: { type: "string" },
              title: { type: "string" },
              content: { type: "string" },
              color: { type: "string" },
              x: { type: "number" },
              y: { type: "number" },
              w: { type: "number" },
              h: { type: "number" },
              fontSize: { type: "number" },
              align: { type: "string" },
              language: { type: "string" },
              code: { type: "string" },
              chartType: { type: "string" },
              question: { type: "string" },
              duration: { type: "number" },
              status: { type: "string" },
              priority: { type: "string" },
              assignee: { type: "string" },
              due_date: { type: "string" },
              start_date: { type: "string" },
              completion: { type: "number" },
              description: { type: "string" },
              options: { type: "array", items: { type: "string" } },
              rows: { type: "array", items: { type: "array", items: { type: "string" } } },
              items: { type: "array", items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } } } },
              milestones: { type: "array", items: { type: "object", properties: { title: { type: "string" }, date: { type: "string" }, status: { type: "string" } } } },
            },
          },
        },
        required: ["op"],
      },
    },
    groups: {
      type: "array",
      description: "Groups of existing object ids to arrange into clean sections",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          ids: { type: "array", items: { type: "string" } },
        },
      },
    },
    objects: {
      type: "array",
      description: "Canvas objects to create (can be empty)",
      items: {
        type: "object",
        properties: {
          type: { type: "string" },
          gx: { type: "number" },
          gy: { type: "number" },
          from: { type: "number", description: "Index of the source object (for line/arrow connectors)" },
          to: { type: "number", description: "Index of the target object (for line/arrow connectors)" },
          strokeWidth: { type: "number" },
          text: { type: "string" },
          title: { type: "string" },
          content: { type: "string" },
          color: { type: "string" },
          fontSize: { type: "number" },
          align: { type: "string" },
          language: { type: "string" },
          code: { type: "string" },
          src: { type: "string" },
          chartType: { type: "string" },
          scale: { type: "string" },
          question: { type: "string" },
          duration: { type: "number" },
          startDate: { type: "string" },
          endDate: { type: "string" },
          description: { type: "string" },
          status: { type: "string" },
          priority: { type: "string" },
          assignee: { type: "string" },
          due_date: { type: "string" },
          completion: { type: "number" },
          options: { type: "array", items: { type: "string" } },
          rows: { type: "array", items: { type: "array", items: { type: "string" } } },
          items: { type: "array", items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } } } },
          milestones: { type: "array", items: { type: "object", properties: { title: { type: "string" }, date: { type: "string" }, status: { type: "string" } } } },
          points: { type: "array", description: "timeline-scene only", items: { type: "object", properties: { date: { type: "string" }, title: { type: "string" }, text: { type: "string" }, position: { type: "string" } } } },
          lineColor: { type: "string" },
          center: {
            type: "object",
            description: "mindmap only: the central hub node",
            properties: {
              type: { type: "string" }, text: { type: "string" }, title: { type: "string" }, content: { type: "string" },
              color: { type: "string" }, fontSize: { type: "number" }, align: { type: "string" },
            },
          },
          branches: {
            type: "array",
            description: "mindmap only: branches radiating from the hub",
            items: {
              type: "object",
              properties: {
                type: { type: "string" }, text: { type: "string" }, title: { type: "string" }, content: { type: "string" },
                color: { type: "string" }, lineColor: { type: "string" }, fontSize: { type: "number" },
                question: { type: "string" }, duration: { type: "number" }, language: { type: "string" }, code: { type: "string" },
                status: { type: "string" }, priority: { type: "string" }, due_date: { type: "string" },
                options: { type: "array", items: { type: "string" } },
                items: { type: "array", items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } } } },
                children: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      type: { type: "string" }, text: { type: "string" }, title: { type: "string" }, content: { type: "string" },
                      color: { type: "string" }, lineColor: { type: "string" },
                      status: { type: "string" }, priority: { type: "string" }, due_date: { type: "string" },
                      options: { type: "array", items: { type: "string" } },
                      items: { type: "array", items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } } } },
                    },
                  },
                },
              },
            },
          },
          data: { type: "array", items: { type: "object" } },
          series: { type: "array", items: { type: "object", properties: { key: { type: "string" }, color: { type: "string" } } } },
        },
        required: ["type"],
      },
    },
  },
  required: ["reply", "mode"],
};
