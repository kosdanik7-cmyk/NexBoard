import JSZip from "jszip";
import { pool } from "../database/pool.js";
import { readObjectBytes } from "./r2.js";

export const PROCESSOR_VERSION = "nexboard-assets-1";
export type ExtractionType = "ocr" | "pdf_text" | "office_text" | "sheet_index" | "transcript" | "metadata" | "waveform" | "thumbnail" | "smart_tags";

function decodeXml(value: string) {
  return value.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}

function filenameTags(name: string, mime: string, category: string | null) {
  const ignored = new Set(["the", "and", "with", "from", "file", "copy", "final"]);
  return [...new Set(`${name.replace(/\.[^.]+$/, "")} ${mime.split("/").join(" ")} ${category || ""}`.toLowerCase().split(/[^a-z0-9]+/).filter((part) => part.length > 2 && !ignored.has(part)))].slice(0, 30);
}

async function officeText(bytes: Buffer, filename: string) {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  const selected = entries.filter((entry) => /^(word\/document\.xml|ppt\/slides\/slide\d+\.xml|xl\/(sharedStrings|worksheets\/sheet\d+)\.xml)$/i.test(entry.name)).sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }));
  const sections: Array<{ source: string; text: string }> = [];
  for (const entry of selected.slice(0, 2_000)) {
    const xml = await entry.async("string");
    sections.push({ source: entry.name, text: decodeXml(xml).slice(0, 2_000_000) });
  }
  const sheetNames: string[] = [];
  const workbook = zip.file("xl/workbook.xml");
  if (workbook) {
    const xml = await workbook.async("string");
    for (const match of xml.matchAll(/<sheet\b[^>]*\bname="([^"]+)"/g)) sheetNames.push(decodeXml(match[1] || ""));
  }
  return { filename, sections, sheetNames, text: sections.map((section) => section.text).join("\n\n").slice(0, 8_000_000) };
}

function wavWaveform(bytes: Buffer) {
  if (bytes.length < 44 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") throw new Error("Waveform generation currently supports verified WAV audio.");
  let offset = 12; let dataOffset = -1; let dataSize = 0; let bits = 16; let channels = 1;
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4); const size = bytes.readUInt32LE(offset + 4);
    if (id === "fmt ") { channels = bytes.readUInt16LE(offset + 10); bits = bytes.readUInt16LE(offset + 22); }
    if (id === "data") { dataOffset = offset + 8; dataSize = Math.min(size, bytes.length - dataOffset); break; }
    offset += 8 + size + (size % 2);
  }
  if (dataOffset < 0 || bits !== 16) throw new Error("Waveform generation requires 16-bit PCM WAV audio.");
  const sampleCount = Math.floor(dataSize / 2 / Math.max(1, channels)); const buckets = Math.min(512, Math.max(32, Math.ceil(sampleCount / 2_000))); const step = Math.max(1, Math.floor(sampleCount / buckets));
  const waveform: number[] = [];
  for (let bucket = 0; bucket < buckets; bucket += 1) { let peak = 0; for (let sample = bucket * step; sample < Math.min(sampleCount, (bucket + 1) * step); sample += 1) { const value = Math.abs(bytes.readInt16LE(dataOffset + sample * channels * 2)) / 32768; peak = Math.max(peak, value); } waveform.push(Number(peak.toFixed(4))); }
  return waveform;
}

export async function processAssetIntelligence(assetId: string, extractionType: ExtractionType) {
  const result = await pool.query<any>(`select id,project_id,workspace_id,owner_id,object_key,original_name,mime_type,verified_mime_type,size_bytes,sha256,width,height,duration_seconds,storage_category,metadata,legacy_source_url,created_at from assets where id=$1 and status='ready' and deleted_at is null`, [assetId]);
  const asset = result.rows[0];
  if (!asset) return "missing";
  await pool.query(
    `insert into asset_extractions(asset_id,project_id,extraction_type,status,processor_version,attempts,checkpoint) values($1,$2,$3,'processing',$4,1,'{"phase":"starting"}')
     on conflict(asset_id,extraction_type,processor_version) do update set status='processing',attempts=asset_extractions.attempts+1,checkpoint='{"phase":"starting"}',updated_at=now()`,
    [assetId, asset.project_id, extractionType, PROCESSOR_VERSION],
  );
  try {
    let content: Record<string, unknown> = {}; let searchText = ""; let citations: unknown[] = [];
    if (extractionType === "metadata") {
      const duplicates = asset.sha256 ? await pool.query<{ id: string }>(`select id from assets where workspace_id=$1 and sha256=$2 and size_bytes=$3 and id<>$4 and deleted_at is null order by created_at limit 50`, [asset.workspace_id, asset.sha256, asset.size_bytes, asset.id]) : { rows: [] };
      content = { originalName: asset.original_name, mimeType: asset.verified_mime_type || asset.mime_type, sizeBytes: Number(asset.size_bytes), sha256: asset.sha256, width: asset.width, height: asset.height, durationSeconds: asset.duration_seconds, category: asset.storage_category, duplicateAssetIds: duplicates.rows.map((row) => row.id), provenance: { sourceUrl: asset.legacy_source_url || null, driveFileId: asset.metadata?.driveFileId || null, driveRevision: asset.metadata?.driveRevision || null, uploadedAt: asset.created_at } };
      searchText = `${asset.original_name} ${asset.mime_type} ${asset.storage_category || ""}`;
    } else if (extractionType === "smart_tags") {
      const tags = filenameTags(asset.original_name, asset.verified_mime_type || asset.mime_type, asset.storage_category);
      content = { tags, generatedFrom: ["filename", "verified_mime", "storage_category"] }; searchText = tags.join(" ");
    } else if (extractionType === "pdf_text") {
      const bytes = await readObjectBytes(asset.object_key, 40 * 1024 * 1024); const pages: Array<{ page: number; text: string }> = [];
      // Import the implementation directly. The package's top-level index runs
      // a bundled sample PDF when a serverless bundler omits `module.parent`,
      // which otherwise crashes every unrelated API cold start.
      const { default: pdfParse } = await import("pdf-parse/lib/pdf-parse.js");
      const parsed = await pdfParse(bytes, { pagerender: async (pageData: any) => { const textContent = await pageData.getTextContent(); const text = textContent.items.map((item: any) => String(item.str || "")).join(" ").replace(/\s+/g, " ").trim(); pages.push({ page: Number(pageData.pageIndex || pages.length) + 1, text }); return text; } });
      searchText = pages.length ? pages.map((page) => page.text).join("\n") : parsed.text; content = { pageCount: parsed.numpages, pages }; citations = pages.map((page) => ({ kind: "page", page: page.page, excerpt: page.text.slice(0, 240) }));
      await pool.query(`insert into pdf_document_text(asset_id,text_content,page_index,status,updated_at) values($1,$2,$3::jsonb,'ready',now()) on conflict(asset_id) do update set text_content=excluded.text_content,page_index=excluded.page_index,status='ready',updated_at=now()`, [assetId, searchText, JSON.stringify(pages.map((page) => ({ page: page.page, start: searchText.indexOf(page.text), length: page.text.length })))]).catch(() => {});
    } else if (extractionType === "office_text" || extractionType === "sheet_index") {
      const bytes = await readObjectBytes(asset.object_key, 40 * 1024 * 1024); const extracted = await officeText(bytes, asset.original_name);
      searchText = extracted.text; content = extractionType === "sheet_index" ? { sheetNames: extracted.sheetNames, sections: extracted.sections.filter((section) => /worksheets\//.test(section.source)).map((section) => ({ sheet: section.source, excerpt: section.text.slice(0, 2_000) })) } : { sections: extracted.sections.map((section) => ({ source: section.source, text: section.text })) };
      citations = extracted.sections.map((section) => ({ kind: section.source.includes("slide") ? "slide" : section.source.includes("sheet") ? "sheet" : "section", source: section.source, excerpt: section.text.slice(0, 240) }));
    } else if (extractionType === "transcript") {
      const bytes = await readObjectBytes(asset.object_key, 8 * 1024 * 1024); if (!/^(text\/|application\/(x-subrip|vtt))/.test(asset.mime_type)) throw new Error("Audio and video transcription requires a configured transcription provider; caption files are supported locally.");
      searchText = bytes.toString("utf8").slice(0, 8_000_000); content = { transcript: searchText, source: "uploaded_captions" };
    } else if (extractionType === "waveform") {
      const bytes = await readObjectBytes(asset.object_key, 50 * 1024 * 1024); const waveform = wavWaveform(bytes); content = { waveform };
    } else {
      throw new Error(`${extractionType} processing is not configured for this deployment.`);
    }
    await pool.query(`update asset_extractions set status='ready',content=$4::jsonb,search_text=$5,citations=$6::jsonb,checkpoint='{"phase":"complete"}',updated_at=now() where asset_id=$1 and extraction_type=$2 and processor_version=$3`, [assetId, extractionType, PROCESSOR_VERSION, JSON.stringify(content), searchText.slice(0, 8_000_000), JSON.stringify(citations)]);
    return "ready";
  } catch (error) {
    await pool.query(`update asset_extractions set status='failed',content=$4::jsonb,checkpoint=$5::jsonb,updated_at=now() where asset_id=$1 and extraction_type=$2 and processor_version=$3`, [assetId, extractionType, PROCESSOR_VERSION, JSON.stringify({ error: error instanceof Error ? error.message : "Extraction failed." }), JSON.stringify({ phase: "failed", retryable: true })]);
    return "failed";
  }
}

export function extractionTypesFor(asset: { mimeType: string; name: string }) {
  const types: ExtractionType[] = ["metadata", "smart_tags"];
  if (asset.mimeType === "application/pdf" || /\.pdf$/i.test(asset.name)) types.push("pdf_text");
  if (/\.(docx|pptx|xlsx|odt|ods|odp)$/i.test(asset.name)) types.push("office_text");
  if (/\.(xlsx|ods)$/i.test(asset.name)) types.push("sheet_index");
  if (/\.(wav)$/i.test(asset.name) || /audio\/wav/.test(asset.mimeType)) types.push("waveform");
  if (/\.(vtt|srt)$/i.test(asset.name) || /text\/(vtt|plain)/.test(asset.mimeType)) types.push("transcript");
  return [...new Set(types)];
}
