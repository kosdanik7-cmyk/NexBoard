const MAX_SAFE_BYTES = BigInt(Number.MAX_SAFE_INTEGER);

export function parseDecimalCount(value) {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : String(value ?? "0");
  if (!/^\d+$/.test(text)) return 0;
  const parsed = BigInt(text);
  return Number(parsed > MAX_SAFE_BYTES ? MAX_SAFE_BYTES : parsed);
}

export function bytesToMegabytes(value) {
  return parseDecimalCount(value) / (1024 * 1024);
}
