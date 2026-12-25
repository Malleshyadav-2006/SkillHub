/**
 * Web Crypto helpers for constant-time secret verification and SHA-256 key hashing.
 * Never uses Math.random() or direct === comparison for secrets.
 */

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return toHex(digest);
}

export async function hashApiKey(rawKey: string, pepper: string): Promise<string> {
  return sha256Hex(`${pepper}:${rawKey}`);
}

export async function constantTimeTokenEqual(provided: string, expected: string): Promise<boolean> {
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

export function extractBearer(authorization: string | undefined): string {
  if (!authorization) return "";
  const parts = authorization.trim().split(" ", 2);
  if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
    return parts[1].trim();
  }
  return "";
}

export function generateOpaqueToken(prefix = ""): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return prefix + toHex(bytes.buffer);
}
