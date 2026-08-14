import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const ACCESS_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function encryptionKey() {
  const configured = process.env.SHARE_SECRET_ENCRYPTION_KEY || process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY || process.env.SUPABASE_SECRET_KEY || (process.env.NODE_ENV === "test" ? "nexboard-test-share-secret" : "");
  if (!configured) throw new Error("SHARE_SECRET_ENCRYPTION_KEY is not configured.");
  return createHash("sha256").update(`nexboard-share-v1:${configured}`).digest();
}

export function tokenHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function generateShareToken() {
  return randomBytes(32).toString("base64url");
}

export function generateAccessCode(length = 6) {
  const entropy = randomBytes(length * 2);
  let code = "";
  for (const byte of entropy) {
    // Rejection sampling avoids modulo bias for the 32-character alphabet.
    if (byte >= Math.floor(256 / ACCESS_CODE_ALPHABET.length) * ACCESS_CODE_ALPHABET.length) continue;
    code += ACCESS_CODE_ALPHABET[byte % ACCESS_CODE_ALPHABET.length];
    if (code.length === length) return code;
  }
  return generateAccessCode(length);
}

export function normalizeAccessCode(value: string) {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

export function accessCodeDigest(code: string, salt = randomBytes(16).toString("hex")) {
  const normalized = normalizeAccessCode(code);
  const digest = scryptSync(normalized, Buffer.from(salt, "hex"), 32, { N: 16_384, r: 8, p: 1 }).toString("hex");
  return { salt, digest };
}

export function verifyAccessCode(code: string, salt: string, expectedDigest: string) {
  const normalized = normalizeAccessCode(code);
  if (normalized.length !== 6 || ![...normalized].every((character) => ACCESS_CODE_ALPHABET.includes(character))) return false;
  const actual = Buffer.from(accessCodeDigest(normalized, salt).digest, "hex");
  const expected = Buffer.from(expectedDigest, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function encryptShareSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptShareSecret(value: string) {
  const [version, iv, tag, ciphertext] = value.split(".");
  if (version !== "v1" || !iv || !tag || ciphertext == null) throw new Error("Unsupported share-secret ciphertext.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
