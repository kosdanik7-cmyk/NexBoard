import assert from "node:assert/strict";
import test from "node:test";

process.env.SHARE_SECRET_ENCRYPTION_KEY = "nexboard-sharing-tests-only";
const { ACCESS_CODE_ALPHABET, accessCodeDigest, decryptShareSecret, encryptShareSecret, generateAccessCode, normalizeAccessCode, verifyAccessCode } = await import("./secrets.js");

test("access codes are six unambiguous uppercase characters", () => {
  for (let index = 0; index < 100; index += 1) {
    const code = generateAccessCode();
    assert.equal(code.length, 6);
    assert.ok([...code].every((character) => ACCESS_CODE_ALPHABET.includes(character)));
    assert.doesNotMatch(code, /[01ILO]/);
  }
});

test("access-code verification accepts lower-case and pasted spacing", () => {
  const code = "7K4P9Q";
  const { salt, digest } = accessCodeDigest(code);
  assert.equal(normalizeAccessCode("7k4 p-9q"), code);
  assert.equal(verifyAccessCode("7k4 p-9q", salt, digest), true);
  assert.equal(verifyAccessCode("7K4P9R", salt, digest), false);
});

test("share secrets are authenticated before decryption", () => {
  const ciphertext = encryptShareSecret("private-value");
  assert.notEqual(ciphertext, "private-value");
  assert.equal(decryptShareSecret(ciphertext), "private-value");
  assert.throws(() => decryptShareSecret(`${ciphertext}x`));
});
