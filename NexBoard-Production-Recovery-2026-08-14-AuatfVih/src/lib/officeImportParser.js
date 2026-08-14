const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const extensionOf = (filename) => String(filename || "").toLowerCase().split(".").pop();

async function parseDocument(blob) {
  const { unzipSync } = await import("fflate");
  const archive = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const documentBytes = archive["word/document.xml"];
  if (!documentBytes) throw new Error("This DOCX file does not contain a readable Word document.");
  const documentXml = new DOMParser().parseFromString(new TextDecoder().decode(documentBytes), "application/xml");
  if (documentXml.querySelector("parsererror")) throw new Error("The Word document XML is invalid.");
  const elements = Array.from(documentXml.getElementsByTagName("w:p"));
  const content = elements.map((paragraph) => {
    const runs = Array.from(paragraph.getElementsByTagName("w:r"));
    const html = runs.map((run) => {
      const text = Array.from(run.getElementsByTagName("w:t")).map((node) => node.textContent || "").join("");
      const tabs = run.getElementsByTagName("w:tab").length ? "\t" : "";
      const breaks = run.getElementsByTagName("w:br").length ? "\n" : "";
      let rendered = escapeHtml(`${tabs}${text}${breaks}`).replaceAll("\n", "<br>").replaceAll("\t", "&emsp;");
      const properties = run.getElementsByTagName("w:rPr")[0];
      if (properties?.getElementsByTagName("w:b").length) rendered = `<strong>${rendered}</strong>`;
      if (properties?.getElementsByTagName("w:i").length) rendered = `<em>${rendered}</em>`;
      if (properties?.getElementsByTagName("w:u").length) rendered = `<u>${rendered}</u>`;
      return rendered;
    }).join("");
    const style = paragraph.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") || "";
    const headingMatch = style.match(/^Heading([1-6])$/i);
    return headingMatch ? `<h${headingMatch[1]}>${html || "<br>"}</h${headingMatch[1]}>` : `<p>${html || "<br>"}</p>`;
  }).join("");
  return {
    content,
    warnings: ["Native conversion imports paragraphs, headings, line breaks, and common inline emphasis. Tables, page layout, headers, footers, comments, tracked changes, drawings, and unsupported Word features remain in the unchanged original Office file."],
    conversionDisclosure: "Converted to a native NexBoard Document for fast editing. Open the unchanged original Office file for full source layout and advanced Word features.",
  };
}

async function parseCsv(blob, delimiter) {
  const imported = await import("papaparse");
  const Papa = imported.default || imported;
  const parsed = Papa.parse(await blob.text(), { delimiter, skipEmptyLines: false, dynamicTyping: false });
  if (parsed.errors?.some((error) => error.type === "Quotes")) throw new Error("The CSV contains an unterminated quoted field.");
  const rows = parsed.data.map((row) => Array.isArray(row) ? row.map((cell) => cell == null ? "" : String(cell)) : [String(row || "")]);
  return { rows, sheets: [{ id: "sheet_1", name: "Sheet 1", rows }], activeSheetId: "sheet_1", warnings: (parsed.errors || []).map((error) => `Row ${Number(error.row || 0) + 1}: ${error.message}`), conversionDisclosure: "Converted with RFC-compatible quote, delimiter, and newline parsing. CSV does not contain formatting, formulas, merges, or multiple sheets." };
}

function displayCellValue(value) {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "formula" in value) return `=${value.formula}`;
  if (typeof value === "object" && "richText" in value) return value.richText.map((run) => run.text || "").join("");
  if (typeof value === "object" && "text" in value) return String(value.text || "");
  return String(value);
}

async function parseSpreadsheet(blob) {
  const imported = await import("read-excel-file/browser");
  const readWorkbook = imported.default;
  const workbook = await readWorkbook(blob);
  const sheets = workbook.map((worksheet, index) => {
    const rows = (worksheet.data.length ? worksheet.data : [[""]]).map((row) => row.map(displayCellValue));
    return {
      id: `sheet_${index + 1}`,
      name: worksheet.sheet || `Sheet ${index + 1}`,
      rows,
      cells: {}, merges: [], columns: [], rowSettings: [], views: [], autoFilter: null, state: "visible",
    };
  });
  return {
    rows: sheets[0]?.rows || [[""]],
    sheets,
    activeSheetId: sheets[0]?.id,
    workbookMetadata: {},
    warnings: ["Native conversion imports sheet names and displayed cell values. Formatting, formulas, merges, charts, macros, images, and external links remain available in the unchanged original Office file."],
    conversionDisclosure: "Converted to a native NexBoard workbook for fast editing. Sheet names and displayed cell values are imported; open the unchanged original Office file for source formatting, formulas, charts, macros, images, and external links.",
  };
}

export async function parseOfficeContent(blob, kind, filename = "") {
  if (!blob) return null;
  const extension = extensionOf(filename);
  if (extension === "txt" || extension === "rtf") {
    const text = await blob.text();
    return { content: text.split(/\r?\n/).map((line) => `<p>${escapeHtml(line) || "<br>"}</p>`).join(""), warnings: extension === "rtf" ? ["RTF control words are treated as text in native conversion. Use Office editing for source fidelity."] : [], conversionDisclosure: "Converted to NexBoard Document. The original file remains unchanged." };
  }
  if (extension === "csv" || extension === "tsv") return parseCsv(blob, extension === "tsv" ? "\t" : "");
  if (kind === "document" && extension === "docx") return parseDocument(blob);
  if (kind === "spreadsheet" && ["xlsx", "xlsm"].includes(extension)) return parseSpreadsheet(blob);
  return { unsupported: true, warnings: ["Native conversion is not available for this format because it would lose source fidelity. Open the original in the Office editor instead."] };
}
