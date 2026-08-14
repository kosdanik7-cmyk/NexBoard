import { createHmac, timingSafeEqual } from "node:crypto";

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signature(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function signToken(payload: Record<string, unknown>, secret: string, expiresInSeconds = 600) {
  const now = Math.floor(Date.now() / 1000);
  const head = encode({ alg: "HS256", typ: "JWT" });
  const body = encode({ ...payload, iat: now, exp: now + expiresInSeconds });
  const input = `${head}.${body}`;
  return `${input}.${signature(input, secret)}`;
}

export function verifyToken<T extends Record<string, unknown>>(token: string, secret: string): T {
  const [head, body, supplied] = token.split(".");
  if (!head || !body || !supplied) throw new Error("Token is malformed.");
  const expected = signature(`${head}.${body}`, secret);
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  if (suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) throw new Error("Token signature is invalid.");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp?: number };
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) throw new Error("Token has expired.");
  return payload;
}
