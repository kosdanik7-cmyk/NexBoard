import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function keyFrom(secret: string) {
  return createHash("sha256").update(secret).digest();
}

export function encryptToken(value: string | undefined, secret: string) {
  if (!value) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), encrypted]);
}

export function decryptToken(value: Buffer | null | undefined, secret: string) {
  if (!value?.length) return null;
  if (value[0] !== 1 || value.length < 30) throw new Error("Unsupported integration token format.");
  const iv = value.subarray(1, 13);
  const tag = value.subarray(13, 29);
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(value.subarray(29)), decipher.final()]).toString("utf8");
}
