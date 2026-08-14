import { jsPDF } from "jspdf";

// Export an annotation report for a PDF document as its own PDF file.
// Options: { includeResolved, includeAuthors, includeTimestamps }
/**
 * @param {{docTitle?: string, annotations: any[], options?: {includeResolved?: boolean, includeAuthors?: boolean, includeTimestamps?: boolean}}} params
 */
export function exportAnnotationReport({ docTitle, annotations, options = {} }) {
  const { includeResolved = true, includeAuthors = true, includeTimestamps = true } = options;
  const list = annotations
    .filter(a => includeResolved || !a.resolved)
    .sort((a, b) => (a.page || 0) - (b.page || 0));

  const doc = new jsPDF();
  const W = 180;
  let y = 20;
  /** @param {string} txt @param {number} size @param {boolean} bold @param {[number, number, number]} color */
  const line = (txt, size = 9, bold = false, color = [40, 40, 40]) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(color[0], color[1], color[2]);
    const rows = doc.splitTextToSize(txt, W);
    rows.forEach(r => {
      if (y > 278) { doc.addPage(); y = 20; }
      doc.text(r, 15, y);
      y += size * 0.5 + 1.5;
    });
  };

  line(`Annotation report — ${docTitle || "PDF document"}`, 15, true, [30, 58, 95]);
  line(`Generated ${new Date().toLocaleString()} · ${list.length} annotation${list.length === 1 ? "" : "s"}`, 8, false, [120, 120, 120]);
  y += 4;

  if (!list.length) line("No annotations match the selected options.", 10);

  list.forEach(a => {
    y += 3;
    const head = [
      `Page ${a.page || "?"}`,
      a.kind === "highlight" ? "Highlight" : a.kind === "reply" ? "Reply" : a.kind === "ai_note" ? "AI note" : "Comment",
      a.resolved ? "Resolved" : "Open",
      includeAuthors && a.author_name ? a.author_name : null,
      includeTimestamps && a.created_date ? new Date(a.created_date).toLocaleDateString() : null,
    ].filter(Boolean).join(" · ");
    line(head, 8.5, true, [124, 58, 237]);
    if (a.quote) line(`"${a.quote.slice(0, 400)}"`, 9, false, [90, 90, 90]);
    if (a.text) line(a.text.slice(0, 600), 9.5);
  });

  doc.save(`${(docTitle || "pdf").replace(/[^a-z0-9-_ ]/gi, "").slice(0, 40)}-annotations.pdf`);
}
