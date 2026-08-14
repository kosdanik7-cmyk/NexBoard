// Starter objects for workspace templates (applied on first open)
export const TEMPLATE_DATA = {
  brainstorm: {
    objects: [
      { id: "t1", type: "sticky", x: 200, y: 150, w: 200, h: 140, text: "Main Idea", color: "#fef9c3" },
      { id: "t2", type: "sticky", x: 450, y: 100, w: 180, h: 120, text: "Branch 1", color: "#dbeafe" },
      { id: "t3", type: "sticky", x: 450, y: 250, w: 180, h: 120, text: "Branch 2", color: "#dcfce7" },
      { id: "t4", type: "sticky", x: 50, y: 100, w: 180, h: 120, text: "Branch 3", color: "#fce7f3" },
      { id: "t5", type: "sticky", x: 50, y: 250, w: 180, h: 120, text: "Branch 4", color: "#ede9fe" },
      { id: "t6", type: "textbox", x: 260, y: 360, w: 200, h: 40, text: "Add more ideas below", fontSize: 13, color: "#6b7280" },
    ]
  },
  roadmap: {
    objects: [
      { id: "r1", type: "textbox", x: 100, y: 60, w: 600, h: 50, text: "Product Roadmap", fontSize: 24, color: "#1e3a5f" },
      { id: "r2", type: "sticky", x: 100, y: 150, w: 160, h: 120, text: "Q1\nPlanning & Design", color: "#dbeafe" },
      { id: "r3", type: "sticky", x: 290, y: 150, w: 160, h: 120, text: "Q2\nDevelopment", color: "#dcfce7" },
      { id: "r4", type: "sticky", x: 480, y: 150, w: 160, h: 120, text: "Q3\nTesting & QA", color: "#fef9c3" },
      { id: "r5", type: "sticky", x: 670, y: 150, w: 160, h: 120, text: "Q4\nLaunch", color: "#fce7f3" },
      { id: "r6", type: "doc", x: 100, y: 310, w: 440, h: 260, title: "Roadmap Notes", content: "<p>Add key milestones, owners and deadlines here.</p>" },
      { id: "r7", type: "checklist", x: 560, y: 310, w: 280, h: 260, title: "Launch Checklist", items: [
        { text: "Feature complete", done: false },
        { text: "Performance testing", done: false },
        { text: "Security review", done: false },
        { text: "Documentation", done: false },
        { text: "Marketing ready", done: false },
      ]},
    ]
  },
  meeting: {
    objects: [
      { id: "m1", type: "textbox", x: 100, y: 50, w: 500, h: 50, text: "Meeting Notes", fontSize: 22, color: "#1e3a5f" },
      { id: "m2", type: "doc", x: 100, y: 120, w: 440, h: 300, title: "Agenda", content: "<h2>Agenda</h2><ol><li>Introductions</li><li>Status updates</li><li>Blockers</li><li>Next steps</li></ol>" },
      { id: "m3", type: "checklist", x: 560, y: 120, w: 280, h: 180, title: "Action Items", items: [] },
      { id: "m4", type: "sticky", x: 560, y: 320, w: 280, h: 100, text: "Next meeting: ", color: "#fef9c3" },
      { id: "m5", type: "sheet", x: 100, y: 440, w: 560, h: 200, title: "Attendees", rows: [
        ["Name","Role","Status","Notes"],
        ["","","",""],
        ["","","",""],
        ["","","",""],
      ]},
    ]
  },
  retro: {
    objects: [
      { id: "re1", type: "textbox", x: 280, y: 30, w: 340, h: 50, text: "Sprint Retrospective", fontSize: 20, color: "#1e3a5f" },
      { id: "re2", type: "sticky", x: 60, y: 110, w: 200, h: 160, text: "What went well\n\n•\n•\n•", color: "#dcfce7" },
      { id: "re3", type: "sticky", x: 290, y: 110, w: 200, h: 160, text: "What to improve\n\n•\n•\n•", color: "#fef9c3" },
      { id: "re4", type: "sticky", x: 520, y: 110, w: 200, h: 160, text: "Action items\n\n•\n•\n•", color: "#dbeafe" },
      { id: "re5", type: "checklist", x: 60, y: 300, w: 660, h: 200, title: "Next Sprint Goals", items: [
        { text: "Improve deployment process", done: false },
        { text: "Add more tests", done: false },
        { text: "Team sync daily", done: false },
      ]},
    ]
  },
  docs: {
    objects: [
      { id: "d1", type: "doc", x: 100, y: 80, w: 560, h: 500, title: "Untitled Document", content: "<h1>Document Title</h1><p>Start writing here...</p>" },
    ]
  },
  product_launch: {
    objects: [
      { id: "pl1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "Product Launch Plan", fontSize: 24, color: "#1e3a5f" },
      { id: "pl2", type: "sticky", x: 100, y: 120, w: 200, h: 140, text: "Target audience\n\n•", color: "#dbeafe" },
      { id: "pl3", type: "sticky", x: 330, y: 120, w: 200, h: 140, text: "Key messaging\n\n•", color: "#dcfce7" },
      { id: "pl4", type: "sticky", x: 560, y: 120, w: 200, h: 140, text: "Launch channels\n\n•", color: "#fef9c3" },
      { id: "pl5", type: "checklist", x: 100, y: 300, w: 300, h: 240, title: "Pre-launch checklist", items: [
        { text: "Finalize positioning", done: false },
        { text: "Press kit ready", done: false },
        { text: "Beta feedback reviewed", done: false },
        { text: "Support docs written", done: false },
      ]},
      { id: "pl6", type: "doc", x: 430, y: 300, w: 440, h: 240, title: "Launch announcement draft", content: "<p>Draft your announcement here…</p>" },
    ]
  },
  school_research: {
    objects: [
      { id: "sr1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "Research Project", fontSize: 24, color: "#1e3a5f" },
      { id: "sr2", type: "sticky", x: 100, y: 120, w: 220, h: 140, text: "Research question\n\n?", color: "#ede9fe" },
      { id: "sr3", type: "sticky", x: 350, y: 120, w: 220, h: 140, text: "Hypothesis\n\n•", color: "#dbeafe" },
      { id: "sr4", type: "doc", x: 100, y: 300, w: 460, h: 280, title: "Sources & citations", content: "<p>Drop PDFs on the canvas to annotate them, and track citations here.</p>" },
      { id: "sr5", type: "checklist", x: 600, y: 120, w: 280, h: 300, title: "Milestones", items: [
        { text: "Literature review", done: false },
        { text: "Collect data", done: false },
        { text: "Analysis", done: false },
        { text: "First draft", done: false },
        { text: "Final submission", done: false },
      ]},
    ]
  },
  business_strategy: {
    objects: [
      { id: "bs1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "Business Strategy — SWOT", fontSize: 22, color: "#1e3a5f" },
      { id: "bs2", type: "sticky", x: 100, y: 120, w: 260, h: 180, text: "Strengths\n\n•", color: "#dcfce7" },
      { id: "bs3", type: "sticky", x: 390, y: 120, w: 260, h: 180, text: "Weaknesses\n\n•", color: "#fecaca" },
      { id: "bs4", type: "sticky", x: 100, y: 330, w: 260, h: 180, text: "Opportunities\n\n•", color: "#dbeafe" },
      { id: "bs5", type: "sticky", x: 390, y: 330, w: 260, h: 180, text: "Threats\n\n•", color: "#fef9c3" },
      { id: "bs6", type: "doc", x: 690, y: 120, w: 380, h: 390, title: "Strategic priorities", content: "<ol><li>…</li><li>…</li><li>…</li></ol>" },
    ]
  },
  content_calendar: {
    objects: [
      { id: "cc1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "Content Calendar", fontSize: 24, color: "#1e3a5f" },
      { id: "cc2", type: "sheet", x: 100, y: 120, w: 700, h: 300, title: "Publishing schedule", rows: [
        ["Date", "Title", "Channel", "Owner", "Status"],
        ["", "", "", "", ""],
        ["", "", "", "", ""],
        ["", "", "", "", ""],
      ]},
      { id: "cc3", type: "sticky", x: 830, y: 120, w: 200, h: 140, text: "Content ideas\n\n•", color: "#fce7f3" },
      { id: "cc4", type: "checklist", x: 830, y: 290, w: 240, h: 180, title: "This week", items: [
        { text: "Draft blog post", done: false },
        { text: "Schedule socials", done: false },
      ]},
    ]
  },
  event_planning: {
    objects: [
      { id: "ev1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "Event Plan", fontSize: 24, color: "#1e3a5f" },
      { id: "ev2", type: "sticky", x: 100, y: 120, w: 200, h: 130, text: "Date & venue\n\n•", color: "#dbeafe" },
      { id: "ev3", type: "sticky", x: 330, y: 120, w: 200, h: 130, text: "Budget\n\n$", color: "#dcfce7" },
      { id: "ev4", type: "sticky", x: 560, y: 120, w: 200, h: 130, text: "Guest list\n\n•", color: "#fef9c3" },
      { id: "ev5", type: "checklist", x: 100, y: 290, w: 320, h: 260, title: "To-do", items: [
        { text: "Book venue", done: false },
        { text: "Send invitations", done: false },
        { text: "Order catering", done: false },
        { text: "Plan program", done: false },
      ]},
      { id: "ev6", type: "doc", x: 450, y: 290, w: 420, h: 260, title: "Run of show", content: "<p>Timeline of the event day…</p>" },
    ]
  },
  user_research: {
    objects: [
      { id: "ur1", type: "textbox", x: 100, y: 40, w: 500, h: 50, text: "User Research Hub", fontSize: 24, color: "#1e3a5f" },
      { id: "ur2", type: "sticky", x: 100, y: 120, w: 220, h: 150, text: "What we want to learn\n\n•", color: "#ede9fe" },
      { id: "ur3", type: "sticky", x: 350, y: 120, w: 220, h: 150, text: "Who to talk to\n\n•", color: "#dbeafe" },
      { id: "ur4", type: "doc", x: 100, y: 310, w: 470, h: 260, title: "Interview script", content: "<ol><li>Intro & consent</li><li>Background questions</li><li>Core topics</li><li>Wrap-up</li></ol>" },
      { id: "ur5", type: "sticky", x: 600, y: 120, w: 220, h: 150, text: "Key insights\n\n💡", color: "#dcfce7" },
      { id: "ur6", type: "sticky", x: 600, y: 310, w: 220, h: 150, text: "Surprises\n\n❗", color: "#fce7f3" },
    ]
  },
};

// Display metadata for the create-workspace template picker
export const TEMPLATE_META = [
  { id: "blank", label: "Blank Canvas", desc: "Start with an empty infinite canvas" },
  { id: "brainstorm", label: "Brainstorm", desc: "Mind map style with sticky notes" },
  { id: "roadmap", label: "Product Roadmap", desc: "Plan features and milestones" },
  { id: "meeting", label: "Meeting Notes", desc: "Agenda and action items" },
  { id: "docs", label: "Document", desc: "Start with a blank document" },
  { id: "retro", label: "Retrospective", desc: "Team retro with sections" },
  { id: "product_launch", label: "Product Launch", desc: "Messaging, channels & checklist" },
  { id: "school_research", label: "Research Project", desc: "Question, sources & milestones" },
  { id: "business_strategy", label: "Business Strategy", desc: "SWOT and priorities" },
  { id: "content_calendar", label: "Content Calendar", desc: "Publishing schedule & ideas" },
  { id: "event_planning", label: "Event Planning", desc: "Venue, budget & run of show" },
  { id: "user_research", label: "User Research", desc: "Interviews and insights" },
];