import { base44 } from "@/api/base44Client";

export const HIGHLIGHT_COLORS = ["#fde047", "#86efac", "#93c5fd", "#f9a8d4", "#d8b4fe"];

// ── AI text extraction ("OCR") — works for both digital and scanned PDFs ──
// Extracts per-page text, an outline and citation metadata in one pass and
// persists it in PdfDocText so the document never needs full reprocessing.
export async function extractDocText({ src, projectId, objectId, userEmail, existing }) {
  const result = /** @type {any} */ (await base44.integrations.Core.InvokeLLM({
    prompt:
      "Read this PDF carefully (use OCR if it is scanned). Return JSON with:\n" +
      "1. page_count: total number of pages\n" +
      "2. pages: array of {page, text} — the readable text of each page (max 1800 characters per page, keep original wording; if a page is unreadable use an empty string). Cover at most the first 60 pages.\n" +
      "3. outline: array of {title, page} — the document's headings/sections in order (empty array if none can be determined confidently)\n" +
      "4. meta: citation metadata {title, authors, year, publisher, publication, doi, url} — use null for any field NOT present in the document. Never invent metadata.",
    file_urls: [src],
    response_json_schema: {
      type: "object",
      properties: {
        page_count: { type: "number" },
        pages: { type: "array", items: { type: "object", properties: { page: { type: "number" }, text: { type: "string" } } } },
        outline: { type: "array", items: { type: "object", properties: { title: { type: "string" }, page: { type: "number" } } } },
        meta: {
          type: "object",
          properties: {
            title: { type: ["string", "null"] }, authors: { type: ["string", "null"] }, year: { type: ["string", "null"] },
            publisher: { type: ["string", "null"] }, publication: { type: ["string", "null"] }, doi: { type: ["string", "null"] }, url: { type: ["string", "null"] },
          },
        },
      },
    },
  }));

  const payload = {
    project_id: projectId,
    object_id: objectId,
    pages: JSON.stringify((result.pages || []).map(p => ({ page: p.page, text: (p.text || "").slice(0, 1800) }))),
    outline: JSON.stringify(result.outline || []),
    meta: JSON.stringify(result.meta || {}),
    page_count: result.page_count || 0,
    ai_generated: true,
    extracted_by: userEmail,
  };
  // Idempotent: update the existing record instead of creating a duplicate
  const saved = existing
    ? await base44.entities.PdfDocText.update(existing.id, payload)
    : await base44.entities.PdfDocText.create(payload);
  return saved;
}

export function parseDocText(record) {
  if (!record) return null;
  const safe = (s, fb) => { try { return JSON.parse(s) || fb; } catch { return fb; } };
  return {
    id: record.id,
    pages: safe(record.pages, []),
    outline: safe(record.outline, []),
    meta: safe(record.meta, {}),
    pageCount: record.page_count || 0,
    aiGenerated: record.ai_generated !== false,
  };
}

// ── Citation formatting — never invents missing fields ──
export const CITATION_STYLES = ["APA", "MLA", "Chicago", "Harvard", "IEEE"];

export function formatCitation(style, m, page) {
  const authors = m.authors || "";
  const year = m.year || "";
  const title = m.title || "";
  const pub = m.publication || m.publisher || "";
  const doi = m.doi ? ` https://doi.org/${String(m.doi).replace(/^https?:\/\/doi\.org\//, "")}` : (m.url ? ` ${m.url}` : "");
  const pg = page ? `, p. ${page}` : "";
  switch (style) {
    case "MLA":
      return `${authors ? authors + ". " : ""}"${title}." ${pub ? pub + ", " : ""}${year ? year + "." : ""}${pg ? pg.replace(", p.", " P.") + "." : ""}${doi}`.trim();
    case "Chicago":
      return `${authors ? authors + ". " : ""}"${title}." ${pub ? pub + " " : ""}${year ? "(" + year + ")" : ""}${pg}.${doi}`.trim();
    case "Harvard":
      return `${authors ? authors + " " : ""}${year ? "(" + year + ") " : ""}'${title}'${pub ? ", " + pub : ""}${pg}.${doi}`.trim();
    case "IEEE":
      return `${authors ? authors + ", " : ""}"${title}," ${pub ? pub + ", " : ""}${year ? year : ""}${pg}.${doi}`.trim();
    default: // APA
      return `${authors ? authors + " " : ""}${year ? "(" + year + "). " : ""}${title}.${pub ? " " + pub + "." : ""}${pg ? pg + "." : ""}${doi}`.trim();
  }
}

export function missingCitationFields(m) {
  return ["authors", "title", "year"].filter(k => !m[k]);
}

// Smart title/description split for highlight → task conversion
export function splitForTask(text) {
  const t = (text || "").trim();
  if (t.length <= 90) return { title: t, description: "" };
  const firstSentence = t.match(/^.*?[.!?](\s|$)/)?.[0]?.trim();
  if (firstSentence && firstSentence.length <= 110) return { title: firstSentence, description: t };
  return { title: t.slice(0, 80).trim() + "…", description: t };
}

export function sourceLine(docTitle, page) {
  return `— ${docTitle || "PDF"}${page ? `, p.${page}` : ""}`;
}
