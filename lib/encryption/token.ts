import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

function key(): Buffer {
  const decoded = Buffer.from(env.tokenEncryptionKey, "base64");
  if (decoded.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY يجب أن يكون مفتاح ٣٢ بايت بترميز base64.");
  return decoded;
}

export function encryptToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return JSON.stringify({ iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), value: encrypted.toString("base64") });
}

export function decryptToken(payload: string): string {
  const parsed = JSON.parse(payload) as { iv: string; tag: string; value: string };
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parsed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(parsed.value, "base64")), decipher.final()]).toString("utf8");
}
