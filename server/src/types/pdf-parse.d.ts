declare module "pdf-parse" {
  export type PdfParseResult = { text: string; numpages: number; info?: Record<string, unknown>; metadata?: unknown; version?: string };
  export default function pdfParse(data: Buffer | Uint8Array, options?: Record<string, unknown>): Promise<PdfParseResult>;
}

declare module "pdf-parse/lib/pdf-parse.js" {
  export type PdfParseResult = { text: string; numpages: number; info?: Record<string, unknown>; metadata?: unknown; version?: string };
  export default function pdfParse(data: Buffer | Uint8Array, options?: Record<string, unknown>): Promise<PdfParseResult>;
}
